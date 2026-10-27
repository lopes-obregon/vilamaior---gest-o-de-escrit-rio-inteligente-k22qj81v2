// Webhook WhatsApp para recepção, triagem inteligente e agendamento (Vilamaior Contabilidade - Evolution API)
// Implementação ESTRITA da Especificação Anti-Repetição e Deduplicação Evolution API

// 1. GET para verificação do Webhook / Healthcheck
routerAdd('GET', '/backend/v1/whatsapp/webhook', (e) => {
  const reqInfo = e.requestInfo()
  const query = reqInfo.query || {}
  const mode = query['hub.mode'] || query['mode'] || ''
  const challenge = query['hub.challenge'] || query['challenge'] || ''
  if (mode === 'subscribe' || challenge) {
    return e.string(200, challenge || 'ok')
  }
  return e.json(200, {
    status: 'ok',
    service: 'Vilamaior WhatsApp Webhook (Evolution API)',
  })
})

// 2. POST Webhook Oficial da Evolution API
routerAdd('POST', '/backend/v1/whatsapp/webhook', (e) => {
  // Helper interno inline para envio único pela Evolution API respeitando as travas
  const enviarEvolutionTextoInline = (telefone, texto, convRec) => {
    if (!telefone || !texto) return false

    const cleanTelefone = String(telefone).replace(/\D/g, '')
    const cleanTexto = String(texto).trim()

    // Buscar whatsapp_config ativo
    let config = null
    try {
      const configs = $app.findRecordsByFilter(
        'whatsapp_config',
        'is_active = true',
        '-created',
        1,
        0,
      )
      if (configs && configs.length > 0) {
        config = configs[0]
      } else {
        const anyConfigs = $app.findRecordsByFilter('whatsapp_config', '', '-created', 1, 0)
        if (anyConfigs && anyConfigs.length > 0) config = anyConfigs[0]
      }
    } catch (cErr) {
      console.warn('[whatsapp_webhook:send] Erro ao buscar config:', cErr)
    }

    if (!config) {
      console.warn('[whatsapp_webhook:send] Nenhuma whatsapp_config encontrada.')
      return false
    }

    const apiUrl = (config.getString('api_url') || '').trim()
    const instanceName = (config.getString('instance_name') || '').trim()
    const apiToken = (config.getString('api_token') || '').trim()

    if (!apiUrl || !instanceName || !apiToken) {
      console.warn('[whatsapp_webhook:send] Credenciais Evolution incompletas.')
      return false
    }

    // TRAVA ANTI-REPETIÇÃO DE TEXTO IDÊNTICO (10 MINUTOS):
    // Nunca enviar texto idêntico ao último enviado ao mesmo contato em 10 minutos.
    if (convRec) {
      const lastMsg = (convRec.getString('ultima_msg_enviada') || '').trim()
      const lastMsgTimeIso = convRec.getString('ultima_msg_enviada_em') || ''
      if (lastMsg && lastMsgTimeIso) {
        const lastTimeMs = new Date(lastMsgTimeIso).getTime()
        if (!isNaN(lastTimeMs)) {
          const elapsedMinutes = (Date.now() - lastTimeMs) / (60 * 1000)
          if (elapsedMinutes < 10 && lastMsg === cleanTexto) {
            console.log(
              `[whatsapp_webhook:send] ENVIO BLOQUEADO POR TRAVA ANTI-REPETIÇÃO: texto idêntico já enviado nos últimos 10min para ${cleanTelefone}.`,
            )
            return false
          }
        }
      }
    }

    // MODO TESTE / NÚMERO SINTÉTICO:
    // Se o telefone começar com 55999999999999 ou for número sintético de teste, interceptar sem disparar rede real
    const isSyntheticTestPhone =
      cleanTelefone.startsWith('55999999999999') ||
      cleanTelefone === '55999999999999' ||
      cleanTelefone.startsWith('999999999999')

    let success = false
    let statusCode = 0
    let resBody = ''

    if (isSyntheticTestPhone) {
      success = true
      statusCode = 200
      resBody = '{"status":"SUCCESS","message":"Synthetic test intercepted successfully"}'
      console.log(
        `[whatsapp_webhook:send] [MODO_TESTE_SINTETICO] Envio interceptado e simulado com sucesso para ${cleanTelefone}: "${cleanTexto}"`,
      )
    } else {
      // Chamar Evolution API: POST /message/sendText/{instance}
      const baseUrl = apiUrl.replace(/\/+$/, '')
      const sendUrl = `${baseUrl}/message/sendText/${encodeURIComponent(instanceName)}`

      try {
        const res = $http.send({
          url: sendUrl,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: apiToken,
          },
          body: JSON.stringify({
            number: cleanTelefone,
            text: cleanTexto,
          }),
          timeout: 25,
        })

        statusCode = res.statusCode || 0
        resBody = (res.raw || '').toString()

        if (statusCode >= 200 && statusCode < 300) {
          success = true
          console.log(
            `[whatsapp_webhook:send] Evolution API envio com sucesso para ${cleanTelefone} (HTTP ${statusCode}).`,
          )
        } else {
          console.error(
            `[whatsapp_webhook:send] Falha Evolution API para ${cleanTelefone}: HTTP ${statusCode} - ${resBody.slice(0, 300)}`,
          )
        }
      } catch (httpErr) {
        console.error(`[whatsapp_webhook:send] Exceção de rede Evolution API:`, httpErr)
        resBody = (httpErr && httpErr.message) || String(httpErr)
      }
    }

    const nowIso = new Date().toISOString()

    // Atualizar conversa com última msg enviada e horário
    if (convRec) {
      try {
        convRec.set('ultima_msg_enviada', cleanTexto)
        convRec.set('ultima_msg_enviada_em', nowIso)
        $app.save(convRec)
      } catch (cUpdErr) {
        console.warn('[whatsapp_webhook:send] Erro ao atualizar conversa:', cUpdErr)
      }
    }

    // Gravar registro outbound em whatsapp_messages
    try {
      const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
      const outRec = new Record(msgCol)
      outRec.set('phone', cleanTelefone)
      outRec.set('contact_name', (convRec && convRec.getString('cliente_nome')) || cleanTelefone)
      outRec.set('direction', 'outbound')
      outRec.set('content', cleanTexto)
      outRec.set('status', success ? 'sent' : 'failed')
      outRec.set('read', true)
      outRec.set('priority', 'baixa')
      outRec.set('message_time', nowIso)
      outRec.set('meta', {
        origin: 'webhook_single_sender',
        auto_reply: true,
        sent_at: nowIso,
        status_code: statusCode,
        error_detail: success ? null : resBody.slice(0, 300),
      })
      $app.save(outRec)
    } catch (mErr) {
      console.warn('[whatsapp_webhook:send] Erro ao gravar outbound em whatsapp_messages:', mErr)
    }

    return success
  }

  const reqInfo = e.requestInfo()
  let body = {}
  try {
    body = reqInfo.body || {}
  } catch (_) {
    return e.json(400, { error: 'Invalid JSON body' })
  }

  // 1. FILTRO DO WEBHOOK:
  // Aceitar SOMENTE o evento "messages.upsert" (ou "MESSAGES_UPSERT").
  // Ignorar todos os outros: send.message, messages.update, messages.set, connection.update, presence.update, chats.*, contacts.*, qrcode.updated etc.
  const rawEvent = (body.event || body.type || '').toString().trim()
  const normalizedEvent = rawEvent.toLowerCase()

  // Se não for messages.upsert, logar e responder 200 ignorando
  if (normalizedEvent !== 'messages.upsert') {
    console.log(
      `[whatsapp_webhook] evento="${rawEvent || 'desconhecido'}" message_id="n/a" fromMe="n/a" remoteJid="n/a" ação="ignorou: evento"`,
    )
    return e.json(200, {
      status: 'ignored',
      reason: 'event_not_messages_upsert',
      event: rawEvent,
    })
  }

  // Normalizar payload Evolution API (body.data pode ser objeto ou array)
  let rawData = body.data || {}
  let item = null
  if (Array.isArray(rawData)) {
    if (rawData.length > 0) item = rawData[0]
  } else if (rawData && typeof rawData === 'object') {
    item = rawData
  }

  if (!item || typeof item !== 'object') {
    console.log(
      `[whatsapp_webhook] evento="${rawEvent}" message_id="n/a" fromMe="n/a" remoteJid="n/a" ação="ignorou: evento (sem data)"`,
    )
    return e.json(200, { status: 'ignored', reason: 'no_data' })
  }

  const key = item.key || {}
  const messageId = String(key.id || item.id || '').trim()

  // Ignorar se data.key.fromMe === true (mensagem enviada pelo próprio número)
  const fromMe = Boolean(
    key.fromMe === true || key.fromMe === 'true' || item.fromMe === true || item.from_me === true,
  )
  const remoteJid = (key.remoteJid || item.remoteJid || '').toString().trim()

  if (fromMe) {
    console.log(
      `[whatsapp_webhook] evento="${rawEvent}" message_id="${messageId}" fromMe=true remoteJid="${remoteJid}" ação="ignorou: fromMe"`,
    )
    return e.json(200, { status: 'ignored', reason: 'fromMe_true' })
  }

  // Ignorar se data.key.remoteJid terminar com "@g.us" (grupo) ou for "status@broadcast"
  if (
    !remoteJid ||
    remoteJid.endsWith('@g.us') ||
    remoteJid.includes('@g.us') ||
    remoteJid === 'status@broadcast' ||
    remoteJid.includes('@broadcast')
  ) {
    console.log(
      `[whatsapp_webhook] evento="${rawEvent}" message_id="${messageId}" fromMe=false remoteJid="${remoteJid}" ação="ignorou: grupo_ou_broadcast"`,
    )
    return e.json(200, { status: 'ignored', reason: 'group_or_broadcast' })
  }

  // Processar apenas mensagens de texto: data.message.conversation ou data.message.extendedTextMessage.text.
  // Ignorar reações, figurinhas, protocolMessage e mensagens sem texto.
  const msgObj = item.message || {}
  let text = ''
  if (typeof msgObj === 'string') {
    text = msgObj
  } else if (msgObj.conversation && typeof msgObj.conversation === 'string') {
    text = msgObj.conversation
  } else if (msgObj.extendedTextMessage && typeof msgObj.extendedTextMessage.text === 'string') {
    text = msgObj.extendedTextMessage.text
  }

  text = (text || '').trim()

  if (!text) {
    console.log(
      `[whatsapp_webhook] evento="${rawEvent}" message_id="${messageId}" fromMe=false remoteJid="${remoteJid}" ação="ignorou: sem_texto"`,
    )
    return e.json(200, { status: 'ignored', reason: 'no_text_or_unsupported_media' })
  }

  // Telefone do cliente = data.key.remoteJid sem o sufixo "@s.whatsapp.net"
  const rawTelefone = remoteJid
    .replace(/@s\.whatsapp\.net$/i, '')
    .replace(/@.*$/, '')
    .replace(/\D/g, '')
  // Nome = data.pushName
  const pushName = (item.pushName || '').toString().trim()

  // Extrair primeiro nome de forma confiável
  const getPrimeiroNome = (fullName, fallback) => {
    let cand = (fullName || '').trim()
    if (!cand || cand.toLowerCase() === 'você' || cand.toLowerCase() === 'voce') {
      cand = fallback || 'Cliente'
    }
    const parts = cand.split(/\s+/)
    let first = parts[0] || 'Cliente'
    // Se o primeiro nome for só números, usar "Cliente"
    if (/^\d+$/.test(first)) first = 'Cliente'
    return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase()
  }

  // 2. DEDUPLICAÇÃO:
  // Tabela processed_messages com message_id (data.key.id) UNIQUE.
  // Ao receber, tentar inserir o ID. Se já existir, encerrar sem responder.
  if (messageId) {
    try {
      const pmCol = $app.findCollectionByNameOrId('processed_messages')
      // Checar se já existe antes de inserir
      let alreadyExists = false
      try {
        const existing = $app.findRecordsByFilter(
          'processed_messages',
          `message_id = '${messageId}'`,
          '-created',
          1,
          0,
        )
        if (existing && existing.length > 0) {
          alreadyExists = true
        }
      } catch (_) {}

      if (alreadyExists) {
        console.log(
          `[whatsapp_webhook] evento="${rawEvent}" message_id="${messageId}" fromMe=false remoteJid="${remoteJid}" ação="ignorou: duplicado"`,
        )
        return e.json(200, { status: 'ignored', reason: 'duplicate_message_id' })
      }

      // Inserir de forma atômica
      const pmRec = new Record(pmCol)
      pmRec.set('message_id', messageId)
      pmRec.set('remote_jid', remoteJid)
      pmRec.set('event', rawEvent)
      pmRec.set('processed_at', new Date().toISOString())
      $app.save(pmRec)
    } catch (dupErr) {
      // Falha de índice único ou violação de restrição
      console.log(
        `[whatsapp_webhook] evento="${rawEvent}" message_id="${messageId}" fromMe=false remoteJid="${remoteJid}" ação="ignorou: duplicado (catch)"`,
      )
      return e.json(200, { status: 'ignored', reason: 'duplicate_catch' })
    }
  }

  // PROCESSAMENTO SÍNCRONO/SEGUNDO PLANO
  // Carregar ou criar registro de conversa em whatsapp_conversas
  let conversaRec = null
  const convCol = $app.findCollectionByNameOrId('whatsapp_conversas')
  try {
    const convs = $app.findRecordsByFilter(
      'whatsapp_conversas',
      `telefone = '${rawTelefone}'`,
      '-created',
      1,
      0,
    )
    if (convs && convs.length > 0) {
      conversaRec = convs[0]
    }
  } catch (cErr) {
    console.warn('[whatsapp_webhook] Erro ao buscar whatsapp_conversas:', cErr)
  }

  if (!conversaRec) {
    try {
      conversaRec = new Record(convCol)
      conversaRec.set('telefone', rawTelefone)
      conversaRec.set('cliente_nome', pushName || '')
      conversaRec.set('etapa_atual', 'inicial')
      $app.save(conversaRec)
    } catch (newCErr) {
      console.warn('[whatsapp_webhook] Erro ao criar whatsapp_conversas:', newCErr)
    }
  }

  const etapaAtual = (conversaRec ? conversaRec.getString('etapa_atual') : '') || 'inicial'
  const ultimaMsgEnviada = (conversaRec ? conversaRec.getString('ultima_msg_enviada') : '') || ''
  const ultimaMsgEnviadaEmIso =
    (conversaRec ? conversaRec.getString('ultima_msg_enviada_em') : '') || ''

  // Buscar usuário cliente correspondente se existir
  let clientUser = null
  try {
    const users = $app.findRecordsByFilter(
      'users',
      `phone ~ '${rawTelefone.slice(-8)}'`,
      '-created',
      1,
      0,
    )
    if (users && users.length > 0) clientUser = users[0]
  } catch (_) {}

  const resolvedName = (clientUser && clientUser.getString('name')) || pushName || 'Cliente'
  const primeiroNome = getPrimeiroNome(resolvedName, 'Cliente')

  // Salvar mensagem inbound recebida na coleção whatsapp_messages
  const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
  let inboundMsgRec = null
  try {
    inboundMsgRec = new Record(msgCol)
    inboundMsgRec.set('phone', rawTelefone)
    inboundMsgRec.set('contact_name', resolvedName)
    if (clientUser) inboundMsgRec.set('client_id', clientUser.id)
    inboundMsgRec.set('direction', 'inbound')
    inboundMsgRec.set('content', text.slice(0, 5000))
    inboundMsgRec.set('classification', clientUser ? 'cliente_atual' : 'desconhecido')
    inboundMsgRec.set('priority', 'media')
    inboundMsgRec.set('status', 'recebida')
    inboundMsgRec.set('read', false)
    inboundMsgRec.set('message_time', new Date().toISOString())
    inboundMsgRec.set('meta', {
      origin: 'evolution_webhook_v2',
      message_id: messageId,
      remote_jid: remoteJid,
      push_name: pushName,
      received_at: new Date().toISOString(),
    })
    $app.save(inboundMsgRec)
  } catch (mSaveErr) {
    console.warn('[whatsapp_webhook] Erro ao salvar whatsapp_messages inbound:', mSaveErr)
  }

  // 4. TRAVAS ANTI-REPETIÇÃO:
  // - Máximo de 1 mensagem automática por contato a cada 30 segundos.
  const nowMs = Date.now()
  if (ultimaMsgEnviadaEmIso) {
    const lastSentMs = new Date(ultimaMsgEnviadaEmIso).getTime()
    if (!isNaN(lastSentMs)) {
      const elapsedSec = (nowMs - lastSentMs) / 1000
      if (elapsedSec < 30) {
        console.log(
          `[whatsapp_webhook] evento="${rawEvent}" message_id="${messageId}" fromMe=false remoteJid="${remoteJid}" ação="ignorou: trava (taxa 30s, passaram ${Math.round(elapsedSec)}s)"`,
        )
        return e.json(200, {
          status: 'rate_limited',
          reason: '30s_window',
          elapsed_seconds: elapsedSec,
        })
      }
    }
  }

  // Checagem de intenção do texto recebido
  const normInput = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

  // Se o cliente enviar agradecimento ("obrigado", "valeu", "ok", "muito obrigado!", etc.)
  const isAgradecimentoPuro =
    /^(obrigad[oa]|muito\s+obrigad[oa]|valeu|ok|blz|beleza|obg|agradecid[oa]|perfeito|combinado|show|ta bom|t[áa] bom|certo)[\s!.?]*$/i.test(
      normInput,
    ) ||
    /^(muito\s+obrigad[oa]|obrigad[oa]\s+mesmo|agrade[çc]o|muit[íi]ssimo\s+obrigad[oa])[\s!.?]*$/i.test(
      normInput,
    )

  if (isAgradecimentoPuro) {
    // Se já respondeu agradecimento antes
    if (etapaAtual === 'agradecimento_respondido') {
      console.log(
        `[whatsapp_webhook] evento="${rawEvent}" message_id="${messageId}" fromMe=false remoteJid="${remoteJid}" ação="ignorou: trava (agradecimento já respondido)"`,
      )
      return e.json(200, { status: 'ignored', reason: 'gratitude_already_replied' })
    }

    // Responder no máximo UMA VEZ com algo curto e depois não responder mais até haver pedido novo
    const gratitudeReply = `Por nada, ${primeiroNome}! Qualquer dúvida estamos à disposição.`
    const sendOk = enviarEvolutionTextoInline(rawTelefone, gratitudeReply, conversaRec)
    if (sendOk) {
      if (conversaRec) {
        conversaRec.set('etapa_atual', 'agradecimento_respondido')
        try {
          $app.save(conversaRec)
        } catch (_) {}
      }
      console.log(
        `[whatsapp_webhook] evento="${rawEvent}" message_id="${messageId}" fromMe=false remoteJid="${remoteJid}" ação="respondeu (agradecimento curto)"`,
      )
      return e.json(200, { status: 'success', action: 'gratitude_reply' })
    }
    return e.json(200, { status: 'error', reason: 'failed_to_send' })
  }

  // 3. ESTADO POR CONTATO:
  // Se já estiver confirmada e o cliente não pedir algo novo (reagendar, cancelar, alterar), NÃO reenviar a confirmação.
  const isNovoPedidoReuniao =
    /reagendar|cancelar|mudar|alterar|outro\s+hor[áa]rio|desmarcar|outra\s+data/i.test(normInput)

  if (etapaAtual === 'reuniao_confirmada' && !isNovoPedidoReuniao) {
    // Não reenviar a confirmação
    console.log(
      `[whatsapp_webhook] evento="${rawEvent}" message_id="${messageId}" fromMe=false remoteJid="${remoteJid}" ação="ignorou: trava (reunião já confirmada, sem novo pedido)"`,
    )
    return e.json(200, {
      status: 'ignored',
      reason: 'meeting_already_confirmed',
    })
  }

  // Se o cliente pediu reagendamento / alteração
  if (etapaAtual === 'reuniao_confirmada' && isNovoPedidoReuniao) {
    if (conversaRec) {
      conversaRec.set('etapa_atual', 'aguardando_data')
      try {
        $app.save(conversaRec)
      } catch (_) {}
    }
  }

  // DETECÇÃO DE DADOS DE REUNIÃO NO TEXTO
  // Extrair data: "hoje", "amanhã", "amanha", "segunda", "terça", ou dd/mm ou dd/mm/aaaa
  let detectedDateStr = ''
  let isToday = false
  if (/\bhoje\b/i.test(normInput)) {
    detectedDateStr = 'hoje'
    isToday = true
  } else if (/\bamanh[aã]\b/i.test(normInput)) {
    detectedDateStr = 'amanhã'
  } else {
    const dmyMatch = text.match(/\b(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?\b/)
    if (dmyMatch) {
      const d = dmyMatch[1].padStart(2, '0')
      const m = dmyMatch[2].padStart(2, '0')
      const y = dmyMatch[3] ? (dmyMatch[3].length === 2 ? '20' + dmyMatch[3] : dmyMatch[3]) : '2026'
      detectedDateStr = `${d}/${m}/${y}`
    }
  }

  // Extrair horário: "às 9 horas", "às 9h", "9:00", "09:30", "14h", "14 horas"
  let detectedHorario = ''
  const timeMatch = text.match(/\b(?:[àa]s\s*)?(\d{1,2})(?:[:hH](\d{2})|\s*h(?:oras?)?)?\b/i)
  if (timeMatch) {
    const h = parseInt(timeMatch[1], 10)
    if (h >= 7 && h <= 21) {
      const m = timeMatch[2] ? timeMatch[2] : '00'
      detectedHorario = `${String(h).padStart(2, '0')}:${m}`
    }
  }

  // Extrair assunto
  // Exemplo de texto: "Hoje, às 9 horas, entrega de documentos fiscais e ajuste do sistema"
  let detectedAssunto = ''
  // Remover a parte da data e do horário para isolar o assunto
  let subjectCand = text
    .replace(/\bhoje\b/gi, '')
    .replace(/\bamanh[aã]\b/gi, '')
    .replace(/\b(?:[àa]s\s*)?\d{1,2}(?:[:hH]\d{2}|\s*h(?:oras?)?)\b/gi, '')
    .replace(/^[,\s\-]+|[,\s\-]+$/g, '')
    .replace(
      /^(gostaria de marcar uma reuni[aã]o|quero marcar uma reuni[aã]o|preciso de uma reuni[aã]o|reuni[aã]o|sobre|para)\s*/gi,
      '',
    )
    .trim()

  if (subjectCand.length >= 4) {
    detectedAssunto = subjectCand
  }

  // Se o cliente só disse "Gostaria de marcar uma reunião" ou "Quero marcar reunião"
  const isPedidoGenericoReuniao =
    /^(gostaria de marcar uma reuni[aã]o|quero marcar uma reuni[aã]o|preciso de uma reuni[aã]o|vamos marcar uma reuni[aã]o|agendar uma reuni[aã]o|marcar reuni[aã]o)$/i.test(
      normInput,
    ) ||
    (!detectedDateStr && !detectedHorario && /reuni[aã]o|agendar|marcar/i.test(normInput))

  if (isPedidoGenericoReuniao && (!detectedDateStr || !detectedHorario)) {
    // TESTE DE ACEITE 1:
    // "Gostaria de marcar uma reunião" → 1 pergunta pedindo data, horário e assunto.
    const perguntaTexto = `Olá, ${primeiroNome}! Para agendarmos sua reunião, por favor informe a data desejada, o horário e o assunto principal.`
    const sent = enviarEvolutionTextoInline(rawTelefone, perguntaTexto, conversaRec)
    if (sent) {
      if (conversaRec) {
        conversaRec.set('etapa_atual', 'aguardando_data')
        try {
          $app.save(conversaRec)
        } catch (_) {}
      }
      console.log(
        `[whatsapp_webhook] evento="${rawEvent}" message_id="${messageId}" fromMe=false remoteJid="${remoteJid}" ação="respondeu (pediu data/horario/assunto)"`,
      )
      return e.json(200, { status: 'success', action: 'asked_schedule_details' })
    }
    return e.json(200, { status: 'error', reason: 'failed_to_send' })
  }

  // Se temos data e horário (ou vieram do texto atual, ou do estado da conversa)
  const finalDate = detectedDateStr || (conversaRec ? conversaRec.getString('data_reuniao') : '')
  const finalHorario = detectedHorario || (conversaRec ? conversaRec.getString('horario') : '')
  const finalAssunto =
    detectedAssunto || (conversaRec ? conversaRec.getString('assunto') : '') || 'Alinhamento geral'

  if (finalDate && finalHorario) {
    // 7. TEXTO FIXO DA CONFIRMAÇÃO:
    // "Perfeito, {primeiro_nome}! Sua reunião para {data_formatada} às {horario} sobre {assunto} está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes."
    // - Usar sempre o primeiro nome. Usar "hoje" se for o mesmo dia, senão dd/mm/aaaa. Sem saudações extras antes.
    let dataFormatada = finalDate
    if (isToday || finalDate.toLowerCase() === 'hoje') {
      dataFormatada = 'hoje'
    } else if (finalDate.toLowerCase() === 'amanhã' || finalDate.toLowerCase() === 'amanha') {
      dataFormatada = 'amanhã'
    }

    const confirmacaoTexto = `Perfeito, ${primeiroNome}! Sua reunião para ${dataFormatada} às ${finalHorario} sobre ${finalAssunto} está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes.`

    // Gravar reunião real na tabela appointments
    let apptId = ''
    try {
      const apptCol = $app.findCollectionByNameOrId('appointments')
      const apptRec = new Record(apptCol)
      apptRec.set('title', `Reunião: ${primeiroNome} - ${finalAssunto}`.slice(0, 200))
      apptRec.set(
        'description',
        `Agendamento via WhatsApp Evolution API.\nCliente: ${resolvedName}\nTelefone: ${rawTelefone}\nAssunto: ${finalAssunto}\nHorário Solicitado: ${dataFormatada} às ${finalHorario}\nStatus: Aguardando Confirmação.`,
      )

      // Calcular start_date e end_date válidos
      const nowD = new Date()
      let startD = new Date()
      if (dataFormatada === 'amanhã') {
        startD.setDate(startD.getDate() + 1)
      } else if (dataFormatada !== 'hoje') {
        const parts = dataFormatada.split(/[\/\-]/)
        if (parts.length >= 2) {
          const day = parseInt(parts[0], 10)
          const mon = parseInt(parts[1], 10) - 1
          const yr = parts[2] ? parseInt(parts[2], 10) : nowD.getFullYear()
          startD = new Date(yr, mon, day)
        }
      }

      const hParts = finalHorario.split(':')
      const hr = parseInt(hParts[0], 10) || 9
      const min = parseInt(hParts[1], 10) || 0
      startD.setHours(hr, min, 0, 0)

      apptRec.set('start_date', startD.toISOString())
      apptRec.set('end_date', new Date(startD.getTime() + 60 * 60 * 1000).toISOString())
      if (clientUser) apptRec.set('client_id', clientUser.id)
      apptRec.set('status', 'pendente')
      apptRec.set('pauta_origem', `WhatsApp (${rawTelefone}) / IA`)
      apptRec.set('pauta_gerada_ia', true)
      $app.save(apptRec)
      apptId = apptRec.id
    } catch (apptErr) {
      console.warn('[whatsapp_webhook] Erro ao gravar appointments:', apptErr)
    }

    // Enviar mensagem de confirmação fixa
    const sendOk = enviarEvolutionTextoInline(rawTelefone, confirmacaoTexto, conversaRec)
    if (sendOk) {
      if (conversaRec) {
        conversaRec.set('etapa_atual', 'reuniao_confirmada')
        conversaRec.set('data_reuniao', dataFormatada)
        conversaRec.set('horario', finalHorario)
        conversaRec.set('assunto', finalAssunto)
        conversaRec.set('confirmada_em', new Date().toISOString())
        if (apptId) conversaRec.set('appointment_id', apptId)
        try {
          $app.save(conversaRec)
        } catch (_) {}
      }
      console.log(
        `[whatsapp_webhook] evento="${rawEvent}" message_id="${messageId}" fromMe=false remoteJid="${remoteJid}" ação="respondeu (confirmação fixa)"`,
      )
      return e.json(200, {
        status: 'success',
        action: 'meeting_confirmed',
        appointment_id: apptId,
      })
    }
    return e.json(200, { status: 'error', reason: 'failed_to_send_confirmation' })
  }

  // Se faltou apenas data ou apenas horário
  if (!finalDate || !finalHorario) {
    const askMore = `Olá, ${primeiroNome}! Para confirmarmos a reunião sobre ${finalAssunto}, qual seria a melhor data e horário para você?`
    const sent = enviarEvolutionTextoInline(rawTelefone, askMore, conversaRec)
    if (sent) {
      if (conversaRec) {
        conversaRec.set('etapa_atual', 'aguardando_data')
        if (finalAssunto) conversaRec.set('assunto', finalAssunto)
        try {
          $app.save(conversaRec)
        } catch (_) {}
      }
      console.log(
        `[whatsapp_webhook] evento="${rawEvent}" message_id="${messageId}" fromMe=false remoteJid="${remoteJid}" ação="respondeu (pediu data/horario)"`,
      )
      return e.json(200, { status: 'success', action: 'asked_missing_datetime' })
    }
  }

  return e.json(200, { status: 'acknowledged' })
})
