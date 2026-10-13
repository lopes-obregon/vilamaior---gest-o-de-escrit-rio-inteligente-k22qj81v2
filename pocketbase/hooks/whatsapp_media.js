// pocketbase/hooks/whatsapp_media.js
// Endpoint sob demanda para download e persistência de mídia recebida do WhatsApp via Evolution API.
// Rota: POST /api/custom/whatsapp/media-fetch
// Parâmetros: { message_id: string }
// Requer autenticação de funcionário/admin ($apis.requireAuth()).

routerAdd(
  'POST',
  '/backend/v1/whatsapp/media-fetch',
  (e) => {
    let body = {}
    try {
      body = e.requestInfo().body || {}
    } catch (_) {
      body = {}
    }

    const messageId = (body.message_id || '').toString().trim()
    if (!messageId) {
      return e.badRequestError('message_id é obrigatório')
    }

    let msgRecord = null
    try {
      msgRecord = $app.findRecordById('whatsapp_messages', messageId)
    } catch (findErr) {
      return e.notFoundError('Mensagem de WhatsApp não encontrada: ' + messageId)
    }

    // 1. Se a mensagem já possui mídia gravada no PocketBase (media_file) ou meta.media_data_uri
    const existingFile = msgRecord.getString('media_file') || ''
    let meta = {}
    try {
      meta = msgRecord.get('meta') || {}
    } catch (_) {}

    if (existingFile) {
      return e.json(200, {
        success: true,
        cached: true,
        media_type: msgRecord.getString('media_type') || 'image',
        media_name: msgRecord.getString('media_name') || '',
        media_mimetype: msgRecord.getString('media_mimetype') || '',
        media_size: msgRecord.getInt('media_size') || 0,
        media_file: existingFile,
        media_url: meta.media_url || null,
        media_data_uri: meta.media_data_uri || null,
      })
    }

    if (meta.media_data_uri) {
      return e.json(200, {
        success: true,
        cached: true,
        media_type: msgRecord.getString('media_type') || 'image',
        media_name: msgRecord.getString('media_name') || '',
        media_mimetype: msgRecord.getString('media_mimetype') || '',
        media_size: msgRecord.getInt('media_size') || 0,
        media_data_uri: meta.media_data_uri,
      })
    }

    // 2. Buscar configurações ativas do WhatsApp
    let waConfig = null
    try {
      const configs = $app.findRecordsByFilter(
        'whatsapp_config',
        'is_active = true',
        '-created',
        1,
        0,
      )
      if (configs && configs.length > 0) waConfig = configs[0]
    } catch (cfgErr) {
      console.warn('[whatsapp_media] Erro ao buscar config do WhatsApp:', cfgErr)
    }

    if (!waConfig) {
      return e.json(400, {
        success: false,
        error: 'Configuração do WhatsApp não encontrada ou inativa.',
      })
    }

    const provider = waConfig.getString('provider') || 'none'
    const apiUrl = waConfig.getString('api_url') || ''
    const apiToken = waConfig.getString('api_token') || ''
    const instanceName = waConfig.getString('instance_name') || ''

    if (provider !== 'gateway' || !apiUrl || !apiToken || !instanceName) {
      return e.json(400, {
        success: false,
        error: 'Gateway Evolution API não configurado ou credenciais incompletas.',
      })
    }

    // 3. Montar chave da mensagem na Evolution
    // O payload do gateway pode ter vindo em meta.gateway_payload ou meta.message_id
    const externalMsgId =
      (meta && meta.message_id) ||
      (meta && meta.gateway_payload && meta.gateway_payload.key && meta.gateway_payload.key.id) ||
      (meta && meta.gateway_payload && meta.gateway_payload.id) ||
      ''

    const remoteJid =
      (meta && meta.remote_jid) ||
      (meta &&
        meta.gateway_payload &&
        meta.gateway_payload.key &&
        meta.gateway_payload.key.remoteJid) ||
      (msgRecord.getString('phone') ? `${msgRecord.getString('phone')}@s.whatsapp.net` : '')

    const fromMe =
      meta && meta.from_me !== undefined
        ? Boolean(meta.from_me)
        : msgRecord.getString('direction') === 'outbound'

    if (!externalMsgId) {
      return e.json(404, {
        success: false,
        expired: true,
        error: 'ID externo da mensagem não encontrado nos metadados para buscar mídia.',
      })
    }

    // Estruturas de requisição aceitas pela Evolution API para getBase64FromMediaMessage
    const baseUrl = apiUrl.replace(/\/+$/, '')
    const base64Url = `${baseUrl}/chat/getBase64FromMediaMessage/${encodeURIComponent(instanceName)}`

    const requestVariations = [
      {
        message: {
          key: {
            id: externalMsgId,
            remoteJid: remoteJid,
            fromMe: fromMe,
          },
        },
        convertToMp4: false,
      },
      {
        message: {
          key: {
            id: externalMsgId,
          },
        },
        convertToMp4: false,
      },
      {
        key: {
          id: externalMsgId,
          remoteJid: remoteJid,
          fromMe: fromMe,
        },
      },
      {
        messageId: externalMsgId,
      },
    ]

    // Se o payload bruto do gateway possuir a mensagem completa, tentar incluí-la
    if (meta && meta.gateway_payload && meta.gateway_payload.message) {
      requestVariations.unshift({
        message: meta.gateway_payload,
        convertToMp4: false,
      })
    }

    let recoveredBase64 = ''
    let recoveredMimeType = ''
    let recoveredFileName = ''
    let lastError = ''

    for (let i = 0; i < requestVariations.length; i++) {
      const payload = requestVariations[i]
      try {
        console.log(
          '[whatsapp_media] Tentando getBase64FromMediaMessage variação',
          i + 1,
          'para msgId:',
          externalMsgId,
        )
        const res = $http.send({
          url: base64Url,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: apiToken,
          },
          body: JSON.stringify(payload),
          timeout: 30,
        })

        if (res.statusCode >= 200 && res.statusCode < 300) {
          let data = res.json
          if (!data) {
            try {
              data = JSON.parse((res.raw || '').toString() || '{}')
            } catch (_) {
              data = {}
            }
          }

          const b64 = data.base64 || data.data || data.media || ''
          if (b64 && typeof b64 === 'string' && b64.length > 20) {
            recoveredBase64 = b64
            recoveredMimeType = data.mimetype || data.mimeType || ''
            recoveredFileName = data.fileName || data.filename || ''
            break
          }
        } else {
          lastError = `HTTP ${res.statusCode}: ${(res.raw || '').toString().slice(0, 150)}`
        }
      } catch (reqErr) {
        lastError = (reqErr && reqErr.message) || String(reqErr)
        console.warn('[whatsapp_media] Exceção na variação', i + 1, reqErr)
      }
    }

    if (!recoveredBase64) {
      return e.json(404, {
        success: false,
        expired: true,
        error: 'Mídia não encontrada ou já expirada nos servidores do WhatsApp/Evolution API.',
        details: lastError,
      })
    }

    // Normalizar base64 e mimetype
    let rawBase64 = recoveredBase64
    if (rawBase64.startsWith('data:')) {
      const commaIdx = rawBase64.indexOf(',')
      if (commaIdx !== -1) {
        const header = rawBase64.slice(0, commaIdx)
        const matchMime = header.match(/^data:([^;]+)/)
        if (matchMime && !recoveredMimeType) {
          recoveredMimeType = matchMime[1]
        }
        rawBase64 = rawBase64.slice(commaIdx + 1)
      }
    }

    // Inferir mimetype se ausente
    if (!recoveredMimeType) {
      const currentType = msgRecord.getString('media_type') || ''
      if (currentType === 'image') recoveredMimeType = 'image/jpeg'
      else if (currentType === 'audio' || currentType === 'voice') recoveredMimeType = 'audio/ogg'
      else recoveredMimeType = 'application/octet-stream'
    }

    // Determinar media_type
    let detectedType = msgRecord.getString('media_type') || ''
    if (!detectedType) {
      if (recoveredMimeType.startsWith('image/')) detectedType = 'image'
      else if (recoveredMimeType.startsWith('audio/')) detectedType = 'audio'
      else if (recoveredMimeType.startsWith('video/')) detectedType = 'video'
      else detectedType = 'document'
    }

    // Calcular tamanho aproximado dos bytes a partir do base64
    const approxBytes = Math.floor((rawBase64.length * 3) / 4)

    // Nome do arquivo padrão se ausente
    if (!recoveredFileName) {
      const ext = recoveredMimeType.split('/')[1] || (detectedType === 'image' ? 'jpg' : 'bin')
      recoveredFileName = `whatsapp_${externalMsgId.slice(-8)}.${ext.replace(/[^a-z0-9]/gi, '')}`
    }

    const dataUri = `data:${recoveredMimeType};base64,${rawBase64}`

    // Persistir no PocketBase no registro da mensagem
    try {
      msgRecord.set('media_type', detectedType)
      msgRecord.set('media_mimetype', recoveredMimeType)
      msgRecord.set('media_name', recoveredFileName)
      msgRecord.set('media_size', approxBytes)

      const updatedMeta = Object.assign({}, meta, {
        media_data_uri: dataUri,
        media_fetched_at: new Date().toISOString(),
        media_recovered: true,
      })
      msgRecord.set('meta', updatedMeta)
      $app.save(msgRecord)
      console.log(
        '[whatsapp_media] Mídia salva com sucesso para mensagem:',
        messageId,
        'Tamanho approx:',
        approxBytes,
      )
    } catch (saveErr) {
      console.warn('[whatsapp_media] Erro ao persistir mídia no banco:', saveErr)
    }

    return e.json(200, {
      success: true,
      media_type: detectedType,
      media_name: recoveredFileName,
      media_mimetype: recoveredMimeType,
      media_size: approxBytes,
      media_data_uri: dataUri,
    })
  },
  $apis.requireAuth(),
)
