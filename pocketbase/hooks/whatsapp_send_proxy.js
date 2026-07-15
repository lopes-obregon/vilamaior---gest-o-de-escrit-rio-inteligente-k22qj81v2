routerAdd(
  'POST',
  '/backend/v1/whatsapp/send',
  (e) => {
    const body = e.requestInfo().body || {}
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('auth required')
    if (!body.client_id) return e.badRequestError('client_id is required')
    if (!body.content || !body.content.trim()) return e.badRequestError('content is required')

    let config
    try {
      const configs = $app.findRecordsByFilter(
        'whatsapp_config',
        'is_active = true',
        '-created',
        1,
        0,
      )
      if (configs.length === 0) {
        return e.json(400, { error: 'WhatsApp não configurado. Defina a configuração ativa.' })
      }
      config = configs[0]
    } catch (err) {
      return e.json(500, { error: 'Erro ao buscar configuração do WhatsApp' })
    }

    let clientPhone
    try {
      const client = $app.findRecordById('users', body.client_id)
      clientPhone = client.getString('phone')
    } catch (err) {
      return e.json(400, { error: 'Cliente não encontrado' })
    }

    if (!clientPhone) {
      return e.badRequestError('Cliente não possui telefone cadastrado')
    }

    const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
    const msgRecord = new Record(msgCol)
    msgRecord.set('client_id', body.client_id)
    msgRecord.set('content', body.content)
    msgRecord.set('status', 'pending')
    msgRecord.set('sender_id', userId)
    $app.save(msgRecord)

    const apiUrl = config.getString('api_url')
    const instanceName = config.getString('instance_name')
    const apiToken = config.getString('api_token')

    let sent = false
    let errorMsg = ''

    if (!apiUrl || !apiToken) {
      errorMsg = 'Configuração incompleta (URL ou token ausente)'
    } else {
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
            number: clientPhone,
            textMessage: { text: body.content },
          }),
          timeout: 30,
        })

        if (res.statusCode >= 200 && res.statusCode < 300) {
          sent = true
        } else {
          errorMsg = 'HTTP ' + res.statusCode
        }
      } catch (err) {
        errorMsg = (err && err.message) || 'Erro de conexão com a API'
      }
    }

    msgRecord.set('status', sent ? 'sent' : 'failed')
    $app.save(msgRecord)

    if (sent) {
      return e.json(200, {
        success: true,
        message_id: msgRecord.id,
        status: 'sent',
      })
    } else {
      return e.json(400, {
        success: false,
        error: 'Falha ao enviar mensagem: ' + errorMsg,
        message_id: msgRecord.id,
        status: 'failed',
      })
    }
  },
  $apis.requireAuth(),
)
