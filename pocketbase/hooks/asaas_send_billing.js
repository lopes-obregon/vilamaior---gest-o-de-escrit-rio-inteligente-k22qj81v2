// Endpoint de envio de cobrança individual via WhatsApp ou E-mail
// POST /backend/v1/asaas/send-billing
// Grava o histórico na fatura e na coleção de whatsapp_messages (se canal for whatsapp)

routerAdd(
  'POST',
  '/backend/v1/asaas/send-billing',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { success: false, message: 'Autenticação necessária.' })
    }

    const body = e.requestInfo().body || {}
    const invoiceId = (body.invoice_id || '').trim()
    const channel = (body.channel || 'whatsapp').trim().toLowerCase() // 'whatsapp' | 'email'
    const recipientPhone = (body.recipient_phone || '').trim()
    const recipientEmail = (body.recipient_email || '').trim()
    const customMessage = (body.custom_message || '').trim()

    if (!invoiceId) {
      return e.json(400, { success: false, message: 'ID da fatura é obrigatório.' })
    }

    if (channel !== 'whatsapp' && channel !== 'email') {
      return e.json(400, {
        success: false,
        message: 'Canal inválido. Utilize "whatsapp" ou "email".',
      })
    }

    // 1. Carregar fatura
    let invoice = null
    try {
      invoice = $app.findRecordById('invoices', invoiceId)
    } catch (_) {
      return e.json(404, { success: false, message: 'Fatura não encontrada.' })
    }

    // Segurança: só o dono da fatura (created_by) ou admin/contador podem enviar cobrança
    const callerRole = String(authRecord.getString('role') || '')
    const invoiceOwnerId = String(invoice.getString('created_by') || '')
    if (
      invoiceOwnerId !== String(authRecord.id) &&
      callerRole !== 'admin' &&
      callerRole !== 'contador'
    ) {
      return e.forbiddenError('Você não tem permissão para enviar a cobrança desta fatura.')
    }

    // 2. Carregar cliente
    const clientId = invoice.getString('client_id')
    let client = null
    if (clientId) {
      try {
        client = $app.findRecordById('users', clientId)
      } catch (_) {}
    }

    // 3. Carregar dados do escritório
    let office = null
    try {
      const offices = $app.findRecordsByFilter('office_settings', '', '-created', 1, 0)
      if (offices.length > 0) office = offices[0]
    } catch (_) {}

    const officeName = office ? office.getString('office_name') || 'Ô Vila!' : 'Ô Vila!'
    const officePhone = office ? office.getString('phone') || '' : ''
    const officeEmail = office ? office.getString('email') || '' : ''

    const clientName = client
      ? client.getString('name') || 'Prezado(a) Cliente'
      : 'Prezado(a) Cliente'
    const invoiceNumber = invoice.getString('invoice_number') || `#${invoice.id.slice(0, 8)}`
    const amountVal = invoice.getFloat('amount') || 0
    const fmtAmount = `R$ ${amountVal.toFixed(2).replace('.', ',')}`
    const dueDate = invoice.getString('due_date') || ''
    let fmtDueDate = dueDate
    if (dueDate && dueDate.includes('-')) {
      const parts = dueDate.slice(0, 10).split('-')
      if (parts.length === 3) fmtDueDate = `${parts[2]}/${parts[1]}/${parts[0]}`
    }

    const provider = (
      invoice.getString('payment_provider') ||
      (invoice.getString('inter_nosso_numero') ? 'inter' : 'asaas')
    ).toLowerCase()
    const billingType = (invoice.getString('asaas_billing_type') || 'BOLETO').toUpperCase()
    const paymentUrl = (
      invoice.getString('link_pagamento') ||
      invoice.getString('asaas_payment_url') ||
      ''
    ).trim()
    const bankSlipUrl = (
      invoice.getString('link_pdf_boleto') ||
      invoice.getString('asaas_bank_slip_url') ||
      ''
    ).trim()
    const identificationField = (
      invoice.getString('linha_digitavel') ||
      invoice.getString('asaas_identification_field') ||
      ''
    ).trim()
    const pixPayload = (
      invoice.getString('pix_copia_cola') ||
      invoice.getString('asaas_pix_payload') ||
      ''
    ).trim()
    const lateFeeVal = invoice.getFloat('asaas_late_fee_value') || 0
    const providerLabel = provider === 'inter' ? 'Banco Inter' : 'Asaas'

    // Se customMessage não foi passada, montar o texto padrão em português
    let messageText = customMessage
    if (!messageText) {
      let lines = []
      lines.push(`Olá, *${clientName}*! Tudo bem?`)
      lines.push(
        `Segue a cobrança da fatura *${invoiceNumber}* no valor de *${fmtAmount}*, com vencimento em *${fmtDueDate}*.`,
      )
      lines.push('')

      if (lateFeeVal > 0) {
        lines.push(
          `⚠️ *Atenção:* Em caso de atraso após o vencimento, incidirá multa de ${lateFeeVal}%.`,
        )
        lines.push('')
      }

      if (pixPayload) {
        lines.push(`🔑 *Pagamento via PIX (Copia e Cola):*`)
        lines.push(pixPayload)
        lines.push('')
      }
      if (identificationField) {
        lines.push(`📄 *Linha Digitável do Boleto:*`)
        lines.push(identificationField)
        lines.push('')
      }
      if (bankSlipUrl) {
        lines.push(`📥 *Baixar Boleto em PDF:* ${bankSlipUrl}`)
        lines.push('')
      }
      if (paymentUrl) {
        lines.push(`💳 *Link Direto de Pagamento (${providerLabel}):*`)
        lines.push(paymentUrl)
        lines.push('')
      }

      lines.push(`Atenciosamente,`)
      lines.push(`*${officeName}*`)
      if (officePhone) lines.push(`Contato: ${officePhone}`)
      messageText = lines.join('\n')
    }

    const nowIso = new Date().toISOString()
    let dispatchSuccess = false
    let dispatchStatus = 'sent'
    let dispatchError = ''
    let targetDestination = ''

    // ==========================================
    // CANAL 1: WHATSAPP
    // ==========================================
    if (channel === 'whatsapp') {
      const phoneToUse = recipientPhone || (client ? client.getString('phone') || '' : '')
      const cleanPhone = phoneToUse.replace(/\D/g, '')

      if (!cleanPhone) {
        return e.json(400, {
          success: false,
          message: 'Número de telefone do WhatsApp não informado e não encontrado no cadastro.',
        })
      }
      targetDestination = cleanPhone

      // Gravar mensagem na tabela whatsapp_messages
      let msgRecord = null
      try {
        const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
        msgRecord = new Record(msgCol)
        if (clientId) msgRecord.set('client_id', clientId)
        msgRecord.set('phone', cleanPhone)
        msgRecord.set('contact_name', clientName)
        msgRecord.set('direction', 'outbound')
        msgRecord.set('content', messageText)
        msgRecord.set('status', 'pending')
        msgRecord.set('sender_id', authRecord.id)
        msgRecord.set('priority', 'alta')
        msgRecord.set('classification', 'cliente_atual')
        msgRecord.set('meta', {
          tipo: 'cobranca_fatura',
          provider: provider,
          invoice_id: invoiceId,
          sent_at: nowIso,
        })
        $app.save(msgRecord)
      } catch (saveErr) {
        console.log('Erro ao salvar whatsapp_messages:', saveErr)
      }

      // Buscar configuração do WhatsApp
      let waConfig = null
      try {
        const configs = $app.findRecordsByFilter(
          'whatsapp_config',
          'is_active = true',
          '-created',
          1,
          0,
        )
        if (configs.length > 0) waConfig = configs[0]
      } catch (_) {}

      const provider = waConfig ? waConfig.getString('provider') || 'none' : 'none'

      if (provider === 'none') {
        // Modo estrutura pronta: gravou na fila
        dispatchSuccess = true
        dispatchStatus = 'queued'
      } else if (provider === 'meta_cloud') {
        const phoneId = waConfig.getString('phone_number_id')
        const token = waConfig.getString('api_token')
        if (phoneId && token) {
          try {
            const res = $http.send({
              url: `https://graph.facebook.com/v19.0/${phoneId}/messages`,
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                recipient_type: 'individual',
                to: cleanPhone,
                type: 'text',
                text: { preview_url: false, body: messageText },
              }),
              timeout: 20,
            })
            if (res.statusCode >= 200 && res.statusCode < 300) {
              dispatchSuccess = true
              dispatchStatus = 'sent'
              if (msgRecord) {
                msgRecord.set('status', 'sent')
                $app.save(msgRecord)
              }
            } else {
              dispatchSuccess = false
              dispatchStatus = 'failed'
              dispatchError = `Meta API retornou HTTP ${res.statusCode}`
              if (msgRecord) {
                msgRecord.set('status', 'failed')
                $app.save(msgRecord)
              }
            }
          } catch (mErr) {
            dispatchSuccess = false
            dispatchStatus = 'failed'
            dispatchError = (mErr && mErr.message) || 'Erro ao conectar à Meta API'
            if (msgRecord) {
              msgRecord.set('status', 'failed')
              $app.save(msgRecord)
            }
          }
        } else {
          dispatchSuccess = false
          dispatchStatus = 'failed'
          dispatchError = 'Configuração Meta incompleta (Phone ID ou Token ausente)'
        }
      } else if (provider === 'gateway') {
        const apiUrl = waConfig.getString('api_url')
        const instanceName = waConfig.getString('instance_name')
        const apiToken = waConfig.getString('api_token')
        if (apiUrl && apiToken) {
          try {
            let normPhone = cleanPhone
            while (normPhone.startsWith('0')) normPhone = normPhone.slice(1)
            if (normPhone.length === 10 || normPhone.length === 11) {
              normPhone = '55' + normPhone
            } else if (normPhone.startsWith('5555') && normPhone.length >= 14) {
              normPhone = normPhone.slice(2)
            }

            const sendUrl =
              apiUrl.replace(/\/+$/, '') + '/message/sendText/' + encodeURIComponent(instanceName)
            const res = $http.send({
              url: sendUrl,
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                apikey: apiToken,
              },
              body: JSON.stringify({
                number: normPhone,
                text: messageText,
                textMessage: { text: messageText },
              }),
              timeout: 20,
            })
            if (res.statusCode >= 200 && res.statusCode < 300) {
              dispatchSuccess = true
              dispatchStatus = 'sent'
              if (msgRecord) {
                msgRecord.set('status', 'sent')
                $app.save(msgRecord)
              }
            } else {
              const rawBody = (res.raw || '').toString()
              let detailed = `Gateway retornou HTTP ${res.statusCode}`
              try {
                const parsed = res.json || JSON.parse(rawBody || '{}')
                if (parsed.response && parsed.response.message) {
                  const m = parsed.response.message
                  detailed = Array.isArray(m) ? m.join('; ') : String(m)
                } else if (parsed.message) {
                  detailed = String(parsed.message)
                }
              } catch (_) {}
              dispatchSuccess = false
              dispatchStatus = 'failed'
              dispatchError = detailed
              if (msgRecord) {
                msgRecord.set('status', 'failed')
                $app.save(msgRecord)
              }
            }
          } catch (gErr) {
            dispatchSuccess = false
            dispatchStatus = 'failed'
            dispatchError = (gErr && gErr.message) || 'Erro de conexão com o Gateway'
            if (msgRecord) {
              msgRecord.set('status', 'failed')
              $app.save(msgRecord)
            }
          }
        } else {
          dispatchSuccess = false
          dispatchStatus = 'failed'
          dispatchError = 'Configuração do Gateway incompleta'
        }
      }
    }

    // ==========================================
    // CANAL 2: E-MAIL
    // ==========================================
    if (channel === 'email') {
      const emailToUse = recipientEmail || (client ? client.getString('email') || '' : '')
      if (!emailToUse || emailToUse.includes('@placeholder.com')) {
        return e.json(400, {
          success: false,
          message: 'E-mail do cliente não informado ou é um e-mail temporário.',
        })
      }
      targetDestination = emailToUse

      try {
        const senderAddress = (
          officeEmail ||
          $app.settings()?.meta?.senderAddress ||
          'financeiro@vilamaiorcontabilidade.com.br'
        ).trim()
        const senderName =
          officeName || $app.settings()?.meta?.senderName || 'Ô Vila! Escritório Inteligente'

        let paymentButtonHtml = ''
        if (paymentUrl) {
          paymentButtonHtml = `
            <div style="margin: 25px 0; text-align: center;">
              <a href="${paymentUrl}" target="_blank" style="background-color: #0d9488; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; display: inline-block;">
                Visualizar e Pagar Fatura (${fmtAmount})
              </a>
            </div>
          `
        }

        let pixSectionHtml = ''
        if (pixPayload) {
          pixSectionHtml = `
            <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 15px; margin: 15px 0;">
              <strong style="color: #166534; display: block; margin-bottom: 6px;">Chave PIX Copia e Cola:</strong>
              <div style="background-color: #ffffff; border: 1px dashed #86efac; border-radius: 4px; padding: 10px; font-family: monospace; font-size: 11px; word-break: break-all; color: #1e293b;">
                ${pixPayload}
              </div>
            </div>
          `
        }

        let boletoSectionHtml = ''
        if (identificationField || bankSlipUrl) {
          boletoSectionHtml = `
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 15px; margin: 15px 0;">
              <strong style="color: #334155; display: block; margin-bottom: 6px;">Boleto Bancário:</strong>
              ${
                identificationField
                  ? `<div style="background-color: #ffffff; border: 1px dashed #cbd5e1; border-radius: 4px; padding: 10px; font-family: monospace; font-size: 12px; word-break: break-all; color: #0f172a; margin-bottom: 8px;">
                      Linha digitável: ${identificationField}
                    </div>`
                  : ''
              }
              ${
                bankSlipUrl
                  ? `<a href="${bankSlipUrl}" target="_blank" style="color: #0284c7; text-decoration: underline; font-weight: bold; font-size: 13px;">
                      Download do Boleto em PDF &rarr;
                    </a>`
                  : ''
              }
            </div>
          `
        }

        let lateFeeHtml = ''
        if (lateFeeVal > 0) {
          lateFeeHtml = `
            <div style="background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 12px; margin: 15px 0; font-size: 13px; color: #92400e;">
              ⚠️ <strong>Condições por atraso:</strong> Multa de ${lateFeeVal}% após a data de vencimento.
            </div>
          `
        }

        const emailHtml = `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8" />
            <title>Cobrança de Fatura ${invoiceNumber}</title>
          </head>
          <body style="font-family: Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 20px; color: #1e293b;">
            <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 2px 6px rgba(0,0,0,0.05);">
              <div style="background-color: #1e3a8a; padding: 24px; text-align: center; color: #ffffff;">
                <h1 style="margin: 0; font-size: 22px;">${officeName}</h1>
                <p style="margin: 5px 0 0; font-size: 13px; opacity: 0.9;">Aviso de Cobrança / Fatura</p>
              </div>

              <div style="padding: 24px;">
                <p style="font-size: 15px; margin-top: 0;">Olá, <strong>${clientName}</strong>,</p>
                <p style="font-size: 14px; line-height: 1.5;">
                  Informamos que a fatura <strong>${invoiceNumber}</strong> no valor de <strong style="color: #0f766e; font-size: 16px;">${fmtAmount}</strong> já está disponível com vencimento em <strong>${fmtDueDate}</strong>.
                </p>

                ${lateFeeHtml}
                ${paymentButtonHtml}
                ${pixSectionHtml}
                ${boletoSectionHtml}

                <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; line-height: 1.6;">
                  <p style="margin: 0;">Dúvidas sobre esta cobrança? Entre em contato conosco.</p>
                  ${officePhone ? `<p style="margin: 2px 0;">Telefone/WhatsApp: ${officePhone}</p>` : ''}
                  ${officeEmail ? `<p style="margin: 2px 0;">E-mail: ${officeEmail}</p>` : ''}
                </div>
              </div>
            </div>
          </body>
          </html>
        `

        const mailMsg = new MailerMessage({
          from: { address: senderAddress, name: senderName },
          to: [{ address: emailToUse }],
          subject: `Cobrança de Fatura ${invoiceNumber} - ${fmtAmount} (${officeName})`,
          html: emailHtml,
        })

        $app.newMailClient().send(mailMsg)
        dispatchSuccess = true
        dispatchStatus = 'sent'
      } catch (mailErr) {
        dispatchSuccess = false
        dispatchStatus = 'failed'
        dispatchError = (mailErr && mailErr.message) || 'Falha ao enviar e-mail transacional'
        console.log('Erro no envio de e-mail:', mailErr)
      }
    }

    // ==========================================
    // 4. ATUALIZAR HISTÓRICO NA FATURA
    // ==========================================
    try {
      let history = []
      const rawHistory = invoice.get('asaas_send_history')
      if (rawHistory) {
        if (Array.isArray(rawHistory)) {
          history = rawHistory
        } else if (typeof rawHistory === 'string') {
          try {
            const parsed = JSON.parse(rawHistory)
            if (Array.isArray(parsed)) history = parsed
          } catch (_) {}
        }
      }

      const newEntry = {
        id: 'send_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
        channel: String(channel || 'whatsapp'),
        destination: String(targetDestination || ''),
        status: String(dispatchStatus || 'pending'),
        sent_at: String(nowIso),
        sent_by_id: String(authRecord.id || ''),
        sent_by_name: String(authRecord.getString('name') || 'Usuário'),
        error: dispatchError ? String(dispatchError) : null,
      }
      history.push(newEntry)

      // Garantir objeto JS puro serializável (sem undefined nem referências circulares)
      const sanitizedHistory = JSON.parse(JSON.stringify(history))
      invoice.set('asaas_send_history', sanitizedHistory)
      invoice.set('asaas_last_sent_channel', channel)
      invoice.set('asaas_last_sent_at', nowIso)
      $app.save(invoice)
    } catch (histErr) {
      console.log('Erro ao salvar histórico na fatura:', histErr)
    }

    return e.json(200, {
      success: dispatchSuccess,
      status: dispatchStatus,
      channel: channel,
      destination: targetDestination,
      error: dispatchError || null,
      message: dispatchSuccess
        ? channel === 'whatsapp'
          ? dispatchStatus === 'queued'
            ? 'Cobrança gravada na fila de WhatsApp com sucesso.'
            : 'Cobrança enviada com sucesso pelo WhatsApp!'
          : 'Cobrança enviada com sucesso por E-mail!'
        : `Erro ao enviar cobrança: ${dispatchError || 'Tente novamente.'}`,
    })
  },
  $apis.requireAuth(),
)
