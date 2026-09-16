// Webhook WhatsApp para recepção, triagem inteligente e escalonamento (Ô Vila!)
// Suporta validação de desafio Meta Cloud API (hub.mode, hub.verify_token, hub.challenge)
// Suporta payloads oficiais Meta WhatsApp Cloud API (entry[0].changes[0].value.messages) e gateways alternativos/simplificados.
// Modo de operação: "Triagem + Escalonamento"

// 1. GET para verificação do Webhook (Meta Cloud API Challenge)
routerAdd('GET', '/backend/v1/whatsapp/webhook', (e) => {
  const reqInfo = e.requestInfo()
  const query = reqInfo.query || {}

  const mode = query['hub.mode'] || query['mode'] || ''
  const token = query['hub.verify_token'] || query['verify_token'] || query['token'] || ''
  const challenge = query['hub.challenge'] || query['challenge'] || ''

  // Buscar segredo configurado (env var ou whatsapp_config)
  let expectedToken = $os.getenv('WHATSAPP_WEBHOOK_SECRET') || ''
  if (!expectedToken) {
    try {
      const configs = $app.findRecordsByFilter('whatsapp_config', '-created', 1, 0)
      if (configs.length > 0) {
        expectedToken =
          configs[0].getString('webhook_secret') || configs[0].getString('api_token') || ''
      }
    } catch (_) {}
  }

  // Se houver um token esperado, validar. Se nenhum token configurado, permitir validação de setup ou checar igualdade.
  if (expectedToken && token !== expectedToken) {
    return e.json(403, { error: 'Verification token mismatch' })
  }

  if (mode === 'subscribe' || challenge) {
    // Retornar o challenge puro exigido pela Meta Cloud API
    return e.string(200, challenge || 'ok')
  }

  return e.json(200, {
    status: 'ok',
    message: 'WhatsApp Webhook endpoint ativo na Vilamaior Contabilidade.',
  })
})

// 2. POST para recepção de mensagens do WhatsApp
routerAdd('POST', '/backend/v1/whatsapp/webhook', (e) => {
  const reqInfo = e.requestInfo()
  const query = reqInfo.query || {}
  const headers = reqInfo.headers || {}

  // Verificação de segurança (se token configurado)
  const incomingToken =
    headers['x-hub-signature-256'] ||
    headers['x-webhook-secret'] ||
    headers['x-api-key'] ||
    query['token'] ||
    query['verify_token'] ||
    ''

  let expectedToken = $os.getenv('WHATSAPP_WEBHOOK_SECRET') || ''
  let waConfig = null
  try {
    const configs = $app.findRecordsByFilter('whatsapp_config', '-created', 1, 0)
    if (configs.length > 0) {
      waConfig = configs[0]
      if (!expectedToken) {
        expectedToken =
          waConfig.getString('webhook_secret') || waConfig.getString('api_token') || ''
      }
    }
  } catch (_) {}

  // Se token configurado e requisição passar query/header token diferente
  if (
    expectedToken &&
    incomingToken &&
    incomingToken !== expectedToken &&
    !incomingToken.startsWith('sha256=')
  ) {
    return e.json(401, { error: 'Unauthorized webhook request' })
  }

  let body = {}
  try {
    body = reqInfo.body || {}
  } catch (_) {
    return e.json(400, { error: 'Invalid JSON body' })
  }

  // Extração unificada de mensagens:
  // Formato Meta: entry[0].changes[0].value.messages[0]
  // Formato Gateway Simplificado: { phone: "...", message: "...", name: "..." } ou { from: "...", text: "..." }
  let extractedMessages = []

  if (Array.isArray(body.entry)) {
    for (let i = 0; i < body.entry.length; i++) {
      const entry = body.entry[i]
      const changes = entry.changes || []
      for (let j = 0; j < changes.length; j++) {
        const change = changes[j]
        const val = change.value || {}
        const contacts = val.contacts || []
        const contactName =
          contacts.length > 0 && contacts[0].profile ? contacts[0].profile.name : ''
        const msgs = val.messages || []
        for (let k = 0; k < msgs.length; k++) {
          const m = msgs[k]
          let text = ''
          if (m.type === 'text' && m.text) {
            text = m.text.body || ''
          } else if (m.type === 'button' && m.button) {
            text = m.button.text || ''
          } else if (m.type === 'interactive' && m.interactive) {
            text =
              (m.interactive.button_reply && m.interactive.button_reply.title) ||
              (m.interactive.list_reply && m.interactive.list_reply.title) ||
              ''
          } else if (m.caption) {
            text = m.caption
          }

          if (m.from) {
            extractedMessages.push({
              phone: m.from,
              contactName: contactName || '',
              content: text,
              messageId: m.id || '',
              raw: m,
            })
          }
        }
      }
    }
  } else if (body.phone || body.from || body.number) {
    // Gateway simplificado
    const phone = body.phone || body.from || body.number || ''
    const content = body.message || body.content || body.text || (body.data && body.data.text) || ''
    const contactName = body.contact_name || body.name || (body.contact && body.contact.name) || ''
    if (phone && content) {
      extractedMessages.push({
        phone: phone.toString(),
        contactName: contactName,
        content: content.toString(),
        messageId: body.id || '',
        raw: body,
      })
    }
  }

  // Se for apenas evento de status da Meta (ex: status: "delivered", "read"), acusar recebimento sem erro
  if (extractedMessages.length === 0) {
    return e.json(200, {
      status: 'acknowledged',
      message: 'No incoming user message found in payload (likely status notification)',
    })
  }

  // Buscar admin padrão para atribuir contexto de conversa do agente e notificações
  let defaultAdminId = ''
  let defaultAdminEmail = ''
  try {
    const admins = $app.findRecordsByFilter('users', "role = 'admin'", 'created', 1, 0)
    if (admins.length > 0) {
      defaultAdminId = admins[0].id
      defaultAdminEmail = admins[0].getString('email') || ''
    }
  } catch (_) {}

  const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
  const notifsCol = $app.findCollectionByNameOrId('notifications')
  const results = []

  for (let idx = 0; idx < extractedMessages.length; idx++) {
    const item = extractedMessages[idx]
    const rawPhone = item.phone.toString()
    const cleanDigits = rawPhone.replace(/\D/g, '')
    const content = (item.content || '').trim()

    // 1. Identificar cliente na coleção users
    let clientId = ''
    let matchedUser = null
    let classification = 'desconhecido'
    let contactDisplayName = item.contactName || ''

    try {
      const users = $app.findRecordsByFilter('users', '', '-created', 500, 0)
      for (let uIdx = 0; uIdx < users.length; uIdx++) {
        const u = users[uIdx]
        const uPhone = (u.getString('phone') || '').replace(/\D/g, '')
        if (
          uPhone &&
          (cleanDigits.endsWith(uPhone) ||
            uPhone.endsWith(cleanDigits) ||
            cleanDigits.includes(uPhone))
        ) {
          clientId = u.id
          matchedUser = u
          contactDisplayName = u.getString('name') || contactDisplayName
          break
        }
      }
    } catch (_) {}

    // Classificação conforme status do cliente na base
    if (matchedUser) {
      const cStatus = matchedUser.getString('contract_status')
      const role = matchedUser.getString('role')
      const isActive = matchedUser.get('is_active')

      if (cStatus === 'ativo' || role === 'client' || isActive) {
        classification = 'cliente_atual'
      } else if (cStatus === 'inativo' || cStatus === 'suspenso') {
        classification = 'lead_inativo'
      } else {
        classification = 'lead_qualificado'
      }
    } else {
      // Verificar heurística no texto da mensagem
      const lowerContent = content.toLowerCase()
      if (
        lowerContent.includes('orçamento') ||
        lowerContent.includes('abrir empresa') ||
        lowerContent.includes('proposta') ||
        lowerContent.includes('contratar') ||
        lowerContent.includes('honorários') ||
        lowerContent.includes('produtor rural') ||
        lowerContent.includes('transportadora')
      ) {
        classification = 'lead_qualificado'
      } else {
        classification = 'desconhecido'
      }
    }

    // 2. Classificação de Prioridade (Triagem inteligente)
    // Alta: prazos legais, multa, fiscal, bloqueio, urgente, autuação, rescisão
    // Média: orçamentos, novos leads, certidões, dúvidas
    // Baixa: institucional, reativação, saudações
    let priority = 'baixa'
    const lower = content.toLowerCase()
    const highKeywords = [
      'urgente',
      'multa',
      'prazo',
      'vencimento',
      'bloqueio',
      'fiscal',
      'receita',
      'sefaz',
      'intimacao',
      'notificacao',
      'auto de infracao',
      'darf',
      'parcelamento',
      'rntrc vencido',
      'suspensao',
      'cnd',
    ]

    const medKeywords = [
      'duvida',
      'nota fiscal',
      'nfe',
      'nfse',
      'cte',
      'mdfe',
      'abertura',
      'proposta',
      'reuniao',
      'honorario',
      'contrato',
      'recibo',
      'esocial',
      'folha',
      'declaracao',
    ]

    let isHigh = false
    for (let k = 0; k < highKeywords.length; k++) {
      if (lower.includes(highKeywords[k])) {
        isHigh = true
        break
      }
    }

    if (isHigh) {
      priority = 'alta'
    } else {
      let isMed = false
      for (let k = 0; k < medKeywords.length; k++) {
        if (lower.includes(medKeywords[k])) {
          isMed = true
          break
        }
      }
      if (isMed || classification === 'lead_qualificado' || classification === 'cliente_atual') {
        priority = 'media'
      }
    }

    // 3. Registrar a mensagem na coleção whatsapp_messages (status inicial: recebida)
    const msgRecord = new Record(msgCol)
    msgRecord.set('phone', cleanDigits || rawPhone)
    msgRecord.set('contact_name', contactDisplayName || 'Interlocutor WhatsApp')
    if (clientId) msgRecord.set('client_id', clientId)
    msgRecord.set('direction', 'inbound')
    msgRecord.set('content', content || '[Mensagem vazia/mídia]')
    msgRecord.set('classification', classification)
    msgRecord.set('priority', priority)
    msgRecord.set('status', 'recebida')
    msgRecord.set('meta', {
      raw_phone: rawPhone,
      message_id: item.messageId,
      gateway_payload: item.raw || null,
      received_at: new Date().toISOString(),
    })
    $app.save(msgRecord)

    // 4. Modo "Triagem + Escalonamento" com o agente nativo "Ô Vila!"
    // Chamar o agente nativo com um contexto de triagem para gerar a resposta adequada
    let agentReply = ''
    let conversationId = ''
    let isEscalated = false

    if (defaultAdminId && content) {
      try {
        const triagePrompt = `[MENSAGEM RECEBIDA VIA WHATSAPP]
Remetente: ${contactDisplayName || 'Desconhecido'} (${cleanDigits || rawPhone})
Classificação da Base: ${classification.toUpperCase()}
Prioridade Estimada: ${priority.toUpperCase()}
Mensagem do Interlocutor: "${content}"

INSTRUÇÕES DO MODO TRIAGEM + ESCALONAMENTO:
- Analise a mensagem com base no seu papel de Ô Vila! (secretário virtual executivo da Vilamaior Contabilidade).
- Se a mensagem contiver dúvida rotineira ou solicitação inicial, formule uma resposta breve, cordial e executiva para o WhatsApp (máximo 3 frases).
- Se a solicitação for de ALTA URGÊNCIA, risco fiscal/legal ou exigir orientação contábil/fiscal definitiva do proprietário, sinalize explicitamente no início [ESCALONAR: SIM] e forneça um resumo executivo para o administrador.`

        const agentResult = $ai.agent('o-vila').chat({
          user_id: defaultAdminId,
          message: triagePrompt,
        })

        agentReply = (agentResult.content || '').trim()
        conversationId = agentResult.conversation_id || ''

        if (
          agentReply.includes('[ESCALONAR: SIM]') ||
          priority === 'alta' ||
          lower.includes('falar com o dono') ||
          lower.includes('falar com felipe') ||
          lower.includes('orientacao fiscal')
        ) {
          isEscalated = true
        }
      } catch (agentErr) {
        console.log('Aviso: Agente Ô Vila indisponível para triagem automática:', agentErr)
      }
    }

    // 5. Encaminhamento / Escalonamento
    if (isEscalated || priority === 'alta') {
      msgRecord.set('status', 'encaminhada')
      if (conversationId) msgRecord.set('agent_conversation_id', conversationId)
      $app.save(msgRecord)

      // Criar Notificação no sino interno do sistema para o gestor
      try {
        const notif = new Record(notifsCol)
        notif.set('user_id', defaultAdminId)
        notif.set(
          'title',
          `WhatsApp Escalonado [${priority.toUpperCase()}]: ${contactDisplayName || cleanDigits}`,
        )
        const summaryText = `Mensagem: "${content}". Interlocutor classificado como ${classification}. Requer atenção direta do gestor.`
        notif.set('body', summaryText)
        notif.set('message', summaryText)
        notif.set('type', 'whatsapp_escalonado')
        notif.set('entity_id', msgRecord.id)
        notif.set('read', false)
        $app.save(notif)
      } catch (nErr) {
        console.log('Erro ao criar notificação de escalonamento:', nErr)
      }

      // Enviar e-mail de alerta caso configurado
      if (defaultAdminEmail) {
        try {
          const senderEmail =
            $app.settings()?.meta?.senderAddress || 'notificacoes@vilamaiorcontabilidade.com.br'
          const senderName = $app.settings()?.meta?.senderName || 'Vilamaior Contabilidade'
          const emailSubject = `[URGENTE WHATSAPP] Atendimento Escalonado - ${contactDisplayName || cleanDigits}`
          const emailHtml = `
            <div style="font-family: sans-serif; padding: 20px; color: #1e293b;">
              <h2 style="color: #b91c1c;">Atenção: Mensagem de WhatsApp Escalonada</h2>
              <p>O agente Ô Vila! identificou uma solicitação que requer intervenção direta do gestor:</p>
              <table style="width: 100%; border-collapse: collapse; margin: 15px 0;">
                <tr><td style="padding: 6px 0; font-weight: bold;">Contato:</td><td>${contactDisplayName} (${cleanDigits})</td></tr>
                <tr><td style="padding: 6px 0; font-weight: bold;">Classificação:</td><td>${classification}</td></tr>
                <tr><td style="padding: 6px 0; font-weight: bold;">Prioridade:</td><td><span style="color: red; font-weight: bold;">${priority.toUpperCase()}</span></td></tr>
                <tr><td style="padding: 6px 0; font-weight: bold;">Mensagem:</td><td style="background: #f1f5f9; padding: 10px; border-radius: 6px;">${content}</td></tr>
              </table>
              <p style="font-size: 13px; color: #64748b;">Acesse a aba de Integrações/WhatsApp no painel para responder.</p>
            </div>
          `
          const mailMsg = new MailerMessage({
            from: { address: senderEmail, name: senderName },
            to: [{ address: defaultAdminEmail }],
            subject: emailSubject,
            html: emailHtml,
          })
          $app.newMailClient().send(mailMsg)
        } catch (_) {}
      }

      results.push({
        id: msgRecord.id,
        phone: cleanDigits,
        status: 'encaminhada',
        escalated: true,
        priority: priority,
        classification: classification,
        auto_reply: null,
      })
    } else {
      // Triagem padrão / resposta informativa
      // Limpar marcador interno do agente caso exista
      const cleanedReply = agentReply.replace(/\[ESCALONAR:.*?\]/gi, '').trim()
      const finalReply =
        cleanedReply ||
        (waConfig && waConfig.getString('default_greeting')) ||
        'Olá! Agradecemos o contato com a Vilamaior Contabilidade. Sua solicitação foi recebida e nossa equipe já está verificando.'

      msgRecord.set('status', 'triada')
      if (conversationId) msgRecord.set('agent_conversation_id', conversationId)
      $app.save(msgRecord)

      // Registrar mensagem de saída outbound em whatsapp_messages
      const outRecord = new Record(msgCol)
      outRecord.set('phone', cleanDigits || rawPhone)
      outRecord.set('contact_name', contactDisplayName || 'Interlocutor WhatsApp')
      if (clientId) outRecord.set('client_id', clientId)
      outRecord.set('direction', 'outbound')
      outRecord.set('content', finalReply)
      outRecord.set('classification', classification)
      outRecord.set('priority', priority)
      outRecord.set('status', 'pending')
      if (conversationId) outRecord.set('agent_conversation_id', conversationId)
      $app.save(outRecord)

      // Verificar provedor ativo para disparo externo
      const provider = (waConfig && waConfig.getString('provider')) || 'none'
      let sentSuccess = false

      if (provider === 'meta_cloud') {
        const phoneId = waConfig.getString('phone_number_id')
        const token = waConfig.getString('api_token')
        if (phoneId && token) {
          try {
            const metaRes = $http.send({
              url: `https://graph.facebook.com/v19.0/${phoneId}/messages`,
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                recipient_type: 'individual',
                to: cleanDigits,
                type: 'text',
                text: { preview_url: false, body: finalReply },
              }),
              timeout: 15,
            })
            if (metaRes.statusCode >= 200 && metaRes.statusCode < 300) {
              sentSuccess = true
            }
          } catch (mErr) {
            console.log('Erro ao enviar via Meta Cloud API:', mErr)
          }
        }
      } else if (provider === 'gateway') {
        const apiUrl = waConfig.getString('api_url')
        const instanceName = waConfig.getString('instance_name')
        const token = waConfig.getString('api_token')
        if (apiUrl && token) {
          try {
            const sendUrl = apiUrl.replace(/\/+$/, '') + '/message/sendText/' + instanceName
            const gRes = $http.send({
              url: sendUrl,
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: token },
              body: JSON.stringify({ number: cleanDigits, textMessage: { text: finalReply } }),
              timeout: 15,
            })
            if (gRes.statusCode >= 200 && gRes.statusCode < 300) {
              sentSuccess = true
            }
          } catch (gErr) {
            console.log('Erro ao enviar via Gateway próprio:', gErr)
          }
        }
      }

      // Se provider for "none" (padrão de estrutura pronta), status fica como triada / pending sem falha
      if (provider === 'none') {
        outRecord.set('status', 'triada')
        msgRecord.set('status', 'respondida')
      } else {
        outRecord.set('status', sentSuccess ? 'sent' : 'failed')
        msgRecord.set('status', sentSuccess ? 'respondida' : 'erro')
      }
      $app.save(outRecord)
      $app.save(msgRecord)

      results.push({
        id: msgRecord.id,
        phone: cleanDigits,
        status: msgRecord.getString('status'),
        escalated: false,
        priority: priority,
        classification: classification,
        auto_reply: finalReply,
        outbound_id: outRecord.id,
      })
    }
  }

  return e.json(200, {
    success: true,
    processed_count: results.length,
    results: results,
  })
})
