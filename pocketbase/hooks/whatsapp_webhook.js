// Webhook WhatsApp para recepção, triagem inteligente e escalonamento (Ô Vila!)
// Suporta validação de desafio Meta Cloud API (hub.mode, hub.verify_token, hub.challenge)
// Suporta payloads oficiais Meta WhatsApp Cloud API e gateways como Evolution API (v1 e v2)
// Modo de operação: "Triagem + Escalonamento" com Salvaguarda LGPD e Toggle de Atendimento Automático

// 1. GET para verificação do Webhook (Meta Cloud API Challenge ou healthcheck)
routerAdd('GET', '/backend/v1/whatsapp/webhook', (e) => {
  const reqInfo = e.requestInfo()
  const query = reqInfo.query || {}
  const headers = reqInfo.headers || {}

  console.log(
    '[whatsapp_webhook] GET /backend/v1/whatsapp/webhook recebido! Headers:',
    JSON.stringify(headers).slice(0, 300),
    'Query:',
    JSON.stringify(query),
  )

  const mode = query['hub.mode'] || query['mode'] || ''
  const token =
    query['hub.verify_token'] || query['verify_token'] || query['token'] || query['apikey'] || ''
  const challenge = query['hub.challenge'] || query['challenge'] || ''

  // Buscar segredo configurado (env var ou whatsapp_config)
  let expectedToken = $os.getenv('WHATSAPP_WEBHOOK_SECRET') || ''
  if (!expectedToken) {
    try {
      const configs = $app.findRecordsByFilter('whatsapp_config', '', '-created', 1, 0)
      if (configs && configs.length > 0) {
        expectedToken =
          configs[0].getString('webhook_secret') || configs[0].getString('api_token') || ''
      }
    } catch (_) {}
  }

  // Se houver um token esperado, validar. Se nenhum token configurado, permitir validação de setup ou checar igualdade.
  if (expectedToken && token && token !== expectedToken) {
    console.warn(
      '[whatsapp_webhook] GET token mismatch! Esperado:',
      expectedToken ? '***' : '(vazio)',
      'Recebido:',
      token ? '***' : '(vazio)',
    )
    return e.json(403, { error: 'Verification token mismatch' })
  }

  if (mode === 'subscribe' || challenge) {
    return e.string(200, challenge || 'ok')
  }

  return e.json(200, {
    status: 'ok',
    message: 'WhatsApp Webhook endpoint ativo na Vilamaior Contabilidade.',
  })
})

// 2. POST para recepção de mensagens do WhatsApp
routerAdd('POST', '/backend/v1/whatsapp/webhook', (e) => {
  // DECLARAÇÃO DE TODAS AS VARIÁVEIS NO TOPO PARA ELIMINAR TDZ (Temporal Dead Zone)
  let contactPhone = ''
  let senderName = ''
  let rawBody = ''
  let messageContent = ''
  let fromMe = false
  let incomingMessageId = ''
  let isMedia = false
  let mediaType = ''

  const reqInfo = e.requestInfo()
  const query = reqInfo.query || {}
  const headers = reqInfo.headers || {}

  // Log do payload bruto recebido no início do handler para depuração em tempo real
  try {
    rawBody = JSON.stringify(reqInfo.body || {})
    console.log('[whatsapp_webhook] POST /backend/v1/whatsapp/webhook recebido!')
    console.log('[whatsapp_webhook] Headers:', JSON.stringify(headers))
    console.log('[whatsapp_webhook] Payload bruto recebido:', rawBody.slice(0, 2000))
  } catch (logErr) {
    console.log('[whatsapp_webhook] Não foi possível converter payload para string:', logErr)
  }

  // Verificação de segurança: aceita apikey / x-api-key nos headers OU ?token= / ?apikey= na query
  const incomingToken =
    headers['apikey'] ||
    headers['x-api-key'] ||
    headers['x-hub-signature-256'] ||
    headers['x-webhook-secret'] ||
    query['token'] ||
    query['apikey'] ||
    query['verify_token'] ||
    ''

  let expectedToken = $os.getenv('WHATSAPP_WEBHOOK_SECRET') || ''
  let waConfig = null
  try {
    const configs = $app.findRecordsByFilter('whatsapp_config', '', '-created', 1, 0)
    if (configs && configs.length > 0) {
      waConfig = configs[0]
      if (!expectedToken) {
        expectedToken =
          waConfig.getString('webhook_secret') || waConfig.getString('api_token') || ''
      }
    }
  } catch (cfgErr) {
    console.warn('[whatsapp_webhook] Erro ao buscar whatsapp_config:', cfgErr)
  }

  // Se token configurado e requisição passar token que não bate
  if (
    expectedToken &&
    incomingToken &&
    incomingToken !== expectedToken &&
    !incomingToken.startsWith('sha256=')
  ) {
    console.warn(
      '[whatsapp_webhook] Token de segurança não confere. Recebido:',
      incomingToken.slice(0, 8) + '...',
    )
    return e.json(401, { error: 'Unauthorized webhook request' })
  }

  let body = {}
  try {
    body = reqInfo.body || {}
  } catch (_) {
    return e.json(400, { error: 'Invalid JSON body' })
  }

  // Extração unificada de mensagens (Evolution API v1/v2, Meta Cloud API, Z-API, gateways simplificados)
  const extractedMessages = []

  // FORMATO 1: Evolution API (events: "messages.upsert", "messages.update", data: { key: { remoteJid, fromMe, id }, message: ... })
  // Suporta tanto body.data sendo um objeto como sendo um array de mensagens
  const evolutionItems = []
  if (body.data && typeof body.data === 'object') {
    if (Array.isArray(body.data)) {
      for (let di = 0; di < body.data.length; di++) evolutionItems.push(body.data[di])
    } else {
      evolutionItems.push(body.data)
    }
  }

  // Helper de respostas conhecidas do bot
  const KNOWN_BOT_PHRASES = [
    'de nada',
    'por nada',
    'por nada! fico à disposição',
    'por nada! fico a disposicao',
    'disponha! qualquer dúvida',
    'disponha! qualquer duvida',
    'fico à disposição. um abraço',
    'fico a disposicao. um abraco',
    'qualquer coisa, é só chamar',
    'qualquer coisa, e so chamar',
    'precisa de mais alguma coisa',
    'olá! agradecemos o contato com a vilamaior contabilidade',
    'ola! agradecemos o contato com a vilamaior contabilidade',
    'sua mensagem foi recebida e nossa equipe já está verificando',
    'sua solicitacao foi recebida e nossa equipe ja esta verificando',
    'sua reunião para',
    'sua reuniao para',
    'está anotada. nossa equipe vai confirmar e te enviar o convite em instantes',
    'esta anotada. nossa equipe vai confirmar e te enviar o convite em instantes',
  ]

  const isKnownBotText = (txt) => {
    if (!txt) return false
    const norm = txt
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (!norm) return false
    for (let bi = 0; bi < KNOWN_BOT_PHRASES.length; bi++) {
      const bpNorm = KNOWN_BOT_PHRASES[bi]
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\w\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      if (norm === bpNorm || norm.startsWith(bpNorm)) return true
    }
    return false
  }

  const officeSenderNumber = waConfig
    ? (waConfig.getString('sender_number') || '').replace(/\D/g, '')
    : ''

  for (let ei = 0; ei < evolutionItems.length; ei++) {
    const d = evolutionItems[ei]
    if (!d || typeof d !== 'object') continue
    const key = d.key || {}
    let isFromMe = key.fromMe !== undefined ? Boolean(key.fromMe) : Boolean(d.fromMe)
    if (d.from_me === true || key.from_me === true) isFromMe = true
    const remoteJid = key.remoteJid || d.remoteJid || ''
    if (remoteJid.includes('@g.us') || remoteJid.includes('@broadcast')) {
      // Ignorar grupos e transmissões
      continue
    }
    const cleanPhone = remoteJid.replace(/@.*$/, '').replace(/\D/g, '')
    const pushSenderName = d.pushName || (d.contact && (d.contact.name || d.contact.pushName)) || ''
    const itemMsgId = String(
      key.id || d.id || key.messageId || d.messageId || key.message_id || d.message_id || '',
    )
    let itemContent = ''
    let itemIsMedia = false
    let itemMediaType = ''

    // Checagem de número oficial
    if (!isFromMe && officeSenderNumber && officeSenderNumber.length >= 8) {
      const partDigits = (key.participant || d.participant || '').toString().replace(/\D/g, '')
      if (
        partDigits &&
        (partDigits === officeSenderNumber || partDigits.endsWith(officeSenderNumber.slice(-8)))
      ) {
        isFromMe = true
      }
    }

    // Extrair texto da mensagem nos diversos nós possíveis da Evolution / Baileys
    const msgObj = d.message || {}
    if (typeof msgObj === 'string') {
      itemContent = msgObj
    } else if (msgObj.conversation) {
      itemContent = msgObj.conversation
    } else if (msgObj.extendedTextMessage && msgObj.extendedTextMessage.text) {
      itemContent = msgObj.extendedTextMessage.text
    } else if (msgObj.buttonsResponseMessage && msgObj.buttonsResponseMessage.selectedDisplayText) {
      itemContent = msgObj.buttonsResponseMessage.selectedDisplayText
    } else if (
      msgObj.templateButtonReplyMessage &&
      msgObj.templateButtonReplyMessage.selectedDisplayText
    ) {
      itemContent = msgObj.templateButtonReplyMessage.selectedDisplayText
    } else if (msgObj.listResponseMessage && msgObj.listResponseMessage.title) {
      itemContent = msgObj.listResponseMessage.title
    } else if (msgObj.imageMessage) {
      itemIsMedia = true
      itemMediaType = 'image'
      itemContent = msgObj.imageMessage.caption || ''
    } else if (msgObj.documentMessage) {
      itemIsMedia = true
      itemMediaType = 'document'
      itemContent = msgObj.documentMessage.caption || msgObj.documentMessage.fileName || ''
    } else if (msgObj.audioMessage) {
      itemIsMedia = true
      itemMediaType = 'audio'
      itemContent = ''
    } else if (d.messageType === 'conversation' && typeof d.message === 'string') {
      itemContent = d.message
    }

    // 3. REFORÇO DE fromMe: texto de bot vira outbound
    if (!isFromMe && isKnownBotText(itemContent)) {
      isFromMe = true
      console.log(
        `[whatsapp_webhook] Mensagem da Evolution API classificada forçadamente como OUTBOUND para ${cleanPhone}: "${itemContent.slice(0, 40)}"`,
      )
    }

    if (cleanPhone && (itemContent || itemIsMedia)) {
      extractedMessages.push({
        phone: cleanPhone,
        remoteJid: remoteJid,
        contactName: pushSenderName,
        content:
          itemContent ||
          (itemMediaType === 'image'
            ? '[Imagem]'
            : itemMediaType === 'document'
              ? '[Documento]'
              : itemMediaType === 'audio'
                ? '[Áudio]'
                : '[Mídia]'),
        messageId: itemMsgId,
        fromMe: isFromMe,
        isMedia: itemIsMedia,
        mediaType: itemMediaType,
        raw: d,
      })
    }
  }

  // Fallback se o corpo for direto a mensagem sem embrulho "data" (alguns webhooks simplificados)
  if (extractedMessages.length === 0 && body.key && body.key.remoteJid) {
    const key = body.key || {}
    const remoteJid = key.remoteJid || ''
    contactPhone = remoteJid.replace(/@.*$/, '')
    senderName = body.pushName || ''
    incomingMessageId = key.id || body.id || ''
    // Extrair texto da mensagem nos diversos nós possíveis da Evolution / Baileys
    const msgObj = d.message || {}
    if (typeof msgObj === 'string') {
      messageContent = msgObj
    } else if (msgObj.conversation) {
      messageContent = msgObj.conversation
    } else if (msgObj.extendedTextMessage && msgObj.extendedTextMessage.text) {
      messageContent = msgObj.extendedTextMessage.text
    } else if (msgObj.buttonsResponseMessage && msgObj.buttonsResponseMessage.selectedDisplayText) {
      messageContent = msgObj.buttonsResponseMessage.selectedDisplayText
    } else if (
      msgObj.templateButtonReplyMessage &&
      msgObj.templateButtonReplyMessage.selectedDisplayText
    ) {
      messageContent = msgObj.templateButtonReplyMessage.selectedDisplayText
    } else if (msgObj.listResponseMessage && msgObj.listResponseMessage.title) {
      messageContent = msgObj.listResponseMessage.title
    } else if (msgObj.imageMessage) {
      isMedia = true
      mediaType = 'image'
      messageContent = msgObj.imageMessage.caption || ''
    } else if (msgObj.documentMessage) {
      isMedia = true
      mediaType = 'document'
      messageContent = msgObj.documentMessage.caption || msgObj.documentMessage.fileName || ''
    } else if (msgObj.audioMessage) {
      isMedia = true
      mediaType = 'audio'
      messageContent = ''
    } else if (d.messageType === 'conversation' && typeof d.message === 'string') {
      messageContent = d.message
    }

    if (contactPhone && (messageContent || isMedia)) {
      extractedMessages.push({
        phone: contactPhone,
        contactName: senderName,
        content:
          messageContent ||
          (mediaType === 'image'
            ? '[Imagem]'
            : mediaType === 'document'
              ? '[Documento]'
              : mediaType === 'audio'
                ? '[Áudio]'
                : '[Mídia]'),
        messageId: incomingMessageId,
        fromMe: fromMe,
        isMedia: isMedia,
        mediaType: mediaType,
        raw: d,
      })
    }
  }

  // FORMATO 2: Meta Cloud API oficial (entry[0].changes[0].value.messages)
  if (extractedMessages.length === 0 && Array.isArray(body.entry)) {
    for (let i = 0; i < body.entry.length; i++) {
      const entry = body.entry[i]
      const changes = entry.changes || []
      for (let j = 0; j < changes.length; j++) {
        const change = changes[j]
        const val = change.value || {}
        const contacts = val.contacts || []
        const cName = contacts.length > 0 && contacts[0].profile ? contacts[0].profile.name : ''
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
              contactName: cName || '',
              content: text,
              messageId: m.id || '',
              fromMe: false,
              raw: m,
            })
          }
        }
      }
    }
  }

  // FORMATO 3: Gateway genérico simples ({ phone, message, name } ou { from, text })
  if (extractedMessages.length === 0 && (body.phone || body.from || body.number || body.sender)) {
    const phone = body.phone || body.from || body.number || body.sender || ''
    const content = body.message || body.content || body.text || (body.data && body.data.text) || ''
    const cName =
      body.contact_name || body.name || body.pushName || (body.contact && body.contact.name) || ''
    fromMe = Boolean(body.fromMe)

    if (phone && content) {
      extractedMessages.push({
        phone: phone.toString(),
        contactName: cName ? cName.toString() : '',
        content: content.toString(),
        messageId: body.id || (body.key && body.key.id) || '',
        fromMe: fromMe,
        raw: body,
      })
    }
  }

  // Se for notificação de status de envio ou evento sem corpo de mensagem (ex: status: "READ" ou "DELIVERY")
  if (extractedMessages.length === 0) {
    return e.json(200, {
      status: 'acknowledged',
      message:
        'Nenhuma mensagem de texto inbound encontrada no payload (possível confirmação de entrega ou status).',
    })
  }

  // Buscar admin padrão para atribuir contexto de conversa e notificações no sino
  let defaultAdminId = ''
  let defaultAdminEmail = ''
  try {
    const admins = $app.findRecordsByFilter('users', "role = 'admin'", 'created', 1, 0)
    if (admins && admins.length > 0) {
      defaultAdminId = admins[0].id
      defaultAdminEmail = admins[0].getString('email') || ''
    } else {
      // Fallback para qualquer usuário interno com perfil gestor
      const fallbackStaff = $app.findRecordsByFilter(
        'users',
        "role = 'contador' || role = 'assistente' || role = 'staff'",
        'created',
        1,
        0,
      )
      if (fallbackStaff && fallbackStaff.length > 0) {
        defaultAdminId = fallbackStaff[0].id
        defaultAdminEmail = fallbackStaff[0].getString('email') || ''
      }
    }
  } catch (admErr) {
    console.warn('[whatsapp_webhook] Erro ao buscar admin:', admErr)
  }

  // Verificar toggle de atendimento automático do assistente e flag de contatos recorrentes
  let autoReplyEnabled = false
  // auto_reply_recurrent_contacts: true = atende recorrentes; false = só atende primeiro contato de cada pessoa
  let autoReplyRecurrentContacts = true
  if (waConfig) {
    try {
      autoReplyEnabled = Boolean(waConfig.getBool('auto_reply_enabled'))
    } catch (_) {
      try {
        autoReplyEnabled = Boolean(waConfig.get('auto_reply_enabled'))
      } catch (_) {}
    }
    try {
      const fieldVal = waConfig.get('auto_reply_recurrent_contacts')
      if (fieldVal !== null && fieldVal !== undefined && fieldVal !== '') {
        autoReplyRecurrentContacts = Boolean(waConfig.getBool('auto_reply_recurrent_contacts'))
      }
    } catch (_) {
      try {
        const rawVal = waConfig.get('auto_reply_recurrent_contacts')
        if (rawVal !== null && rawVal !== undefined && rawVal !== '') {
          autoReplyRecurrentContacts = Boolean(rawVal)
        }
      } catch (_) {}
    }
  }

  console.log(
    '[whatsapp_webhook] Mensagens extraídas:',
    extractedMessages.length,
    '| auto_reply_enabled:',
    autoReplyEnabled,
    '| auto_reply_recurrent_contacts:',
    autoReplyRecurrentContacts,
    '| adminId:',
    defaultAdminId,
  )

  const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
  const notifsCol = $app.findCollectionByNameOrId('notifications')
  const results = []

  const LGPD_REFUSAL_MESSAGE =
    'Por motivos de segurança e conformidade com a LGPD, preciso que você confirme sua identidade no nosso canal seguro antes de prosseguir.'

  for (let idx = 0; idx < extractedMessages.length; idx++) {
    const item = extractedMessages[idx]

    // Se a mensagem for outbound enviada pelo próprio número (fromMe === true), registrar como outbound e encerrar
    if (item.fromMe) {
      const cleanMyDigits = (item.phone || '').toString().replace(/\D/g, '')
      // Resolver o contato da conversa para não gravar 'Você' no contact_name
      let resolvedSelfContactName = ''
      try {
        if (cleanMyDigits) {
          const matchedClients = $app.findRecordsByFilter(
            'users',
            `phone ~ '${cleanMyDigits.slice(-8)}'`,
            '-created',
            1,
            0,
          )
          if (matchedClients && matchedClients.length > 0) {
            resolvedSelfContactName = matchedClients[0].getString('name') || ''
          }
        }
      } catch (_) {}
      if (
        !resolvedSelfContactName &&
        item.contactName &&
        item.contactName.toLowerCase() !== 'você' &&
        item.contactName.toLowerCase() !== 'voce'
      ) {
        resolvedSelfContactName = item.contactName
      }
      try {
        let content = String(item.content || '').slice(0, 5000)
        const outSelf = new Record(msgCol)
        outSelf.set('phone', cleanMyDigits)
        outSelf.set('contact_name', resolvedSelfContactName || cleanMyDigits || 'Contato WhatsApp')
        outSelf.set('direction', 'outbound')
        outSelf.set('content', content)
        outSelf.set('status', 'sent')
        outSelf.set('read', true)
        outSelf.set('priority', 'baixa')
        outSelf.set('meta', {
          origin: 'device_outbound',
          message_id: item.messageId,
          received_at: new Date().toISOString(),
        })
        $app.save(outSelf)
      } catch (selfErr) {
        console.warn(
          `[whatsapp_webhook] Erro ao gravar outbound próprio (msgId=${item.messageId || 'sem_id'}, telefone=${cleanMyDigits}, motivo=${(selfErr && selfErr.message) || String(selfErr)}):`,
          selfErr,
        )
      }
      continue
    }

    const rawPhone = item.phone.toString()
    const cleanDigits = rawPhone.replace(/\D/g, '')
    let content = (item.content || '').trim()
    const lowerContent = content.toLowerCase()

    // 1. GUARD DE ECO NO WEBHOOK:
    // Antes de gravar/processar mensagem inbound, verificar se já existe mensagem no banco
    // com o MESMO conteúdo ou mesma direção nos últimos ~10 minutos, ou messageId existente.
    let isWebhookEcho = false
    try {
      const normIncomingContent = content
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\w\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()

      const recentSamePhoneMsgs = $app.findRecordsByFilter(
        'whatsapp_messages',
        `phone = '${cleanDigits}' || phone ~ '${cleanDigits.slice(-8)}'`,
        '-created',
        15,
        0,
      )

      const tenMinutesAgoMs = Date.now() - 10 * 60 * 1000
      for (let ri = 0; ri < recentSamePhoneMsgs.length; ri++) {
        const rMsg = recentSamePhoneMsgs[ri]
        const rTimeMs = new Date(
          rMsg.getString('message_time') || rMsg.getString('created') || 0,
        ).getTime()
        if (rTimeMs < tenMinutesAgoMs) continue

        const rDir = rMsg.getString('direction')
        const rTxt = (rMsg.getString('content') || '').trim()
        const rNorm = rTxt
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^\w\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()

        // Eco Caso A: conteúdo idêntico a um outbound recente do bot
        if (rDir === 'outbound' && normIncomingContent && rNorm === normIncomingContent) {
          isWebhookEcho = true
          console.log(
            `[whatsapp_webhook] GUARD DE ECO ATIVADO: mensagem para ${cleanDigits} é eco idêntico de outbound recente ("${content.slice(0, 40)}"). Ignorando.`,
          )
          break
        }

        // Eco Caso B: mesmo conteúdo já registrado nos últimos 10min
        if (rDir === 'inbound' && normIncomingContent && rNorm === normIncomingContent) {
          isWebhookEcho = true
          console.log(
            `[whatsapp_webhook] GUARD DE ECO ATIVADO: conteúdo já registrado na base nos últimos 10min para ${cleanDigits}. Ignorando.`,
          )
          break
        }

        // Eco Caso C: messageId existente
        if (item.messageId) {
          const rMeta = rMsg.get('meta') || {}
          if (rMeta.message_id && String(rMeta.message_id) === String(item.messageId)) {
            isWebhookEcho = true
            console.log(
              `[whatsapp_webhook] GUARD DE ECO ATIVADO: messageId ${item.messageId} já existente para ${cleanDigits}. Ignorando.`,
            )
            break
          }
        }
      }
    } catch (echoErr) {
      console.warn('[whatsapp_webhook] Erro ao checar eco no webhook:', echoErr)
    }

    if (isWebhookEcho) {
      results.push({
        phone: cleanDigits,
        status: 'echo_ignored',
        echo_blocked: true,
      })
      continue
    }

    // Função canônica para normalizar telefone brasileiro (DDD + número com 9 dígitos padronizados)
    function normalizeBrPhoneWebhook(raw) {
      if (!raw) return ''
      let digits = String(raw).replace(/\D/g, '')
      if (!digits) return ''
      if (digits.startsWith('55') && digits.length >= 12) {
        digits = digits.slice(2)
      }
      if (digits.length === 11) {
        return digits
      }
      if (digits.length === 10) {
        const ddd = digits.slice(0, 2)
        const rest = digits.slice(2)
        return `${ddd}9${rest}`
      }
      return digits
    }

    // 1. Identificar cliente na coleção users com correspondência estrita (evita falso-positivo)
    let clientId = ''
    let matchedUser = null
    let classification = 'desconhecido'
    let contactDisplayName = item.contactName || ''

    const normIncomingPhone = normalizeBrPhoneWebhook(cleanDigits)

    try {
      const users = $app.findRecordsByFilter('users', '', '-created', 500, 0)
      for (let uIdx = 0; uIdx < users.length; uIdx++) {
        const u = users[uIdx]
        const uPhone = (u.getString('phone') || '').replace(/\D/g, '')
        if (!uPhone || !cleanDigits) continue

        const normUserPhone = normalizeBrPhoneWebhook(uPhone)

        // 1. Match canônico exato (DDD + 9 dígitos, ex: 6798707059 normalizado com 9)
        const canonMatch =
          normIncomingPhone &&
          normUserPhone &&
          normIncomingPhone.length >= 10 &&
          normIncomingPhone === normUserPhone

        // 2. Match de dígitos brutos exatos
        const directMatch = uPhone === cleanDigits

        // 3. Match com DDD obrigatório (mínimo 10 dígitos) - NUNCA comparar apenas os 8 últimos dígitos
        const dddMatch =
          normIncomingPhone.length >= 10 &&
          normUserPhone.length >= 10 &&
          normIncomingPhone.slice(-10) === normUserPhone.slice(-10)

        if (canonMatch || directMatch || dddMatch) {
          clientId = u.id
          matchedUser = u
          contactDisplayName = u.getString('name') || contactDisplayName
          break
        }
      }
    } catch (userErr) {
      console.warn('[whatsapp_webhook] Erro ao buscar usuário por telefone:', userErr)
    }

    // 2. Classificação: buscar número na coleção users -> se achar, client_id preenchido e classification='cliente_atual'
    let isClientAuthenticated = false
    if (matchedUser) {
      clientId = matchedUser.id
      classification = 'cliente_atual'
      isClientAuthenticated = true
    } else {
      // senão classification='desconhecido' (ou 'lead_qualificado' se a mensagem contém termos de contratação)
      if (
        lowerContent.includes('orçamento') ||
        lowerContent.includes('orcamento') ||
        lowerContent.includes('abertura de empresa') ||
        lowerContent.includes('abrir empresa') ||
        lowerContent.includes('honorários') ||
        lowerContent.includes('honorarios') ||
        lowerContent.includes('proposta') ||
        lowerContent.includes('contratar') ||
        lowerContent.includes('tabela de preço') ||
        lowerContent.includes('produtor rural') ||
        lowerContent.includes('transportadora')
      ) {
        classification = 'lead_qualificado'
      } else {
        classification = 'desconhecido'
      }
    }

    // 2.1 Identificação de Intenção de Agendamento / Reunião (Fluxo Rápido de Reunião)
    const isMeetingIntent =
      /(agendar\s+reuni[ãa]o|marcar\s+reuni[ãa]o|quero\s+uma\s+reuni[ãa]o|preciso\s+falar\s+com\s+algu[ée]m|falar\s+com\s+um\s+consultor|falar\s+com\s+consultor|marcar\s+um\s+hor[áa]rio|marcar\s+hor[áa]rio|agendar\s+hor[áa]rio|agendar\s+conversa|marcar\s+conversa)/i.test(
        content,
      )

    // 2.2 Memória de Validação: Detectar se a mensagem atual ou recente forneceu dados de identificação (Nome, CPF/CNPJ ou Telefone)
    // Validação de dados fornecidos pelo usuário no texto da mensagem
    const rawDigitsInMsg = content.replace(/\D/g, '')
    const hasCpfCnpjInMsg =
      /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(content) ||
      /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/.test(content) ||
      (rawDigitsInMsg.length === 11 && !rawDigitsInMsg.startsWith('55')) ||
      rawDigitsInMsg.length === 14
    const hasNameIntroduction =
      /(meu\s+nome\s+[ée]|me\s+chamo|sou\s+o|sou\s+a|aqui\s+[ée]\s+o|aqui\s+[ée]\s+a)/i.test(
        content,
      )
    const hasProvidedIdentityData = Boolean(
      hasCpfCnpjInMsg ||
      (hasNameIntroduction && content.length < 80) ||
      (rawDigitsInMsg.length >= 10 &&
        rawDigitsInMsg.length <= 13 &&
        rawDigitsInMsg !== cleanDigits),
    )

    // Verificar no histórico da conversa se o cliente já forneceu identificação prévia ou se já foi marcado como 'identificado'
    let hasPreviousIdentification = false
    try {
      const recentPhoneMsgs = $app.findRecordsByFilter(
        'whatsapp_messages',
        `phone = '${cleanDigits}' || phone ~ '${cleanDigits.slice(-8)}'`,
        '-created',
        10,
        0,
      )
      if (recentPhoneMsgs && recentPhoneMsgs.length > 0) {
        for (let rpi = 0; rpi < recentPhoneMsgs.length; rpi++) {
          const rm = recentPhoneMsgs[rpi]
          if (rm.getString('status') === 'identificado') {
            hasPreviousIdentification = true
            break
          }
          const rmMeta = rm.get('meta') || {}
          if (rmMeta.client_identified === true || rmMeta.validation_status === 'IDENTIFICADO') {
            hasPreviousIdentification = true
            break
          }
        }
      }
    } catch (_) {}

    const isIdentifiedNow =
      isClientAuthenticated || hasPreviousIdentification || hasProvidedIdentityData

    // 3. Salvaguarda LGPD: Detecção de dados fiscais sensíveis SEM identificação prévia
    // REQUISITO RIGOROSO: A verificação rígida de dados/LGPD SÓ deve ser solicitada se o cliente pedir informações fiscais/financeiras confidenciais.
    // Para dúvidas gerais ou agendamentos, APROVAR O ATENDIMENTO DIRETAMENTE.
    const asksFiscalSensitiveData =
      !isMeetingIntent &&
      (lowerContent.includes('faturamento') ||
        lowerContent.includes('extrato') ||
        lowerContent.includes('imposto de renda') ||
        lowerContent.includes('declaracao') ||
        lowerContent.includes('declaração') ||
        lowerContent.includes('folha de pagamento') ||
        lowerContent.includes('saldo') ||
        lowerContent.includes('lucro') ||
        lowerContent.includes('pro-labore') ||
        lowerContent.includes('pró-labore'))

    // Se já identificado ou se for agendamento/dúvida geral, NUNCA bloquear por LGPD
    const isLgpdBlocked = !isIdentifiedNow && asksFiscalSensitiveData

    // 4. Detecção de Prioridade e Urgência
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
      'intimação',
      'notificacao',
      'notificação',
      'auto de infracao',
      'auto de infração',
      'darf',
      'parcelamento',
      'rntrc vencido',
      'suspensao',
      'cnd',
    ]

    let isUrgent = false
    for (let k = 0; k < highKeywords.length; k++) {
      if (lowerContent.includes(highKeywords[k])) {
        isUrgent = true
        break
      }
    }
    const priority = isUrgent ? 'alta' : classification === 'cliente_atual' ? 'media' : 'baixa'

    // 5. Gravar registro inbound na coleção whatsapp_messages com try/catch isolado e content truncado <= 5000
    content = String(
      content || (item.mediaType === 'image' ? '[Imagem]' : '[Mensagem sem texto]'),
    ).slice(0, 5000)

    const msgRecord = new Record(msgCol)
    msgRecord.set('phone', cleanDigits || rawPhone)
    msgRecord.set('contact_name', contactDisplayName || 'Interlocutor WhatsApp')
    if (clientId) msgRecord.set('client_id', clientId)
    msgRecord.set('direction', 'inbound')
    msgRecord.set('content', content)
    msgRecord.set('classification', classification)
    msgRecord.set('priority', priority)
    msgRecord.set('status', 'recebida')
    msgRecord.set('read', false)

    // Timestamp original do WhatsApp se disponível no item recebido
    if (item.timestamp) {
      const numTs = Number(item.timestamp)
      if (!isNaN(numTs) && numTs > 0) {
        const ms = numTs < 1e11 ? numTs * 1000 : numTs
        const d = new Date(ms)
        if (!isNaN(d.getTime())) {
          msgRecord.set('message_time', d.toISOString())
        }
      }
    }
    if (item.mediaType) {
      msgRecord.set('media_type', item.mediaType)
    }
    const inboundMeta = {
      raw_phone: rawPhone,
      message_id: item.messageId,
      gateway_payload: item.raw || null,
      is_client_authenticated: isClientAuthenticated,
      lgpd_blocked: isLgpdBlocked,
      received_at: new Date().toISOString(),
    }

    // Se a mensagem for de mídia (imagem, áudio, doc), tentar baixar os bytes imediatamente via Evolution API
    let downloadedMediaBase64 = ''
    let downloadedMimeType = ''
    if (item.isMedia || item.mediaType) {
      const evoProvider = (waConfig && waConfig.getString('provider')) || 'none'
      const evoApiUrl = waConfig && waConfig.getString('api_url')
      const evoToken = waConfig && waConfig.getString('api_token')
      const evoInstance = waConfig && waConfig.getString('instance_name')
      if (evoProvider === 'gateway' && evoApiUrl && evoToken && evoInstance && item.messageId) {
        try {
          const bUrl = evoApiUrl.replace(/\/+$/, '')
          const b64Ep = `${bUrl}/chat/getBase64FromMediaMessage/${encodeURIComponent(evoInstance)}`
          const mediaReqVariations = [
            { message: item.raw || { key: { id: item.messageId } }, convertToMp4: false },
            {
              message: { key: { id: item.messageId, remoteJid: item.remoteJid, fromMe: false } },
              convertToMp4: false,
            },
            { message: { key: { id: item.messageId } }, convertToMp4: false },
            { key: { id: item.messageId, remoteJid: item.remoteJid, fromMe: false } },
            { messageId: item.messageId },
          ]
          for (let mvi = 0; mvi < mediaReqVariations.length; mvi++) {
            try {
              const mRes = $http.send({
                url: b64Ep,
                method: 'POST',
                headers: { 'Content-Type': 'application/json', apikey: evoToken },
                body: JSON.stringify(mediaReqVariations[mvi]),
                timeout: 25,
              })
              if (mRes.statusCode >= 200 && mRes.statusCode < 300) {
                let mJson = mRes.json
                if (!mJson) {
                  try {
                    mJson = JSON.parse((mRes.raw || '').toString() || '{}')
                  } catch (_) {
                    mJson = {}
                  }
                }
                const foundB64 = mJson.base64 || mJson.data || mJson.media || ''
                if (foundB64 && typeof foundB64 === 'string' && foundB64.length > 20) {
                  downloadedMediaBase64 = foundB64
                  downloadedMimeType = mJson.mimetype || mJson.mimeType || ''
                  const foundFileName = mJson.fileName || mJson.filename || ''
                  if (foundFileName) msgRecord.set('media_name', foundFileName)
                  break
                }
              }
            } catch (errVar) {
              console.warn('[whatsapp_webhook] Tentativa media var', mvi, 'falhou:', errVar)
            }
          }

          if (downloadedMediaBase64) {
            let cleanB64 = downloadedMediaBase64
            if (cleanB64.startsWith('data:')) {
              const cIdx = cleanB64.indexOf(',')
              if (cIdx !== -1) {
                if (!downloadedMimeType) {
                  const mMatch = cleanB64.slice(0, cIdx).match(/^data:([^;]+)/)
                  if (mMatch) downloadedMimeType = mMatch[1]
                }
                cleanB64 = cleanB64.slice(cIdx + 1)
              }
            }
            if (!downloadedMimeType) {
              downloadedMimeType =
                item.mediaType === 'image' ? 'image/jpeg' : 'application/octet-stream'
            }
            const approxBytes = Math.floor((cleanB64.length * 3) / 4)
            msgRecord.set('media_mimetype', downloadedMimeType)
            msgRecord.set('media_size', approxBytes)
            const dUri = `data:${downloadedMimeType};base64,${cleanB64}`
            inboundMeta.media_data_uri = dUri
            inboundMeta.media_fetched_at = new Date().toISOString()
            inboundMeta.media_recovered = true
            console.log(
              '[whatsapp_webhook] Mídia baixada com sucesso no webhook! Tamanho approx:',
              approxBytes,
            )
          }
        } catch (mediaFetchErr) {
          console.warn('[whatsapp_webhook] Erro ao buscar mídia no webhook:', mediaFetchErr)
        }
      }
    }

    msgRecord.set('meta', inboundMeta)

    try {
      $app.save(msgRecord)
    } catch (saveInboundErr) {
      console.warn(
        `[whatsapp_webhook] Erro ao gravar inbound individual (msgId=${item.messageId || 'sem_id'}, telefone=${cleanDigits || rawPhone}, motivo=${(saveInboundErr && saveInboundErr.message) || String(saveInboundErr)}):`,
        saveInboundErr,
      )
      continue
    }
    console.log(
      '[whatsapp_webhook] Inbound gravada:',
      msgRecord.id,
      'Origem:',
      cleanDigits,
      'Urgente:',
      isUrgent,
    )

    // 6. Mensagem inbound de não cadastrado ou com urgência/escalonamento gera notificação no sino
    const isUnregistered =
      !isClientAuthenticated ||
      classification === 'desconhecido' ||
      classification === 'lead_qualificado'
    if (defaultAdminId && (isUnregistered || isUrgent)) {
      try {
        const notif = new Record(notifsCol)
        notif.set('user_id', defaultAdminId)
        const notifPrefix = isUrgent
          ? `[URGENTE WHATSAPP]`
          : `[WhatsApp - Novo Contato Não Cadastrado]`
        const notifTitle = `${notifPrefix} ${contactDisplayName || cleanDigits}`
        const notifBody = `Mensagem: "${content}". Telefone: ${cleanDigits}. Classificação: ${classification}.`
        notif.set('title', notifTitle)
        notif.set('body', notifBody)
        notif.set('message', notifBody)
        notif.set('type', isUrgent ? 'whatsapp_urgente' : 'whatsapp_lead')
        notif.set('entity_id', msgRecord.id)
        notif.set('read', false)
        $app.save(notif)
      } catch (nErr) {
        console.warn('[whatsapp_webhook] Erro ao criar notificação:', nErr)
      }
    }

    // 7. Resposta automática condicionada ao Toggle de Atendimento Automático (autoReplyEnabled)
    // Se o webhook_secret não estiver configurado na Evolution mas auto_reply_enabled estiver ligado no whatsapp_config, responde!
    if (!autoReplyEnabled) {
      console.log(
        '[whatsapp_webhook] auto_reply_enabled está DESLIGADO nas configurações. Atendimento automático por IA desativado; aguardar operador humano.',
      )
      results.push({
        id: msgRecord.id,
        phone: cleanDigits,
        status: 'recebida',
        classification: classification,
        priority: priority,
        auto_reply: null,
        auto_reply_enabled: false,
      })
      continue
    }

    // 4. LIMITE DE TAXA: um mesmo contato não pode receber resposta automática da IA a intervalos
    // menores que 120 segundos desde a última mensagem outbound do bot para esse contato.
    let rateLimitBlockedWebhook = false
    try {
      const recentBotOutbounds = $app.findRecordsByFilter(
        'whatsapp_messages',
        `(phone = '${cleanDigits}' || phone ~ '${cleanDigits.slice(-8)}') && direction = 'outbound'`,
        '-created',
        5,
        0,
      )
      if (recentBotOutbounds && recentBotOutbounds.length > 0) {
        recentBotOutbounds.sort((a, b) => {
          const tA = new Date(a.getString('message_time') || a.getString('created') || 0).getTime()
          const tB = new Date(b.getString('message_time') || b.getString('created') || 0).getTime()
          return tB - tA
        })
        const lastBotOut = recentBotOutbounds[0]
        const lastBotOutTimeMs = new Date(
          lastBotOut.getString('message_time') || lastBotOut.getString('created') || 0,
        ).getTime()
        const elapsedSec = (Date.now() - lastBotOutTimeMs) / 1000
        if (elapsedSec < 120) {
          rateLimitBlockedWebhook = true
          console.log(
            `[whatsapp_webhook] disparo bloqueado: intervalo mínimo de 120s para ${cleanDigits} (passaram-se apenas ${Math.round(elapsedSec)}s).`,
          )
        }
      }
    } catch (rlErr) {
      console.warn('[whatsapp_webhook] Erro ao checar limite de taxa:', rlErr)
    }

    if (rateLimitBlockedWebhook) {
      results.push({
        id: msgRecord.id,
        phone: cleanDigits,
        status: 'rate_limited',
        blocked_reason: 'intervalo mínimo de 120s',
      })
      continue
    }

    // 2. TRAVA DE DIREÇÃO: o pipeline de resposta só pode rodar quando a última mensagem REAL da conversa
    // for do cliente. Se a última mensagem registrada for outbound (bot/IA/humano do escritório),
    // bloquear o disparo com log nomeado ("disparo bloqueado: última mensagem é do bot").
    let isLastMsgOutbound = false
    let isConversationClosedBlocked = false
    try {
      const recentChatRecords = $app.findRecordsByFilter(
        'whatsapp_messages',
        `phone = '${cleanDigits}' || phone ~ '${cleanDigits.slice(-8)}'`,
        '-created',
        10,
        0,
      )
      if (recentChatRecords && recentChatRecords.length > 0) {
        // Ordenar rigorosamente pela data mais recente (message_time ou created)
        recentChatRecords.sort((a, b) => {
          const tA = new Date(a.getString('message_time') || a.getString('created') || 0).getTime()
          const tB = new Date(b.getString('message_time') || b.getString('created') || 0).getTime()
          return tB - tA
        })
        const absoluteLastMsg = recentChatRecords[0]
        if (absoluteLastMsg && absoluteLastMsg.id !== msgRecord.id) {
          const lastDir = absoluteLastMsg.getString('direction')
          if (lastDir === 'outbound') {
            isLastMsgOutbound = true
          }
        }

        // Verificar se a conversa está no estado Aguardando Cliente / Concluído
        let closedMsgTimestamp = 0
        for (let rci = 0; rci < recentChatRecords.length; rci++) {
          const r = recentChatRecords[rci]
          if (r.id === msgRecord.id) continue
          const rStatus = r.getString('status')
          const rMeta = r.get('meta') || {}
          if (
            rStatus === 'concluido' ||
            rMeta.conversation_closed === true ||
            rMeta.chat_intent === 'ENCERRADO' ||
            rMeta.closing_reason === 'satisfacao_agradecimento'
          ) {
            closedMsgTimestamp = new Date(
              r.getString('message_time') || r.getString('created') || 0,
            ).getTime()
            break
          }
        }

        // Se encontrou encerramento prévio, verificar se a mensagem ATUAL (msgRecord) é uma nova mensagem real do cliente
        if (closedMsgTimestamp > 0) {
          const currentInboundTime = new Date(
            msgRecord.getString('message_time') || msgRecord.getString('created') || Date.now(),
          ).getTime()
          // Se a mensagem atual não é posterior ao encerramento (ou se não há mensagem inbound nova), bloqueia
          if (currentInboundTime <= closedMsgTimestamp) {
            isConversationClosedBlocked = true
          }
        }
      }
    } catch (lastMsgCheckErr) {
      console.warn('[whatsapp_webhook] Erro ao checar última mensagem do chat:', lastMsgCheckErr)
    }

    if (isConversationClosedBlocked) {
      console.log(
        `[whatsapp_webhook] BLOQUEIO DE DISPARO: conversa de ${cleanDigits} está marcada como encerrada ("Aguardando Cliente / Concluído") e não há nova interação posterior. Disparo bloqueado por conversa encerrada.`,
      )
      results.push({
        id: msgRecord.id,
        phone: cleanDigits,
        status: 'concluido',
        classification: classification,
        priority: priority,
        auto_reply: null,
        blocked_reason: 'conversa encerrada (Aguardando Cliente / Concluído)',
      })
      continue
    }

    if (isLastMsgOutbound) {
      console.log(
        `[whatsapp_webhook] disparo bloqueado: última mensagem é do bot (número ${cleanDigits}).`,
      )
      results.push({
        id: msgRecord.id,
        phone: cleanDigits,
        status: isIdentifiedNow ? 'identificado' : 'recebida',
        classification: classification,
        priority: priority,
        auto_reply: null,
        blocked_reason: 'última mensagem é do bot',
      })
      continue
    }

    // 7.0. Verificar se o remetente já enviou mensagens anteriores (contato recorrente)
    // REQUISITO DO USUÁRIO: O atendimento automático deve responder em conversas antigas e novas.
    // Apenas silencia contatos recorrentes se explicitamente configurado com false no whatsapp_config.
    let isRecurrentContact = false
    try {
      let prevFilter = `id != '${msgRecord.id}' && (phone = '${cleanDigits}' || phone ~ '${cleanDigits.slice(-8)}')`
      if (clientId) {
        prevFilter = `id != '${msgRecord.id}' && (client_id = '${clientId}' || phone = '${cleanDigits}' || phone ~ '${cleanDigits.slice(-8)}')`
      }
      const prevMsgs = $app.findRecordsByFilter('whatsapp_messages', prevFilter, '-created', 1, 0)
      if (prevMsgs && prevMsgs.length > 0) {
        isRecurrentContact = true
      }
    } catch (prevErr) {
      console.warn('[whatsapp_webhook] Erro ao checar mensagens anteriores do contato:', prevErr)
    }

    if (isRecurrentContact && autoReplyRecurrentContacts === false) {
      console.log(
        '[whatsapp_webhook] Contato recorrente detectado e auto_reply_recurrent_contacts está explicitamente DESLIGADO. Não disparar resposta automática por IA; aguardar equipe humana.',
      )
      results.push({
        id: msgRecord.id,
        phone: cleanDigits,
        status: 'recebida',
        classification: classification,
        priority: priority,
        auto_reply: null,
        auto_reply_enabled: true,
        recurrent_contact_skipped: true,
      })
      continue
    }

    // Se o toggle estiver LIGADO:
    // Caso 7.1: Se bloqueado por LGPD
    // BLOQUEIO DE RESPOSTAS DUPLICADAS: O agente NUNCA deve repetir a mesma mensagem de confirmação/LGPD de forma consecutiva!
    if (isLgpdBlocked) {
      let isConsecutiveLgpdDuplicate = false
      try {
        const lastOutbounds = $app.findRecordsByFilter(
          'whatsapp_messages',
          `(phone = '${cleanDigits}' || phone ~ '${cleanDigits.slice(-8)}') && direction = 'outbound'`,
          '-message_time',
          5,
          0,
        )
        if (lastOutbounds && lastOutbounds.length > 0) {
          const prevOutText = (lastOutbounds[0].getString('content') || '').trim()
          const prevOutMeta = lastOutbounds[0].get('meta') || {}
          if (
            prevOutMeta.agent === 'lgpd_refusal' ||
            prevOutMeta.lgpd_refusal === true ||
            prevOutText
              .toLowerCase()
              .includes('por motivos de segurança e conformidade com a lgpd') ||
            prevOutText === LGPD_REFUSAL_MESSAGE
          ) {
            isConsecutiveLgpdDuplicate = true
          }
        }
      } catch (checkLgpdErr) {
        console.warn('[whatsapp_webhook] Erro ao checar deduplicação LGPD:', checkLgpdErr)
      }

      if (isConsecutiveLgpdDuplicate) {
        console.log(
          `[whatsapp_webhook] Resposta LGPD consecutiva BLOQUEADA para ${cleanDigits} (evita repetição em loop).`,
        )
        msgRecord.set('status', 'triada')
        try {
          $app.save(msgRecord)
        } catch (_) {}
        results.push({
          id: msgRecord.id,
          phone: cleanDigits,
          status: 'triada',
          classification: classification,
          auto_reply: null,
          lgpd_duplicate_blocked: true,
        })
        continue
      }

      const finalReply = LGPD_REFUSAL_MESSAGE
      try {
        msgRecord.set('status', 'triada')
        $app.save(msgRecord)

        // Criar outbound e disparar
        enviarRespostaWhatsApp(
          cleanDigits,
          finalReply,
          clientId,
          contactDisplayName,
          waConfig,
          msgCol,
          priority,
          classification,
          'lgpd_refusal',
        )
      } catch (lgpdSaveErr) {
        console.warn(
          `[whatsapp_webhook] Erro ao gravar resposta LGPD para ${cleanDigits}:`,
          lgpdSaveErr,
        )
      }
      results.push({
        id: msgRecord.id,
        phone: cleanDigits,
        status: 'respondida',
        classification: classification,
        auto_reply: finalReply,
        lgpd_refusal: true,
      })
      continue
    }

    // Caso 7.2: Detecção de Atos Críticos (Governança Ô Vila: IA sugere, humano aprova obrigatoriamente!)
    // Demanda de: lançamento contábil, envio de obrigação fiscal, cálculo tributário, cobrança financeira, guia DAS
    const criticalActionRegex =
      /(lan[çc]amento\s+cont[áa]bil|lan[çc]ar\s+nota|emitir\s+guia|guia\s+das|darf|imposto\s+de\s+renda|declarar|dctf|sped|fechamento\s+fiscal|al[íi]quota|enquadramento|abrir\s+empresa|altera[çc][ãa]o\s+contratual|rescis[ãa]o|recis[ãa]o|folha\s+de\s+pagamento|cobran[çc]a|pagar\s+imposto)/i
    const isCriticalAction = !isMeetingIntent && criticalActionRegex.test(content)

    if (isCriticalAction) {
      console.log('[whatsapp_webhook] Ato crítico detectado! Propondo ação na ai_action_queue...')
      try {
        const actionQueueCol = $app.findCollectionByNameOrId('ai_action_queue')
        const actionEntry = new Record(actionQueueCol)
        actionEntry.set('action_type', 'orientacao_tributaria')
        actionEntry.set('title', `Demanda crítica: "${content.slice(0, 60)}"`)
        actionEntry.set('whatsapp_message_id', msgRecord.id)
        if (clientId) actionEntry.set('client_id', clientId)
        actionEntry.set(
          'context_summary',
          `Interlocutor: ${contactDisplayName || 'Contato'} (${cleanDigits}). Solicitação recebida: "${content}"`,
        )
        actionEntry.set('proposed_payload', {
          sender_phone: cleanDigits,
          contact_name: contactDisplayName,
          raw_message: content,
          received_at: new Date().toISOString(),
        })
        actionEntry.set('status', 'pending_review')
        $app.save(actionEntry)

        // Registrar uso da IA no ai_usage_logs
        try {
          const aiUsageCol = $app.findCollectionByNameOrId('ai_usage_logs')
          const usageRec = new Record(aiUsageCol)
          usageRec.set('agent_slug', 'o-vila')
          if (defaultAdminId) usageRec.set('user_id', defaultAdminId)
          if (clientId) usageRec.set('client_id', clientId)
          usageRec.set('action_type', 'critical_action_proposed')
          usageRec.set('accessed_data', { phone: cleanDigits, name: contactDisplayName })
          usageRec.set('input_summary', content.slice(0, 500))
          usageRec.set(
            'output_summary',
            'Demanda crítica identificada e enviada para Fila de Revisão Humana.',
          )
          usageRec.set('status', 'success')
          $app.save(usageRec)
        } catch (_) {}
      } catch (queueErr) {
        console.warn('[whatsapp_webhook] Erro ao gravar ai_action_queue:', queueErr)
      }

      // Resposta ao cliente: avisa com transparência que exige validação humana
      const criticalReply = `Olá, ${contactDisplayName || 'tudo bem'}! Recebemos sua solicitação sobre rotinas fiscais e contábeis. Por normas de segurança e validação humana obrigatória do nosso escritório ("Ô Vila!"), nossa equipe técnica já foi notificada para analisar e retornaremos em breve!`

      try {
        msgRecord.set('status', 'encaminhada')
        $app.save(msgRecord)

        enviarRespostaWhatsApp(
          cleanDigits,
          criticalReply,
          clientId,
          contactDisplayName,
          waConfig,
          msgCol,
          'alta',
          classification,
          'critical_action_guard',
        )
      } catch (critSaveErr) {
        console.warn(
          `[whatsapp_webhook] Erro ao gravar resposta de ato crítico para ${cleanDigits}:`,
          critSaveErr,
        )
      }

      results.push({
        id: msgRecord.id,
        phone: cleanDigits,
        status: 'encaminhada',
        escalated: true,
        priority: 'alta',
        classification: classification,
        auto_reply: criticalReply,
        critical_action_queued: true,
      })
      continue
    }

    // Caso 7.3: Processar resposta informativa padrão com o agente nativo "o-vila"
    let agentReply = ''
    let isEscalated = isUrgent

    // 7.3.1 - Se a mensagem tiver imagem (recebida no webhook ou já armazenada), aplicar módulo de visão multimodal
    let visionAnalysisText = ''
    let visionAuditRegistered = false
    const hasImageMedia =
      item.mediaType === 'image' ||
      (content && content.includes('[Imagem]')) ||
      Boolean(downloadedMediaBase64)

    if (hasImageMedia) {
      console.log(
        '[whatsapp_webhook] Mensagem contém imagem! Iniciando módulo de visão multimodal para:',
        cleanDigits,
      )
      let base64ToAnalyze = downloadedMediaBase64 || ''
      let mimeToAnalyze = downloadedMimeType || 'image/jpeg'

      // Se ainda não temos base64 em memória, tentar buscar rapidamente
      if (!base64ToAnalyze && item.messageId) {
        const evoApiUrl = waConfig && waConfig.getString('api_url')
        const evoToken = waConfig && waConfig.getString('api_token')
        const evoInstance = waConfig && waConfig.getString('instance_name')
        if (evoApiUrl && evoToken && evoInstance) {
          try {
            const bUrl = evoApiUrl.replace(/\/+$/, '')
            const b64Ep = `${bUrl}/chat/getBase64FromMediaMessage/${encodeURIComponent(evoInstance)}`
            const vRes = $http.send({
              url: b64Ep,
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: evoToken },
              body: JSON.stringify({ messageId: item.messageId }),
              timeout: 20,
            })
            if (vRes.statusCode >= 200 && vRes.statusCode < 300) {
              const vJson = vRes.json || {}
              base64ToAnalyze = vJson.base64 || vJson.data || vJson.media || ''
              if (vJson.mimetype) mimeToAnalyze = vJson.mimetype
            }
          } catch (vErr) {
            console.warn('[whatsapp_webhook] Falha ao recuperar imagem para visão:', vErr)
          }
        }
      }

      if (base64ToAnalyze) {
        let cleanB64 = base64ToAnalyze
        if (cleanB64.startsWith('data:')) {
          const cIdx = cleanB64.indexOf(',')
          if (cIdx !== -1) cleanB64 = cleanB64.slice(cIdx + 1)
        }

        const gatewayUrl = $os.getenv('AI_GATEWAY_URL')
        const gatewayKey = $os.getenv('AI_GATEWAY_KEY')

        if (gatewayUrl && gatewayKey) {
          try {
            const baseEndpoint = gatewayUrl.replace(/\/+$/, '')
            console.log('[whatsapp_webhook] Enviando imagem ao gateway multimodal de visão...')
            const visionHttpRes = $http.send({
              url: baseEndpoint + '/v1/chat/completions',
              method: 'POST',
              headers: {
                Authorization: 'Bearer ' + gatewayKey,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                model: 'fast',
                messages: [
                  {
                    role: 'system',
                    content:
                      'Você é o assistente Ô Vila! da Vilamaior Contabilidade especialista em visão de documentos contábeis e fiscais. Analise detalhadamente a imagem recebida do cliente pelo WhatsApp (pode ser DARF, guia DAS MEI, nota fiscal, comprovante de pagamento Pix/TED, contrato, recibo, extrato ou print). Descreva exatamente: tipo de documento, emitente/beneficiário, CNPJ/CPF visíveis, valores monetários (R$), datas de vencimento/pagamento, código de barras/autenticação e situação aparente. Responda em português de forma clara e estruturada.',
                  },
                  {
                    role: 'user',
                    content: [
                      {
                        type: 'text',
                        text:
                          'Analise esta imagem enviada pelo cliente no WhatsApp. Legenda/mensagem enviada junto: ' +
                          (content && content !== '[Imagem]'
                            ? content
                            : 'Nenhuma legenda enviada.'),
                      },
                      {
                        type: 'image_url',
                        image_url: {
                          url: `data:${mimeToAnalyze};base64,${cleanB64}`,
                        },
                      },
                    ],
                  },
                ],
                max_tokens: 1500,
              }),
              timeout: 45,
            })

            if (visionHttpRes.statusCode >= 200 && visionHttpRes.statusCode < 300) {
              const vData = visionHttpRes.json || {}
              if (vData.choices && vData.choices[0] && vData.choices[0].message) {
                visionAnalysisText = (vData.choices[0].message.content || '').trim()
                console.log(
                  '[whatsapp_webhook] Visão multimodal analisou a imagem com sucesso (' +
                    visionAnalysisText.length +
                    ' chars)',
                )
              }
            } else {
              console.warn(
                '[whatsapp_webhook] Gateway de visão retornou status HTTP:',
                visionHttpRes.statusCode,
                visionHttpRes.raw,
              )
            }
          } catch (visionErr) {
            console.warn('[whatsapp_webhook] Erro ao chamar visão multimodal:', visionErr)
          }
        }

        // REGRA LGPD OBRIGATÓRIA: Toda análise de imagem pela IA deve deixar registro de auditoria!
        try {
          const auditCol = $app.findCollectionByNameOrId('audit_logs')
          const auditRec = new Record(auditCol)
          auditRec.set('collection_name', 'whatsapp_messages')
          auditRec.set('record_id', msgRecord.id)
          auditRec.set('action', 'system_alert')
          auditRec.set('actor_id', 'ai_o_vila')
          auditRec.set('actor_name', 'Assistente Ô Vila! (Visão IA)')
          auditRec.set('origin', 'ai_agent')
          auditRec.set('changes', {
            event: 'image_vision_analysis',
            client_id: clientId || null,
            phone: cleanDigits,
            contact_name: contactDisplayName,
            has_caption: Boolean(content && content !== '[Imagem]'),
            vision_status: visionAnalysisText ? 'analyzed' : 'failed_or_unavailable',
          })
          auditRec.set(
            'details',
            `LGPD: A IA acessou e analisou imagem recebida no WhatsApp do cliente ${contactDisplayName} (${cleanDigits}). Mensagem ID: ${msgRecord.id}.`,
          )
          $app.save(auditRec)

          // Registrar também em ai_usage_logs com action_type 'document_analysis'
          const aiUsageCol = $app.findCollectionByNameOrId('ai_usage_logs')
          const usageRec = new Record(aiUsageCol)
          usageRec.set('agent_slug', 'o-vila')
          if (defaultAdminId) usageRec.set('user_id', defaultAdminId)
          if (clientId) usageRec.set('client_id', clientId)
          usageRec.set('action_type', 'document_analysis')
          usageRec.set('accessed_data', {
            phone: cleanDigits,
            name: contactDisplayName,
            is_auth: isClientAuthenticated,
            whatsapp_message_id: msgRecord.id,
            mimetype: mimeToAnalyze,
          })
          usageRec.set(
            'input_summary',
            `Análise visual de imagem recebida via WhatsApp. Legenda: ${content}`,
          )
          usageRec.set(
            'output_summary',
            visionAnalysisText
              ? visionAnalysisText.slice(0, 500)
              : 'Não foi possível extrair visão da imagem (indisponível/expirada).',
          )
          usageRec.set('status', visionAnalysisText ? 'success' : 'error')
          $app.save(usageRec)
          visionAuditRegistered = true
        } catch (auditErr) {
          console.warn('[whatsapp_webhook] Erro ao gravar auditoria LGPD de visão:', auditErr)
        }
      }
    }

    if (defaultAdminId && (content || visionAnalysisText || hasImageMedia)) {
      try {
        let visionContextNotice = ''
        if (visionAnalysisText) {
          visionContextNotice = `\n\n[ANÁLISE DE VISÃO MULTIMODAL DA IMAGEM ENVIADA PELO CLIENTE]:
${visionAnalysisText}
(Instrução: Utilize com prioridade os dados extraídos acima — como valores, datas, nomes e guias — para acolher o cliente e dar seguimento natural e preciso ao atendimento via WhatsApp.)`
        } else if (hasImageMedia) {
          visionContextNotice = `\n\n[AVISO DE MÍDIA]: O cliente enviou uma imagem, mas o módulo de leitura visual automática não pôde processá-la agora. Informe com simpatia que recebeu a imagem, mas que não conseguiu visualizá-la claramente e peça gentilmente que ele descreva brevemente do que se trata ou reenvie o arquivo.`
        }

        // CORREÇÃO 1: MARCA ATÔMICA DE CLAIM (IDEMPOTÊNCIA) NO WEBHOOK
        // Antes de chamar a IA, verificar se outro caminho (polling/cron/sync) já deu claim nesta mensagem inbound
        let isAlreadyClaimedWebhook = false
        try {
          const freshInboundRec = $app.findRecordById('whatsapp_messages', msgRecord.id)
          const freshMeta = freshInboundRec.get('meta') || {}
          if (freshMeta.ai_claimed === true && freshMeta.claimed_at) {
            const claimedTimeMs = new Date(freshMeta.claimed_at).getTime()
            if (!isNaN(claimedTimeMs) && Date.now() - claimedTimeMs < 10 * 60 * 1000) {
              isAlreadyClaimedWebhook = true
            }
          }

          if (!isAlreadyClaimedWebhook) {
            freshMeta.ai_claimed = true
            freshMeta.claimed_at = new Date().toISOString()
            freshMeta.claimed_by = 'whatsapp_webhook'
            freshInboundRec.set('meta', freshMeta)
            $app.save(freshInboundRec)
            msgRecord.set('meta', freshMeta)
          }
        } catch (claimErr) {
          console.warn('[whatsapp_webhook] Erro ao gravar claim de IA na mensagem:', claimErr)
        }

        if (isAlreadyClaimedWebhook) {
          console.log(
            '[whatsapp_webhook claim] mensagem já em processamento por outro caminho, abortando',
          )
          results.push({
            id: msgRecord.id,
            phone: cleanDigits,
            status: msgRecord.getString('status') || 'recebida',
            claimed_abort: true,
          })
          continue
        }

        // Guard de conversa em andamento / histórico para impedir re-saudação (Prompt 2)
        let isConversationInProgress = false
        try {
          const priorOutbounds = $app.findRecordsByFilter(
            'whatsapp_messages',
            `(phone = '${cleanDigits}' || phone ~ '${cleanDigits.slice(-8)}') && direction = 'outbound'`,
            '-created',
            1,
            0,
          )
          if (priorOutbounds && priorOutbounds.length > 0) {
            isConversationInProgress = true
          }
        } catch (_) {}

        const statusValidationStr = isIdentifiedNow ? 'IDENTIFICADO' : 'NÃO_IDENTIFICADO'
        const triagePrompt = `[MENSAGEM RECEBIDA VIA WHATSAPP]
Remetente: ${contactDisplayName || 'Desconhecido'} (${cleanDigits || rawPhone})
Classificação da Base: ${classification.toUpperCase()}
Status de Validação Cadastral: ${statusValidationStr}
Cliente Autenticado: ${isClientAuthenticated ? 'SIM' : 'NÃO'}
Conversa em Andamento: ${isConversationInProgress ? 'SIM (PROIBIDO RE-SAUDAR / PROIBIDO DIZER OLÁ OU BOAS-VINDAS)' : 'NÃO (PRIMEIRA MENSAGEM DO CHAT)'}
Prioridade: ${priority.toUpperCase()}
Mensagem do Interlocutor: "${content || '[Imagem enviada]'}"${visionContextNotice}

DIRETRIZES DO AGENTE DE ATENDIMENTO E TRIAGEM (Ô VILA! - VILAMAIOR CONTABILIDADE):
1. REGRA ABSOLUTA DE NÃO RE-SAUDAÇÃO:
   ${isConversationInProgress ? '- ATENÇÃO: CONVERSA EM ANDAMENTO! NUNCA repita a saudação inicial ("Olá", "Aqui é o Ô Vila", "Como posso ajudar hoje?"). Prossiga DIRETO ao assunto respondendo o que o cliente disse.' : '- Esta é a PRIMEIRA mensagem: acolha cordialmente e pergunte o objetivo.'}
2. MEMÓRIA DE ESTADO E FLUXO DE CONCLUSÃO DE AGENDAMENTO (REUNIÃO):
   - Passo 1 (Captura): O cliente informa que quer reunião / data / horário (ex: "amanhã às 8:30" ou "revisão de documentos").
   - Passo 2 (Confirmação Direta): Se o cliente já informou data, horário ou objetivo, NÃO torne a perguntar o que ele já disse.
   - Passo 3 (Fechamento e Escalamento): Assim que o cliente fornecer a preferência (ex: "Manhã"), CONSOLIDE IMEDIATAMENTE, dispare a tag [ESCALONAR: REUNIAO] e envie a mensagem de confirmação final exata:
     "Perfeito, [Nome]! Sua reunião para [Data/Horário e Assunto] está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes."
3. STATUS IDENTIFICADO E LGPD:
   - Status atual: ${statusValidationStr}. Se o cliente forneceu Nome, CPF/CNPJ ou Telefone, considere-o IDENTIFICADO e avance direto sem pedir cadastro.
   - Proibido loop de LGPD ou re-perguntas desnecessárias se o dado já foi entregue. Validação rígida LGPD apenas para dados fiscais confidenciais pedidos sem identificação.
4. REGRAS RÍGIDAS:
   - Responda de forma cordial, humana, direta e objetiva para WhatsApp.`

        // Resolver slug do agente: estritamente 'agente-atendimento' (Agente de Atendimento e Triagem/Roteador)
        // O Operacional só entra via transferência decidida pelo Atendimento, nunca como respondente automático direto.
        const chosenAgentSlug = 'agente-atendimento'
        let agentResult = null
        try {
          console.log('[whatsapp_webhook] Invocando agente', chosenAgentSlug, 'para:', cleanDigits)
          agentResult = $ai.agent(chosenAgentSlug).chat({
            user_id: defaultAdminId,
            message: triagePrompt,
          })
        } catch (firstAgentErr) {
          console.warn(
            `[whatsapp_webhook] Falha ao invocar '${chosenAgentSlug}':`,
            firstAgentErr ? firstAgentErr.message : firstAgentErr,
          )
        }

        agentReply = (agentResult && agentResult.content ? agentResult.content : '').trim()
        console.log(
          '[whatsapp_webhook] Resposta do agente Ô Vila recebida (' +
            agentReply.length +
            ' chars):',
          agentReply.slice(0, 200),
        )

        // CORREÇÃO 2: CORTE DE SAUDAÇÃO NO HOOK (DEFESA EM PROFUNDIDADE)
        // Se já existe outbound anterior na conversa (isConversationInProgress === true),
        // remover saudação inicial redundante ("Bom dia...", "Olá...", "Boa tarde...")
        if (isConversationInProgress && agentReply) {
          const greetingPattern =
            /^(bom dia|boa tarde|boa noite|ol[áa]|olá,?\s*[^\s,.!]+[,.!]?|prezado[a]?)/i
          if (greetingPattern.test(agentReply.trim())) {
            const cutIndex = agentReply.search(/[.!?]/)
            if (cutIndex !== -1 && cutIndex < 120) {
              const sliced = agentReply.slice(cutIndex + 1).trim()
              if (sliced.length > 0) {
                console.log(
                  `[whatsapp_webhook] Anti-re-saudação ativado: removida saudação inicial de '${agentReply.slice(0, cutIndex + 1)}'`,
                )
                agentReply = sliced
              }
            }
          }
        }

        if (agentReply.includes('[ESCALONAR: SIM]')) {
          isEscalated = true
        }

        // Registrar no ai_usage_logs
        try {
          const aiUsageCol = $app.findCollectionByNameOrId('ai_usage_logs')
          const usageRec = new Record(aiUsageCol)
          usageRec.set('agent_slug', chosenAgentSlug || 'agente-atendimento')
          if (defaultAdminId) usageRec.set('user_id', defaultAdminId)
          if (clientId) usageRec.set('client_id', clientId)
          usageRec.set('action_type', 'whatsapp_auto_reply')
          usageRec.set('accessed_data', {
            phone: cleanDigits,
            name: contactDisplayName,
            is_auth: isClientAuthenticated,
          })
          usageRec.set('input_summary', content.slice(0, 500))
          usageRec.set('output_summary', agentReply.slice(0, 500))
          usageRec.set('status', 'success')
          $app.save(usageRec)
        } catch (_) {}
      } catch (agentErr) {
        console.warn(
          '[whatsapp_webhook] Agente Ô Vila falhou ou indisponível:',
          agentErr ? agentErr.message : agentErr,
        )
      }
    } else {
      console.warn(
        '[whatsapp_webhook] Não foi possível chamar o agente: defaultAdminId ausente ou content vazio.',
      )
    }

    // Detectar solicitação de agendamento de reunião
    const isMeetingScheduledTag =
      agentReply.includes('[ESCALONAR: REUNIAO]') ||
      /\[DADOS_AGENDAMENTO:.*?\]/i.test(agentReply) ||
      (agentReply.includes('está anotada') &&
        (agentReply.includes('reunião') || agentReply.includes('reuniao')))

    if (isMeetingScheduledTag) {
      // Extração de dados da reunião
      let parsedSubject = 'Reunião com Cliente'
      let parsedDate = 'amanhã'
      let parsedTime = '10:00'
      let parsedName = contactDisplayName || cleanDigits

      const tagMatch = agentReply.match(/\[DADOS_AGENDAMENTO:\s*(\{.*?\})\]/i)
      if (tagMatch) {
        try {
          const parsed = JSON.parse(tagMatch[1])
          if (parsed.nome) parsedName = parsed.nome
          if (parsed.assunto) parsedSubject = parsed.assunto
          if (parsed.data) parsedDate = parsed.data
          if (parsed.horario) parsedTime = parsed.horario
        } catch (_) {}
      }

      // Se não veio no JSON, inferir do histórico e mensagem
      const fullText = content + ' ' + agentReply
      if (fullText.match(/(\d{1,2}:\d{2})/)) {
        parsedTime = fullText.match(/(\d{1,2}:\d{2})/)[1]
      }
      if (
        fullText.match(
          /(abertura|imposto|fiscal|declaracao|declaração|contrato|revisão|revisao|duvida|dúvida|alinhamento)/i,
        )
      ) {
        const sm = fullText.match(/(?:sobre|de|assunto:?)\s+([^.,\n]{3,40})/i)
        if (sm) parsedSubject = sm[1].trim()
      }

      // GRAVAÇÃO REAL DO COMPROMISSO NA COLEÇÃO 'appointments'
      let appointmentSaved = false
      let appointmentId = ''
      try {
        const nowD = new Date()
        let targetD = new Date()
        const lowerD = parsedDate.toLowerCase()
        if (lowerD.includes('amanhã') || lowerD.includes('amanha')) {
          targetD.setDate(targetD.getDate() + 1)
        } else {
          const dmy = parsedDate.match(/(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?/)
          if (dmy) {
            const day = parseInt(dmy[1], 10)
            const month = parseInt(dmy[2], 10) - 1
            const year = dmy[3]
              ? dmy[3].length === 2
                ? 2000 + parseInt(dmy[3], 10)
                : parseInt(dmy[3], 10)
              : nowD.getFullYear()
            targetD = new Date(year, month, day)
          }
        }

        let hour = 10
        let minute = 0
        const tm = parsedTime.match(/(\d{1,2})(?:[:hH](\d{2}))?/)
        if (tm) {
          hour = parseInt(tm[1], 10)
          minute = tm[2] ? parseInt(tm[2], 10) : 0
        }
        targetD.setHours(hour, minute, 0, 0)
        const startIso = targetD.toISOString()
        const endIso = new Date(targetD.getTime() + 60 * 60 * 1000).toISOString()

        const apptCol = $app.findCollectionByNameOrId('appointments')
        const apptRec = new Record(apptCol)
        apptRec.set('title', `Reunião: ${parsedName} - ${parsedSubject}`.slice(0, 200))
        apptRec.set(
          'description',
          `Agendamento via Agente WhatsApp ("Ô Vila").\nCliente: ${parsedName}\nTelefone: ${cleanDigits}\nAssunto: ${parsedSubject}\nHorário Solicitado: ${parsedDate} às ${parsedTime}\nOrigem: WhatsApp / IA\nStatus: Aguardando confirmação da equipe.`,
        )
        apptRec.set('start_date', startIso)
        apptRec.set('end_date', endIso)
        if (clientId) apptRec.set('client_id', clientId)
        if (defaultAdminId) apptRec.set('created_by', defaultAdminId)
        apptRec.set('status', 'pendente')
        apptRec.set('pauta_origem', `WhatsApp (${cleanDigits}) / IA`)
        apptRec.set('pauta_gerada_ia', true)
        $app.save(apptRec)

        appointmentSaved = true
        appointmentId = apptRec.id
        console.log(
          '[whatsapp_webhook] Agendamento REAL gravado no banco de dados! ID:',
          appointmentId,
        )
      } catch (apptErr) {
        console.error('[whatsapp_webhook] FALHA ao gravar compromisso no banco de dados:', apptErr)
        appointmentSaved = false
      }

      // Restrição rígida: NÃO finja agendamento se o banco falhar!
      if (!appointmentSaved) {
        agentReply = `Olá, ${parsedName || 'tudo bem'}! Tivemos uma oscilação técnica ao registrar sua reunião no sistema neste momento. Nossa equipe foi notificada e entrará em contato com você em instantes para confirmar o agendamento.`
      } else {
        // Se gravou com sucesso, certificar confirmação exata
        if (!agentReply.includes('está anotada') && !agentReply.includes('esta anotada')) {
          agentReply = `Perfeito, ${parsedName}! Sua reunião para ${parsedDate} às ${parsedTime} sobre ${parsedSubject} está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes.`
        }
      }
    }

    // Detectar intenção de encerramento
    const hasCloseTag = /\[INTENCAO:\s*ENCERRADO\]/i.test(agentReply)
    const lowerReply = agentReply.toLowerCase()
    const isClosingReply =
      hasCloseTag ||
      lowerReply.includes('por nada! fico à disposição') ||
      lowerReply.includes('por nada! fico a disposicao') ||
      lowerReply.includes('disponha! qualquer dúvida') ||
      lowerReply.includes('disponha! qualquer duvida') ||
      lowerReply.includes('fico à disposição. um abraço')

    const cleanedReply = agentReply
      .replace(/\[INTENCAO:\s*ENCERRADO\]/gi, '')
      .replace(/\[DADOS_AGENDAMENTO:.*?\]/gi, '')
      .replace(/\[ESCALONAR:.*?\]/gi, '')
      .trim()
    const defaultGreeting =
      (waConfig && waConfig.getString('default_greeting')) ||
      'Olá! Agradecemos o contato com a Vilamaior Contabilidade. Sua mensagem foi recebida e nossa equipe já está verificando.'
    const finalReply = cleanedReply || defaultGreeting

    // Se a conversa foi encerrada, marcar status como "concluido"
    // Se o cliente forneceu identificação na mensagem, marcar como "identificado"
    const targetStatus = isClosingReply
      ? 'concluido'
      : isIdentifiedNow
        ? 'identificado'
        : isEscalated
          ? 'encaminhada'
          : 'triada'

    try {
      msgRecord.set('status', targetStatus)
      if (isClosingReply) {
        const curInMeta = msgRecord.get('meta') || {}
        curInMeta.conversation_closed = true
        curInMeta.chat_intent = 'ENCERRADO'
        curInMeta.closing_reason = 'satisfacao_agradecimento'
        msgRecord.set('meta', curInMeta)
      }
      $app.save(msgRecord)

      // Disparar resposta automática inline
      if (cleanDigits && finalReply) {
        let content = String(finalReply || '').slice(0, 5000)
        const provider = (waConfig && waConfig.getString('provider')) || 'none'
        let sentSuccess = false
        let gStatusCode = 0
        let gRawBody = ''

        if (provider === 'gateway') {
          const apiUrl = waConfig.getString('api_url')
          const instanceName = waConfig.getString('instance_name')
          const token = waConfig.getString('api_token')
          if (apiUrl && token && instanceName) {
            try {
              const baseUrl = apiUrl.replace(/\/+$/, '')
              // Rota oficial Evolution API: POST /message/sendText/{instancia}
              const sendUrl = baseUrl + '/message/sendText/' + encodeURIComponent(instanceName)
              console.log(
                '[whatsapp_webhook] Disparando resposta automática via gateway:',
                sendUrl,
                'para:',
                cleanDigits,
              )
              const gRes = $http.send({
                url: sendUrl,
                method: 'POST',
                headers: { 'Content-Type': 'application/json', apikey: token },
                body: JSON.stringify({
                  number: cleanDigits,
                  text: content,
                }),
                timeout: 25,
              })
              gStatusCode = gRes.statusCode || 0
              gRawBody = (gRes.raw || '').toString()
              console.log(
                `[whatsapp_webhook] Resposta gateway HTTP ${gStatusCode}. Body: ${gRawBody.slice(0, 500)}`,
              )
              if (gStatusCode >= 200 && gStatusCode < 300) {
                sentSuccess = true
              } else {
                console.error(
                  `[whatsapp_webhook] FALHA Gateway ao enviar para ${cleanDigits}: HTTP ${gStatusCode}. Detalhe JSON: ${gRawBody.slice(0, 500)}`,
                )
              }
            } catch (gErr) {
              console.error('[whatsapp_webhook] Erro ao enviar resposta via gateway:', gErr)
              gRawBody = (gErr && gErr.message) || String(gErr)
            }
          }
        } else if (provider === 'meta_cloud') {
          const phoneId = waConfig.getString('phone_number_id')
          const token = waConfig.getString('api_token')
          if (phoneId && token) {
            try {
              const metaRes = $http.send({
                url: `https://graph.facebook.com/v19.0/${phoneId}/messages`,
                method: 'POST',
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  messaging_product: 'whatsapp',
                  recipient_type: 'individual',
                  to: cleanDigits,
                  type: 'text',
                  text: { preview_url: false, body: content },
                }),
                timeout: 20,
              })
              if (metaRes.statusCode >= 200 && metaRes.statusCode < 300) sentSuccess = true
            } catch (mErr) {
              console.warn('[whatsapp_webhook] Erro ao enviar resposta via meta_cloud:', mErr)
            }
          }
        }

        const outRecord = new Record(msgCol)
        outRecord.set('phone', cleanDigits)
        outRecord.set('contact_name', contactDisplayName || 'Interlocutor WhatsApp')
        if (clientId) outRecord.set('client_id', clientId)
        outRecord.set('direction', 'outbound')
        outRecord.set('content', content)
        outRecord.set('classification', classification || 'desconhecido')
        outRecord.set('priority', priority || 'baixa')
        outRecord.set('read', true)
        outRecord.set('message_time', new Date().toISOString())

        if (provider === 'none') {
          outRecord.set('status', isClosingReply ? 'concluido' : 'triada')
          outRecord.set('meta', {
            origin: 'ai_agent',
            auto_reply: true,
            agent: chosenAgentSlug || 'agente-atendimento',
            sent_at: new Date().toISOString(),
            chat_intent: isClosingReply ? 'ENCERRADO' : 'EM_ANDAMENTO',
            conversation_closed: isClosingReply,
            closing_reason: isClosingReply ? 'satisfacao_agradecimento' : undefined,
          })
        } else {
          outRecord.set('status', sentSuccess ? 'sent' : 'failed')
          const outMeta = {
            origin: 'ai_agent',
            auto_reply: true,
            agent: chosenAgentSlug || 'agente-atendimento',
            sent_at: new Date().toISOString(),
            status_code: gStatusCode,
            chat_intent: isClosingReply ? 'ENCERRADO' : 'EM_ANDAMENTO',
            conversation_closed: isClosingReply,
            closing_reason: isClosingReply ? 'satisfacao_agradecimento' : undefined,
          }
          if (!sentSuccess && gRawBody) {
            outMeta.gateway_error = gRawBody.slice(0, 500)
          }
          outRecord.set('meta', outMeta)
        }
        $app.save(outRecord)
      }
    } catch (saveReplyErr) {
      console.warn(
        `[whatsapp_webhook] Erro ao gravar status/resposta automática para ${cleanDigits}:`,
        saveReplyErr,
      )
    }

    results.push({
      id: msgRecord.id,
      phone: cleanDigits,
      status: msgRecord.getString('status'),
      escalated: isEscalated,
      priority: priority,
      classification: classification,
      auto_reply: finalReply,
    })
  }

  // Envio de resposta automática inline no loop
  return e.json(200, {
    success: true,
    processed_count: results.length,
    results: results,
  })
})
