// Endpoint de envio de cobranças em LOTE
// POST /backend/v1/asaas/send-bulk
// Processa item a item com resiliência: falha em uma não bloqueia as demais.
// Suporta 'auto' (whatsapp se tiver phone, senão email), 'whatsapp' (forçar) e 'email' (forçar).

routerAdd(
  'POST',
  '/backend/v1/asaas/send-bulk',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { success: false, message: 'Autenticação necessária.' })
    }

    const body = e.requestInfo().body || {}
    const invoiceIds = Array.isArray(body.invoice_ids) ? body.invoice_ids : []
    const preferredChannel = (body.channel || 'auto').trim().toLowerCase() // 'auto' | 'whatsapp' | 'email'

    if (invoiceIds.length === 0) {
      return e.json(400, {
        success: false,
        message: 'Nenhuma fatura selecionada para envio em lote.',
      })
    }

    // Carregar configurações de escritório e whatsapp uma vez
    let office = null
    try {
      const offices = $app.findRecordsByFilter('office_settings', '', '-created', 1, 0)
      if (offices.length > 0) office = offices[0]
    } catch (_) {}

    const officeName = office ? office.getString('office_name') || 'Ô Vila!' : 'Ô Vila!'
    const officePhone = office ? office.getString('phone') || '' : ''
    const officeEmail = office ? office.getString('email') || '' : ''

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

    const waProvider = waConfig ? waConfig.getString('provider') || 'none' : 'none'
    const waPhoneId = waConfig ? waConfig.getString('phone_number_id') || '' : ''
    const waToken = waConfig ? waConfig.getString('api_token') || '' : ''
    const waApiUrl = waConfig ? waConfig.getString('api_url') || '' : ''
    const waInstance = waConfig ? waConfig.getString('instance_name') || '' : ''

    const results = []
    let totalSent = 0
    let totalSkipped = 0
    let totalFailed = 0

    const nowIso = new Date().toISOString()
    const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')

    for (let i = 0; i < invoiceIds.length; i++) {
      const invId = invoiceIds[i]
      let invoice = null
      try {
        invoice = $app.findRecordById('invoices', invId)
      } catch (_) {
        results.push({
          invoice_id: invId,
          status: 'skipped',
          reason: 'Fatura não encontrada',
        })
        totalSkipped++
        continue
      }

      const invNumber = invoice.getString('invoice_number') || `#${invoice.id.slice(0, 8)}`

      // 1. Verificar se fatura tem cobrança Asaas gerada
      const asaasPaymentId = (invoice.getString('asaas_payment_id') || '').trim()
      const paymentUrl = (invoice.getString('asaas_payment_url') || '').trim()
      const bankSlipUrl = (invoice.getString('asaas_bank_slip_url') || '').trim()
      const identificationField = (invoice.getString('asaas_identification_field') || '').trim()
      const pixPayload = (invoice.getString('asaas_pix_payload') || '').trim()
      const billingType = (invoice.getString('asaas_billing_type') || 'BOLETO').toUpperCase()
      const lateFeeVal = invoice.getFloat('asaas_late_fee_value') || 0

      if (!asaasPaymentId && !paymentUrl && !identificationField && !pixPayload) {
        results.push({
          invoice_id: invId,
          invoice_number: invNumber,
          status: 'skipped',
          reason: 'Sem cobrança Asaas gerada ainda para esta fatura',
        })
        totalSkipped++
        continue
      }

      // 2. Carregar cliente
      const clientId = invoice.getString('client_id')
      let client = null
      if (clientId) {
        try {
          client = $app.findRecordById('users', clientId)
        } catch (_) {}
      }

      const clientName = client ? client.getString('name') || 'Cliente' : 'Cliente'
      const clientPhone = client ? (client.getString('phone') || '').replace(/\D/g, '') : ''
      const rawEmail = client ? client.getString('email') || '' : ''
      const clientEmail = rawEmail && !rawEmail.includes('@placeholder.com') ? rawEmail : ''

      // 3. Decidir canal a ser utilizado
      let channelToUse = preferredChannel
      if (preferredChannel === 'auto') {
        if (clientPhone) {
          channelToUse = 'whatsapp'
        } else if (clientEmail) {
          channelToUse = 'email'
        } else {
          results.push({
            invoice_id: invId,
            invoice_number: invNumber,
            client_name: clientName,
            status: 'skipped',
            reason: 'Cliente não possui WhatsApp nem E-mail válido cadastrado',
          })
          totalSkipped++
          continue
        }
      } else if (preferredChannel === 'whatsapp') {
        if (!clientPhone) {
          results.push({
            invoice_id: invId,
            invoice_number: invNumber,
            client_name: clientName,
            status: 'skipped',
            reason: 'Cliente não possui número de WhatsApp cadastrado',
          })
          totalSkipped++
          continue
        }
      } else if (preferredChannel === 'email') {
        if (!clientEmail) {
          results.push({
            invoice_id: invId,
            invoice_number: invNumber,
            client_name: clientName,
            status: 'skipped',
            reason: 'Cliente não possui e-mail cadastrado ou é e-mail temporário',
          })
          totalSkipped++
          continue
        }
      }

      // 4. Montar dados da cobrança
      const amountVal = invoice.getFloat('amount') || 0
      const fmtAmount = `R$ ${amountVal.toFixed(2).replace('.', ',')}`
      const dueDate = invoice.getString('due_date') || ''
      let fmtDueDate = dueDate
      if (dueDate && dueDate.includes('-')) {
        const parts = dueDate.slice(0, 10).split('-')
        if (parts.length === 3) fmtDueDate = `${parts[2]}/${parts[1]}/${parts[0]}`
      }

      // Mensagem para WhatsApp
      const lines = []
      lines.push(`Olá, *${clientName}*! Tudo bem?`)
      lines.push(
        `Segue a cobrança da fatura *${invNumber}* no valor de *${fmtAmount}*, com vencimento em *${fmtDueDate}*.`,
      )
      lines.push('')

      if (lateFeeVal > 0) {
        lines.push(
          `⚠️ *Atenção:* Em caso de atraso após o vencimento, incidirá multa de ${lateFeeVal}%.`,
        )
        lines.push('')
      }

      if (billingType === 'PIX' && pixPayload) {
        lines.push(`🔑 *Pagamento via PIX (Copia e Cola):*`)
        lines.push(pixPayload)
        lines.push('')
      } else if (billingType === 'BOLETO') {
        if (identificationField) {
          lines.push(`📄 *Linha Digitável do Boleto:*`)
          lines.push(identificationField)
          lines.push('')
        }
        if (bankSlipUrl) {
          lines.push(`📥 *Baixar Boleto em PDF:* ${bankSlipUrl}`)
          lines.push('')
        }
      }

      if (paymentUrl) {
        lines.push(`💳 *Link Direto de Pagamento (Asaas):*`)
        lines.push(paymentUrl)
        lines.push('')
      }

      lines.push(`Atenciosamente,`)
      lines.push(`*${officeName}*`)
      if (officePhone) lines.push(`Contato: ${officePhone}`)
      const messageContent = lines.join('\n')

      let itemSuccess = false
      let itemStatus = 'sent'
      let itemError = ''

      // 5. Executar disparo do canal
      if (channelToUse === 'whatsapp') {
        let msgRecord = null
        try {
          msgRecord = new Record(msgCol)
          if (clientId) msgRecord.set('client_id', clientId)
          msgRecord.set('phone', clientPhone)
          msgRecord.set('contact_name', clientName)
          msgRecord.set('direction', 'outbound')
          msgRecord.set('content', messageContent)
          msgRecord.set('status', 'pending')
          msgRecord.set('sender_id', authRecord.id)
          msgRecord.set('priority', 'alta')
          msgRecord.set('classification', 'cliente_atual')
          msgRecord.set('meta', {
            tipo: 'cobranca_lote',
            invoice_id: invId,
            sent_at: nowIso,
          })
          $app.save(msgRecord)
        } catch (_) {}

        if (waProvider === 'none') {
          itemSuccess = true
          itemStatus = 'queued'
        } else if (waProvider === 'meta_cloud') {
          if (waPhoneId && waToken) {
            try {
              const res = $http.send({
                url: `https://graph.facebook.com/v19.0/${waPhoneId}/messages`,
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${waToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  messaging_product: 'whatsapp',
                  recipient_type: 'individual',
                  to: clientPhone,
                  type: 'text',
                  text: { preview_url: false, body: messageContent },
                }),
                timeout: 20,
              })
              if (res.statusCode >= 200 && res.statusCode < 300) {
                itemSuccess = true
                itemStatus = 'sent'
                if (msgRecord) {
                  msgRecord.set('status', 'sent')
                  $app.save(msgRecord)
                }
              } else {
                itemSuccess = false
                itemStatus = 'failed'
                itemError = `Meta API HTTP ${res.statusCode}`
                if (msgRecord) {
                  msgRecord.set('status', 'failed')
                  $app.save(msgRecord)
                }
              }
            } catch (err) {
              itemSuccess = false
              itemStatus = 'failed'
              itemError = (err && err.message) || 'Erro conexão Meta'
              if (msgRecord) {
                msgRecord.set('status', 'failed')
                $app.save(msgRecord)
              }
            }
          } else {
            itemSuccess = false
            itemStatus = 'failed'
            itemError = 'Configuração Meta incompleta'
          }
        } else if (waProvider === 'gateway') {
          if (waApiUrl && waToken) {
            try {
              let normPhone = clientPhone
              while (normPhone.startsWith('0')) normPhone = normPhone.slice(1)
              if (normPhone.length === 10 || normPhone.length === 11) {
                normPhone = '55' + normPhone
              } else if (normPhone.startsWith('5555') && normPhone.length >= 14) {
                normPhone = normPhone.slice(2)
              }

              const sendUrl =
                waApiUrl.replace(/\/+$/, '') + '/message/sendText/' + encodeURIComponent(waInstance)
              const res = $http.send({
                url: sendUrl,
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  apikey: waToken,
                },
                body: JSON.stringify({
                  number: normPhone,
                  text: messageContent,
                  textMessage: { text: messageContent },
                }),
                timeout: 20,
              })
              if (res.statusCode >= 200 && res.statusCode < 300) {
                itemSuccess = true
                itemStatus = 'sent'
                if (msgRecord) {
                  msgRecord.set('status', 'sent')
                  $app.save(msgRecord)
                }
              } else {
                const rawResp = (res.raw || '').toString()
                let detailed = `Gateway retornou HTTP ${res.statusCode}`
                try {
                  const parsed = res.json || JSON.parse(rawResp || '{}')
                  if (parsed.response && parsed.response.message) {
                    const m = parsed.response.message
                    detailed = Array.isArray(m) ? m.join('; ') : String(m)
                  } else if (parsed.message) {
                    detailed = String(parsed.message)
                  }
                } catch (_) {}
                itemSuccess = false
                itemStatus = 'failed'
                itemError = detailed
                if (msgRecord) {
                  msgRecord.set('status', 'failed')
                  $app.save(msgRecord)
                }
              }
            } catch (err) {
              itemSuccess = false
              itemStatus = 'failed'
              itemError = (err && err.message) || 'Erro conexão Gateway'
              if (msgRecord) {
                msgRecord.set('status', 'failed')
                $app.save(msgRecord)
              }
            }
          } else {
            itemSuccess = false
            itemStatus = 'failed'
            itemError = 'Configuração Gateway incompleta'
          }
        }
      } else if (channelToUse === 'email') {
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
              <title>Cobrança de Fatura ${invNumber}</title>
            </head>
            <body style="font-family: Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 20px; color: #1e293b;">
              <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
                <div style="background-color: #1e3a8a; padding: 24px; text-align: center; color: #ffffff;">
                  <h1 style="margin: 0; font-size: 22px;">${officeName}</h1>
                  <p style="margin: 5px 0 0; font-size: 13px; opacity: 0.9;">Aviso de Cobrança / Fatura</p>
                </div>
                <div style="padding: 24px;">
                  <p style="font-size: 15px; margin-top: 0;">Olá, <strong>${clientName}</strong>,</p>
                  <p style="font-size: 14px; line-height: 1.5;">
                    Informamos que a fatura <strong>${invNumber}</strong> no valor de <strong style="color: #0f766e; font-size: 16px;">${fmtAmount}</strong> já está disponível com vencimento em <strong>${fmtDueDate}</strong>.
                  </p>
                  ${lateFeeHtml}
                  ${paymentButtonHtml}
                  ${pixSectionHtml}
                  ${boletoSectionHtml}
                  <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b;">
                    <p style="margin: 0;">Dúvidas? Entre em contato conosco.</p>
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
            to: [{ address: clientEmail }],
            subject: `Cobrança de Fatura ${invNumber} - ${fmtAmount} (${officeName})`,
            html: emailHtml,
          })

          $app.newMailClient().send(mailMsg)
          itemSuccess = true
          itemStatus = 'sent'
        } catch (mailErr) {
          itemSuccess = false
          itemStatus = 'failed'
          itemError = (mailErr && mailErr.message) || 'Erro ao enviar e-mail'
        }
      }

      // 6. Atualizar histórico na fatura garantindo objeto JS serializável (sem undefined ou classes nativas)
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
        history.push({
          id: 'bulk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
          channel: String(channelToUse || 'whatsapp'),
          destination: String(channelToUse === 'whatsapp' ? clientPhone : clientEmail),
          status: String(itemStatus || 'pending'),
          sent_at: String(nowIso),
          sent_by_id: String(authRecord.id || ''),
          sent_by_name: String(authRecord.getString('name') || 'Usuário'),
          error: itemError ? String(itemError) : null,
        })
        const cleanHistory = JSON.parse(JSON.stringify(history))
        invoice.set('asaas_send_history', cleanHistory)
        invoice.set('asaas_last_sent_channel', channelToUse)
        invoice.set('asaas_last_sent_at', nowIso)
        $app.save(invoice)
      } catch (histErr) {
        console.log('[asaas_send_bulk] Erro ao salvar histórico na fatura:', histErr)
      }

      if (itemSuccess) {
        totalSent++
        results.push({
          invoice_id: invId,
          invoice_number: invNumber,
          client_name: clientName,
          channel: channelToUse,
          destination: channelToUse === 'whatsapp' ? clientPhone : clientEmail,
          status: 'sent',
        })
      } else {
        totalFailed++
        results.push({
          invoice_id: invId,
          invoice_number: invNumber,
          client_name: clientName,
          channel: channelToUse,
          status: 'failed',
          reason: itemError || 'Falha no disparo',
        })
      }
    }

    return e.json(200, {
      success: true,
      total_requested: invoiceIds.length,
      total_sent: totalSent,
      total_skipped: totalSkipped,
      total_failed: totalFailed,
      results: results,
      message: `Processamento em lote concluído: ${totalSent} enviadas, ${totalSkipped} ignoradas e ${totalFailed} com falha.`,
    })
  },
  $apis.requireAuth(),
)
