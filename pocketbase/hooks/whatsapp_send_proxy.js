// Rota de envio de mensagem via WhatsApp (Camada de saída / serviço backend reutilizável)
// Suporta envio direto por phone ou client_id.
// Suporta texto, documentos, imagens, vídeos e áudios/mensagens de voz (Evolution API: sendText, sendMedia e sendWhatsAppAudio)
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

    const rawContent = (body.content || '').toString().trim()
    const mediaType = (body.media_type || '').toString().trim() // 'text', 'document', 'image', 'video', 'audio', 'voice'
    const mediaBase64 = (body.media_base64 || body.media || '').toString().trim()
    const mediaUrl = (body.media_url || '').toString().trim()
    const fileName = (body.file_name || body.media_name || '').toString().trim()
    const mimeType = (body.mimetype || body.media_mimetype || '').toString().trim()
    const mediaSize = Number(body.media_size) || 0

    const isMediaSend = Boolean(mediaType && mediaType !== 'text' && (mediaBase64 || mediaUrl))

    if (!rawContent && !isMediaSend) {
      return e.badRequestError('Conteúdo ou mídia é obrigatório')
    }

    // Se for mídia e content estiver em branco, criar um placeholder amigável
    let displayContent = rawContent
    if (!displayContent && isMediaSend) {
      if (fileName) {
        displayContent = fileName
      } else if (mediaType === 'voice') {
        displayContent = '[Mensagem de Voz]'
      } else if (mediaType === 'audio') {
        displayContent = '[Áudio]'
      } else if (mediaType === 'image') {
        displayContent = '[Imagem]'
      } else if (mediaType === 'video') {
        displayContent = '[Vídeo]'
      } else {
        displayContent = '[Documento]'
      }
    }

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

    // Função canônica para sanitizar telefone: remover caracteres especiais (), -, +, espaços
    // e garantir código do país 55 e DDD presentes (E.164 sem +)
    const sanitizePhoneDigits = (raw) => {
      if (!raw) return ''
      let digits = String(raw).replace(/\D/g, '')
      while (digits.startsWith('0')) {
        digits = digits.slice(1)
      }
      if (!digits) return ''
      if (digits.startsWith('55')) {
        if (digits.length === 12 || digits.length === 13) return digits
        if (digits.startsWith('5555') && (digits.length === 14 || digits.length === 15)) {
          return digits.slice(2)
        }
      }
      if (digits.length === 10 || digits.length === 11) {
        return '55' + digits
      }
      return digits
    }

    const cleanDigits = sanitizePhoneDigits(targetPhone)

    // A3: LIMITE DE ENVIO OUTBOUND POR CONTATO POR HORA (DEFAULT 10) E TRAVA DE REPETIÇÃO
    try {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString()

      // 1. Verificar volume outbound para o contato na última hora
      const hourlyOutbounds = $app.findRecordsByFilter(
        'whatsapp_messages',
        `phone = '${cleanDigits}' && direction = 'outbound' && created >= '${oneHourAgo}'`,
        '-created',
        50,
        0,
      )

      const MAX_OUTBOUND_PER_HOUR = 10
      if (hourlyOutbounds && hourlyOutbounds.length >= MAX_OUTBOUND_PER_HOUR) {
        // Bloquear envio e registrar em audit_logs
        try {
          const auditCol = $app.findCollectionByNameOrId('audit_logs')
          const aRec = new Record(auditCol)
          aRec.set('action', 'system_alert')
          aRec.set('entity_type', 'whatsapp_messages')
          aRec.set('author_name', 'Sistema')
          aRec.set('origin', 'system')
          aRec.set(
            'details',
            `Envio bloqueado para ${cleanDigits}: limite de ${MAX_OUTBOUND_PER_HOUR} mensagens outbound/hora excedido (${hourlyOutbounds.length} enviadas nos últimos 60 minutos).`,
          )
          $app.save(aRec)
        } catch (_) {}

        return e.json(429, {
          success: false,
          error: `Limite de segurança atingido: máximo de ${MAX_OUTBOUND_PER_HOUR} mensagens por hora para o contato ${cleanDigits}. Disparo bloqueado.`,
          status: 'erro',
        })
      }

      // 2. Trava de repetição do mesmo conteúdo em janela curta (5 minutos)
      if (rawContent && rawContent.length > 3) {
        const recentDuplicate = $app.findRecordsByFilter(
          'whatsapp_messages',
          `phone = '${cleanDigits}' && direction = 'outbound' && created >= '${fiveMinutesAgo}' && content = {:cnt}`,
          '-created',
          1,
          0,
          { cnt: rawContent.slice(0, 500) },
        )

        if (recentDuplicate && recentDuplicate.length > 0) {
          try {
            const auditCol = $app.findCollectionByNameOrId('audit_logs')
            const aRec = new Record(auditCol)
            aRec.set('action', 'system_alert')
            aRec.set('entity_type', 'whatsapp_messages')
            aRec.set('author_name', 'Sistema')
            aRec.set('origin', 'system')
            aRec.set(
              'details',
              `Envio repetido bloqueado para ${cleanDigits}: mensagem idêntica disparada nos últimos 5 minutos.`,
            )
            $app.save(aRec)
          } catch (_) {}

          return e.json(400, {
            success: false,
            error:
              'Mensagem com mesmo conteúdo já enviada a este contato nos últimos 5 minutos. Disparo bloqueado para evitar repetição.',
            status: 'erro',
          })
        }
      }
    } catch (limitErr) {
      console.warn('[whatsapp_send_proxy] Erro na validação de limites:', limitErr)
    }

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

    // Gravar o registro outbound em whatsapp_messages (truncado em 5000)
    let safeContent = String(displayContent || '').slice(0, 5000)
    const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
    const msgRecord = new Record(msgCol)
    if (clientId) msgRecord.set('client_id', clientId)
    msgRecord.set('phone', cleanDigits || targetPhone)
    msgRecord.set('contact_name', contactName || 'Destinatário WhatsApp')
    msgRecord.set('direction', 'outbound')
    msgRecord.set('content', safeContent)
    msgRecord.set('status', 'pending')
    msgRecord.set('sender_id', userId)
    msgRecord.set('priority', body.priority || 'media')
    msgRecord.set(
      'classification',
      body.classification || (clientId ? 'cliente_atual' : 'desconhecido'),
    )

    if (isMediaSend) {
      msgRecord.set('media_type', mediaType)
      if (fileName) msgRecord.set('media_name', fileName)
      if (mimeType) msgRecord.set('media_mimetype', mimeType)
      if (mediaSize > 0) msgRecord.set('media_size', mediaSize)
    }

    const metaPayload = {
      provider: provider,
      requested_at: new Date().toISOString(),
      is_media: isMediaSend,
      media_type: mediaType || 'text',
      file_name: fileName || null,
      mimetype: mimeType || null,
      size: mediaSize || null,
      caption: rawContent || null,
    }

    // Se houver mediaUrl pública ou se enviamos base64, salvar no meta para renderização
    if (mediaUrl) {
      metaPayload.media_url = mediaUrl
    } else if (mediaBase64 && mediaBase64.length < 5000000) {
      // Gravar data URI no meta para permitir reprodução e visualização offline/local
      const dataUri = mediaBase64.startsWith('data:')
        ? mediaBase64
        : `data:${mimeType || 'application/octet-stream'};base64,${mediaBase64}`
      metaPayload.media_data_uri = dataUri
    }

    msgRecord.set('meta', metaPayload)
    $app.save(msgRecord)

    // Se provider for "none" (estrutura pronta, conectar depois)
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
        media_type: mediaType || 'text',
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
        let metaBody = null
        if (!isMediaSend) {
          metaBody = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: cleanDigits,
            type: 'text',
            text: { preview_url: false, body: displayContent },
          }
        } else {
          // Meta Cloud API envio de mídia requer link público
          const mediaLink = mediaUrl || ''
          const cloudMediaType =
            mediaType === 'image'
              ? 'image'
              : mediaType === 'video'
                ? 'video'
                : mediaType === 'audio' || mediaType === 'voice'
                  ? 'audio'
                  : 'document'

          if (!mediaLink) {
            msgRecord.set('status', 'failed')
            $app.save(msgRecord)
            return e.json(400, {
              success: false,
              error: 'Meta Cloud API requer uma URL pública acessível para envio de mídias.',
              message_id: msgRecord.id,
              status: 'failed',
            })
          }

          metaBody = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: cleanDigits,
            type: cloudMediaType,
            [cloudMediaType]: {
              link: mediaLink,
              caption: rawContent || undefined,
              filename: fileName || undefined,
            },
          }
        }

        const res = $http.send({
          url: `https://graph.facebook.com/v19.0/${phoneId}/messages`,
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(metaBody),
          timeout: 25,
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

    // Provedor 2: Gateway próprio (Evolution API v1/v2 / Z-API / Baileys)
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
        let sendUrl = ''
        let payload = null

        if (!isMediaSend) {
          // Disparo de texto simples conforme especificação Evolution API:
          // Rota: POST /message/sendText/{instancia}
          // Header: apikey
          // Payload: { "number": "55XX9XXXXXXXX", "text": "Conteúdo da mensagem..." }
          sendUrl = baseUrl + '/message/sendText/' + encodeURIComponent(instanceName)
          payload = {
            number: cleanDigits,
            text: displayContent,
          }
        } else if (mediaType === 'voice') {
          // Envio como Voice Note (PTT / mensagem de voz gravada do WhatsApp)
          // Evolution API: POST /message/sendWhatsAppAudio/:instance
          // Aceita base64 puro ou data URI ou URL
          sendUrl = baseUrl + '/message/sendWhatsAppAudio/' + encodeURIComponent(instanceName)

          // Extrair base64 limpo caso tenha prefixo data:...
          let audioData = mediaBase64 || mediaUrl
          if (audioData.startsWith('data:')) {
            const commaIdx = audioData.indexOf(',')
            if (commaIdx !== -1) {
              audioData = audioData.slice(commaIdx + 1)
            }
          }

          payload = {
            number: cleanDigits,
            audio: audioData,
            audioMessage: {
              audio: audioData,
            },
            options: {
              delay: 100,
              presence: 'recording',
              encoding: true,
            },
          }
        } else {
          // Envio de Documento, Imagem, Vídeo ou Áudio (como arquivo)
          // Evolution API: POST /message/sendMedia/:instance
          sendUrl = baseUrl + '/message/sendMedia/' + encodeURIComponent(instanceName)

          let evoMediaType = 'document'
          if (mediaType === 'image') evoMediaType = 'image'
          else if (mediaType === 'video') evoMediaType = 'video'
          else if (mediaType === 'audio') evoMediaType = 'audio'

          let mediaPayload = mediaBase64 || mediaUrl
          if (mediaPayload.startsWith('data:')) {
            const commaIdx = mediaPayload.indexOf(',')
            if (commaIdx !== -1) {
              mediaPayload = mediaPayload.slice(commaIdx + 1)
            }
          }

          payload = {
            number: cleanDigits,
            mediatype: evoMediaType,
            mediaType: evoMediaType,
            mimetype: mimeType || 'application/octet-stream',
            caption: rawContent || '',
            media: mediaPayload,
            fileName: fileName || (mediaType === 'document' ? 'documento.pdf' : 'arquivo'),
            mediaMessage: {
              mediatype: evoMediaType,
              mimetype: mimeType || 'application/octet-stream',
              caption: rawContent || '',
              media: mediaPayload,
              fileName: fileName || 'arquivo',
            },
            options: {
              delay: 100,
              presence: 'composing',
            },
          }
        }

        console.log(
          '[whatsapp_send_proxy] Disparando para Gateway:',
          sendUrl,
          'Destino:',
          cleanDigits,
          'Tipo:',
          mediaType || 'text',
        )

        const res = $http.send({
          url: sendUrl,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: apiToken,
          },
          body: JSON.stringify(payload),
          timeout: 40, // 40s para permitir upload de mídias
        })

        const rawBody = (res.raw || '').toString()
        console.log(
          '[whatsapp_send_proxy] Resposta Gateway HTTP',
          res.statusCode,
          'Body:',
          rawBody.slice(0, 500),
        )

        if (res.statusCode >= 200 && res.statusCode < 300) {
          msgRecord.set('status', 'sent')
          const updatedMeta = Object.assign({}, metaPayload, {
            provider: 'gateway',
            sent_at: new Date().toISOString(),
            status_code: res.statusCode,
          })
          msgRecord.set('meta', updatedMeta)
          $app.save(msgRecord)
          return e.json(200, {
            success: true,
            message_id: msgRecord.id,
            status: 'sent',
            provider: 'gateway',
            media_type: mediaType || 'text',
          })
        }

        console.error(
          `[whatsapp_send_proxy] FALHA Gateway ao enviar para ${cleanDigits}: HTTP ${res.statusCode}. Resposta: ${rawBody.slice(0, 500)}`,
        )

        // Se deu erro ao tentar sendWhatsAppAudio (algumas instâncias não têm ffmpeg habilitado para encoding), tentar fallback via sendMedia com áudio
        if (mediaType === 'voice' && res.statusCode >= 400) {
          console.log(
            '[whatsapp_send_proxy] Tentando fallback para /message/sendMedia com áudio...',
          )
          try {
            const fallbackUrl = baseUrl + '/message/sendMedia/' + encodeURIComponent(instanceName)
            let audioData = mediaBase64 || mediaUrl
            if (audioData.startsWith('data:')) {
              const commaIdx = audioData.indexOf(',')
              if (commaIdx !== -1) audioData = audioData.slice(commaIdx + 1)
            }

            const fallbackPayload = {
              number: cleanDigits,
              mediatype: 'audio',
              mediaType: 'audio',
              mimetype: mimeType || 'audio/ogg',
              media: audioData,
              fileName: fileName || 'audio.ogg',
              options: { delay: 100 },
            }

            const fallbackRes = $http.send({
              url: fallbackUrl,
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: apiToken },
              body: JSON.stringify(fallbackPayload),
              timeout: 35,
            })

            if (fallbackRes.statusCode >= 200 && fallbackRes.statusCode < 300) {
              msgRecord.set('status', 'sent')
              msgRecord.set(
                'meta',
                Object.assign({}, metaPayload, {
                  provider: 'gateway',
                  sent_at: new Date().toISOString(),
                  fallback: 'sendMedia_audio',
                }),
              )
              $app.save(msgRecord)
              return e.json(200, {
                success: true,
                message_id: msgRecord.id,
                status: 'sent',
                provider: 'gateway',
                media_type: 'voice',
              })
            }
          } catch (fbErr) {
            console.log('[whatsapp_send_proxy] Fallback de áudio falhou:', fbErr)
          }
        }

        // Tratar erro do Gateway extraindo a mensagem real
        let detailedError = `HTTP ${res.statusCode}`
        let parsedEvoResponse = null
        try {
          parsedEvoResponse = res.json || JSON.parse(rawBody || '{}')
          if (
            parsedEvoResponse &&
            parsedEvoResponse.response &&
            parsedEvoResponse.response.message
          ) {
            const m = parsedEvoResponse.response.message
            if (Array.isArray(m)) {
              detailedError = m
                .map((it) => (typeof it === 'object' ? JSON.stringify(it) : String(it)))
                .join('; ')
            } else if (typeof m === 'object') {
              detailedError = JSON.stringify(m)
            } else {
              detailedError = String(m)
            }
          } else if (parsedEvoResponse && parsedEvoResponse.message) {
            const m = parsedEvoResponse.message
            detailedError = Array.isArray(m)
              ? m.join('; ')
              : typeof m === 'object'
                ? JSON.stringify(m)
                : String(m)
          } else if (parsedEvoResponse && parsedEvoResponse.error) {
            detailedError = String(parsedEvoResponse.error)
          }
        } catch (_) {
          if (rawBody && rawBody.length < 500) {
            detailedError = rawBody
          }
        }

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
          lowerErr.includes('exists":false') ||
          lowerErr.includes('number not exists') ||
          lowerErr.includes('invalid number')
        ) {
          userMessage = `O número de telefone informado (${cleanDigits}) não possui conta de WhatsApp ativa ou foi rejeitado pela Evolution API (${detailedError}).`
        }

        msgRecord.set('status', 'failed')
        msgRecord.set(
          'meta',
          Object.assign({}, metaPayload, {
            provider: 'gateway',
            failed_at: new Date().toISOString(),
            status_code: res.statusCode,
            gateway_error: detailedError,
          }),
        )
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
