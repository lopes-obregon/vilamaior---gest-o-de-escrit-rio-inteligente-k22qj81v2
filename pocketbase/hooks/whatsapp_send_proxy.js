// Rota de envio de mensagem via WhatsApp (Camada de saída / serviço backend reutilizável)
// Suporta envio direto por phone ou client_id.
// Se provider for "none" (ou não configurado), apenas grava na coleção whatsapp_messages
// com status "pending" / "triada" sem acionar gateway externo (estrutura pronta, conectar depois).
// Se provider for "meta_cloud" ou "gateway", dispara externamente pela API escolhida.

routerAdd(
  'POST',
  '/backend/v1/whatsapp/send',
  (e) => {
    const body = e.requestInfo().body || {}
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('auth required')

    const content = (body.content || '').trim()
    if (!content) return e.badRequestError('content is required')

    let targetPhone = (body.phone || '').toString().trim()
    let clientId = body.client_id || ''
    let contactName = body.contact_name || ''

    if (clientId && !targetPhone) {
      try {
        const client = $app.findRecordById('users', clientId)
        targetPhone = client.getString('phone') || ''
        contactName = contactName || client.getString('name') || ''
      } catch (err) {
        return e.json(400, { error: 'Cliente não encontrado' })
      }
    }

    if (!targetPhone) {
      return e.badRequestError('Telefone de destino ou client_id com telefone é obrigatório')
    }

    // Normalizar telefone para formato padrão E.164 sem + (ex: 5567998552127)
    let rawDigits = targetPhone.replace(/\D/g, '')
    // Se começar com 0, remover (ex: 067998552127 -> 67998552127)
    while (rawDigits.startsWith('0')) {
      rawDigits = rawDigits.slice(1)
    }
    // Se já começar com 55 e tiver 12 ou 13 dígitos, é Brasil completo
    let normalizedPhone = rawDigits
    if (rawDigits.length === 10 || rawDigits.length === 11) {
      // DDD + número nacional -> prefixar com 55 (Brasil)
      normalizedPhone = '55' + rawDigits
    } else if (rawDigits.startsWith('55') && (rawDigits.length === 12 || rawDigits.length === 13)) {
      normalizedPhone = rawDigits
    } else if (rawDigits.startsWith('5555') && rawDigits.length >= 14) {
      // Eventual 55 duplicado acidental
      normalizedPhone = rawDigits.slice(2)
    }

    const cleanDigits = normalizedPhone

    // Se temos phone mas não temos client_id, tentar identificar
    if (!clientId) {
      try {
        const users = $app.findRecordsByFilter('users', '', '-created', 500, 0)
        for (let i = 0; i < users.length; i++) {
          const u = users[i]
          const uPhone = (u.getString('phone') || '').replace(/\D/g, '')
          if (
            uPhone &&
            (cleanDigits.endsWith(uPhone) ||
              uPhone.endsWith(cleanDigits) ||
              cleanDigits.includes(uPhone))
          ) {
            clientId = u.id
            if (!contactName) contactName = u.getString('name')
            break
          }
        }
      } catch (_) {}
    }

    // Buscar configuração ativa de WhatsApp
    let config = null
    try {
      const configs = $app.findRecordsByFilter(
        'whatsapp_config',
        'is_active = true',
        '-created',
        1,
        0,
      )
      if (configs.length > 0) {
        config = configs[0]
      } else {
        const anyConfigs = $app.findRecordsByFilter('whatsapp_config', '', '-created', 1, 0)
        if (anyConfigs.length > 0) config = anyConfigs[0]
      }
    } catch (_) {}

    const provider = (config && config.getString('provider')) || 'none'

    // Gravar o registro outbound em whatsapp_messages
    const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
    const msgRecord = new Record(msgCol)
    if (clientId) msgRecord.set('client_id', clientId)
    msgRecord.set('phone', cleanDigits || targetPhone)
    msgRecord.set('contact_name', contactName || 'Destinatário WhatsApp')
    msgRecord.set('direction', 'outbound')
    msgRecord.set('content', content)
    msgRecord.set('status', 'pending')
    msgRecord.set('sender_id', userId)
    msgRecord.set('priority', body.priority || 'media')
    msgRecord.set(
      'classification',
      body.classification || (clientId ? 'cliente_atual' : 'desconhecido'),
    )
    msgRecord.set('meta', {
      provider: provider,
      requested_at: new Date().toISOString(),
    })
    $app.save(msgRecord)

    // Se provider for "none" (padrão atual: estrutura pronta, conectar depois)
    if (provider === 'none') {
      msgRecord.set('status', 'pending')
      $app.save(msgRecord)

      return e.json(200, {
        success: true,
        message:
          'Mensagem gravada na fila com sucesso. Modo atual: "Estrutura pronta (conectar depois)" — nenhum disparo externo realizado.',
        message_id: msgRecord.id,
        status: 'pending',
        provider: 'none',
      })
    }

    // Provedor 1: Meta WhatsApp Cloud API
    if (provider === 'meta_cloud') {
      const phoneId = config.getString('phone_number_id')
      const token = config.getString('api_token')

      if (!phoneId || !token) {
        msgRecord.set('status', 'failed')
        $app.save(msgRecord)
        return e.json(400, {
          success: false,
          error:
            'Configuração da Meta WhatsApp Cloud API incompleta (Phone Number ID ou Token ausente)',
          message_id: msgRecord.id,
          status: 'failed',
        })
      }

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
            to: cleanDigits,
            type: 'text',
            text: { preview_url: false, body: content },
          }),
          timeout: 20,
        })

        if (res.statusCode >= 200 && res.statusCode < 300) {
          msgRecord.set('status', 'sent')
          $app.save(msgRecord)
          return e.json(200, {
            success: true,
            message_id: msgRecord.id,
            status: 'sent',
            provider: 'meta_cloud',
          })
        } else {
          msgRecord.set('status', 'failed')
          $app.save(msgRecord)
          return e.json(400, {
            success: false,
            error: `Erro retornado pela Meta API: HTTP ${res.statusCode}`,
            message_id: msgRecord.id,
            status: 'failed',
          })
        }
      } catch (err) {
        msgRecord.set('status', 'failed')
        $app.save(msgRecord)
        return e.json(500, {
          success: false,
          error: (err && err.message) || 'Erro ao conectar à Meta API',
          message_id: msgRecord.id,
          status: 'failed',
        })
      }
    }

    // Provedor 2: Gateway próprio (Evolution / Z-API / Baileys)
    if (provider === 'gateway') {
      const apiUrl = config.getString('api_url')
      const instanceName = config.getString('instance_name')
      const apiToken = config.getString('api_token')

      if (!apiUrl || !apiToken) {
        msgRecord.set('status', 'failed')
        $app.save(msgRecord)
        return e.json(400, {
          success: false,
          error: 'Configuração do Gateway próprio incompleta (URL ou Token ausente)',
          message_id: msgRecord.id,
          status: 'failed',
        })
      }

      try {
        const baseUrl = apiUrl.replace(/\/+$/, '')
        const sendUrl = baseUrl + '/message/sendText/' + encodeURIComponent(instanceName)

        // Payload compatível com Evolution API v2 (campo "text") e v1 ("textMessage")
        const payload = {
          number: cleanDigits,
          text: content,
          textMessage: { text: content },
        }

        console.log(
          '[whatsapp_send_proxy] Disparando para Gateway:',
          sendUrl,
          'Destino:',
          cleanDigits,
        )

        const res = $http.send({
          url: sendUrl,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: apiToken,
          },
          body: JSON.stringify(payload),
          timeout: 25,
        })

        const rawBody = (res.raw || '').toString()
        console.log('[whatsapp_send_proxy] Resposta Gateway HTTP', res.statusCode, 'Body:', rawBody)

        if (res.statusCode >= 200 && res.statusCode < 300) {
          msgRecord.set('status', 'sent')
          msgRecord.set('meta', {
            provider: 'gateway',
            sent_at: new Date().toISOString(),
            status_code: res.statusCode,
          })
          $app.save(msgRecord)
          return e.json(200, {
            success: true,
            message_id: msgRecord.id,
            status: 'sent',
            provider: 'gateway',
          })
        }

        // Tratar erro do Gateway extraindo a mensagem real
        let detailedError = `HTTP ${res.statusCode}`
        try {
          const parsed = res.json || JSON.parse(rawBody || '{}')
          // Evolution costuma retornar { response: { message: [...] } } ou { message: "..." } ou { error: "..." }
          if (parsed.response && parsed.response.message) {
            const m = parsed.response.message
            detailedError = Array.isArray(m) ? m.join('; ') : String(m)
          } else if (parsed.message) {
            const m = parsed.message
            detailedError = Array.isArray(m) ? m.join('; ') : String(m)
          } else if (parsed.error) {
            detailedError = String(parsed.error)
          }
        } catch (_) {
          if (rawBody && rawBody.length < 300) {
            detailedError = rawBody
          }
        }

        // Mapeamento amigável para mensagens conhecidas da Evolution
        const lowerErr = detailedError.toLowerCase()
        let userMessage = `Erro retornado pelo Gateway: ${detailedError}`

        if (
          lowerErr.includes('not connected') ||
          lowerErr.includes('connection is not open') ||
          lowerErr.includes('state: close') ||
          lowerErr.includes('state: connecting') ||
          lowerErr.includes('is not open') ||
          lowerErr.includes('disconnection') ||
          lowerErr.includes('qr')
        ) {
          userMessage =
            'A instância do WhatsApp está desconectada. Por favor, acesse o painel da sua Evolution API e escaneie o QR Code para conectar.'
        } else if (
          lowerErr.includes('instance') &&
          (lowerErr.includes('not found') || lowerErr.includes('does not exist'))
        ) {
          userMessage = `A instância "${instanceName}" não foi encontrada no servidor do Gateway. Verifique o nome da instância em Configurações > WhatsApp.`
        } else if (
          lowerErr.includes('unauthorized') ||
          res.statusCode === 401 ||
          res.statusCode === 403
        ) {
          userMessage =
            'Chave de API (apikey) do Gateway inválida ou não autorizada. Verifique suas credenciais em Configurações > WhatsApp.'
        } else if (
          lowerErr.includes('exists: false') ||
          lowerErr.includes('number not exists') ||
          lowerErr.includes('invalid number')
        ) {
          userMessage = `O número de telefone informado (${cleanDigits}) é inválido ou não possui conta de WhatsApp ativa.`
        }

        msgRecord.set('status', 'failed')
        msgRecord.set('meta', {
          provider: 'gateway',
          failed_at: new Date().toISOString(),
          status_code: res.statusCode,
          gateway_error: detailedError,
        })
        $app.save(msgRecord)

        return e.json(400, {
          success: false,
          error: userMessage,
          gateway_raw_error: detailedError,
          gateway_status: res.statusCode,
          message_id: msgRecord.id,
          status: 'failed',
        })
      } catch (err) {
        console.log('[whatsapp_send_proxy] Exceção de conexão com Gateway:', err)
        msgRecord.set('status', 'failed')
        $app.save(msgRecord)
        return e.json(500, {
          success: false,
          error: (err && err.message) || 'Erro de conexão com o Gateway próprio',
          message_id: msgRecord.id,
          status: 'failed',
        })
      }
    }

    return e.json(200, {
      success: true,
      message_id: msgRecord.id,
      status: 'pending',
    })
  },
  $apis.requireAuth(),
)
