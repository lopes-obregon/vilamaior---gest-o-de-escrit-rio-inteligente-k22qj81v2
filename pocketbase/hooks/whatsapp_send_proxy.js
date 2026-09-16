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

    const cleanDigits = targetPhone.replace(/\D/g, '')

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
        const sendUrl = apiUrl.replace(/\/+$/, '') + '/message/sendText/' + instanceName
        const res = $http.send({
          url: sendUrl,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: apiToken,
          },
          body: JSON.stringify({
            number: cleanDigits,
            textMessage: { text: content },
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
            provider: 'gateway',
          })
        } else {
          msgRecord.set('status', 'failed')
          $app.save(msgRecord)
          return e.json(400, {
            success: false,
            error: `Erro retornado pelo Gateway: HTTP ${res.statusCode}`,
            message_id: msgRecord.id,
            status: 'failed',
          })
        }
      } catch (err) {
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
