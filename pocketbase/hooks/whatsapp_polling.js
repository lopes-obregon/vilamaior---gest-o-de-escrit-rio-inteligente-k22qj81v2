// Hook e Cron Backend de Polling Ativo da Evolution API (Resiliência contra falhas de Webhook)
// ATENÇÃO: Conforme diretrizes do PocketBase JSVM, nenhuma função/variável top-level pode ser referenciada dentro de callbacks routerAdd/cronAdd. Toda a lógica deve ser contida inline dentro de cada handler.

// 1. Rota HTTP sob demanda para o frontend executar polling: POST /backend/v1/whatsapp/poll
routerAdd(
  'POST',
  '/backend/v1/whatsapp/poll',
  (e) => {
    try {
      const userId = e.auth && e.auth.id
      if (!userId) return e.unauthorizedError('auth required')

      const result = {
        trigger: 'manual_trigger',
        executed_at: new Date().toISOString(),
        success: false,
        synced_conversations: 0,
        imported_messages: 0,
        duplicates_skipped: 0,
        errors_count: 0,
        auto_replies_sent: 0,
        message: '',
      }

      let config = null
      try {
        const activeConfigs = $app.findRecordsByFilter(
          'whatsapp_config',
          'is_active = true',
          '-created',
          1,
          0,
        )
        if (activeConfigs && activeConfigs.length > 0) {
          config = activeConfigs[0]
        } else {
          const anyConfigs = $app.findRecordsByFilter('whatsapp_config', '', '-created', 1, 0)
          if (anyConfigs && anyConfigs.length > 0) config = anyConfigs[0]
        }
      } catch (cfgErr) {
        console.warn('[whatsapp_poll] Erro ao buscar whatsapp_config:', cfgErr)
      }

      if (!config) {
        result.message = 'Configuração do WhatsApp não encontrada.'
        return e.json(200, result)
      }

      const provider = config.getString('provider') || 'none'
      if (provider !== 'gateway') {
        result.message = `Polling desativado: provedor configurado é '${provider}' (requer gateway/Evolution API).`
        return e.json(200, result)
      }

      const apiUrl = (config.getString('api_url') || '').trim()
      const instanceName = (config.getString('instance_name') || '').trim()
      const apiToken = (config.getString('api_token') || '').trim()

      if (!apiUrl || !instanceName || !apiToken) {
        result.message =
          'Credenciais da Evolution API incompletas (URL, instância ou API Key ausente).'
        result.errors_count = 1
        return e.json(200, result)
      }

      const baseUrl = apiUrl.replace(/\/+$/, '')
      const headers = {
        'Content-Type': 'application/json',
        apikey: apiToken,
        'User-Agent': 'Vilamaior-WhatsApp-Polling/2.0',
      }

      // Mapeamento rápido de usuários/clientes
      const clientMap = []
      try {
        const users = $app.findRecordsByFilter('users', '', '-created', 1000, 0)
        for (let i = 0; i < users.length; i++) {
          const u = users[i]
          const rawP = (u.getString('phone') || '').replace(/\D/g, '')
          if (rawP) {
            clientMap.push({
              id: u.id,
              name: u.getString('name') || '',
              phoneDigits: rawP,
            })
          }
        }
      } catch (uErr) {
        console.warn('[whatsapp_poll] Erro ao carregar usuários:', uErr)
      }

      const normalizeBrPhone = (raw) => {
        if (!raw) return ''
        let digits = String(raw).replace(/\D/g, '')
        if (!digits) return ''
        if (digits.startsWith('55') && digits.length >= 12) {
          digits = digits.slice(2)
        }
        if (digits.length === 11) return digits
        if (digits.length === 10) {
          const ddd = digits.slice(0, 2)
          const rest = digits.slice(2)
          return `${ddd}9${rest}`
        }
        return digits
      }

      const findClient = (rawDigits) => {
        if (!rawDigits) return null
        const normInput = normalizeBrPhone(rawDigits)
        const plainDigits = String(rawDigits).replace(/\D/g, '')
        for (let i = 0; i < clientMap.length; i++) {
          const c = clientMap[i]
          if (!c.phoneDigits) continue
          const normClient = normalizeBrPhone(c.phoneDigits)
          if (normInput && normClient && normInput.length >= 10 && normInput === normClient) {
            return c
          }
          if (plainDigits && c.phoneDigits && plainDigits === c.phoneDigits) {
            return c
          }
          if (normInput.length >= 10 && normClient.length >= 10) {
            if (normInput.slice(-10) === normClient.slice(-10)) {
              return c
            }
          }
        }
        return null
      }

      // Banco de chaves existentes para deduplicação instantânea
      const existingKeys = {}
      try {
        const existingRecords = $app.findRecordsByFilter(
          'whatsapp_messages',
          '',
          '-created',
          2500,
          0,
        )
        for (let i = 0; i < existingRecords.length; i++) {
          const r = existingRecords[i]
          const p = (r.getString('phone') || '').replace(/\D/g, '')
          const c = (r.getString('content') || '').trim()
          const d = r.getString('direction') || ''
          const cr = (r.getString('created') || '').slice(0, 16)
          const mt = (r.getString('message_time') || '').slice(0, 16)
          const crIso = r.getString('created') || ''
          const mtIso = r.getString('message_time') || ''
          if (p && c) {
            existingKeys[`${p}__${d}__${c.slice(0, 80)}__${cr}`] = true
            if (mt) {
              existingKeys[`${p}__${d}__${c.slice(0, 80)}__${mt}`] = true
            }
            if (crIso) {
              existingKeys[`${p}__${d}__${c.slice(0, 80)}__${crIso}`] = true
            }
            if (mtIso) {
              existingKeys[`${p}__${d}__${c.slice(0, 80)}__${mtIso}`] = true
            }
            // W1: chave por DIA — a varredura regravava mensagens 10–13x quando
            // created/message_time chegavam diferentes no mesmo dia.
            existingKeys[`${p}__${d}__${c.slice(0, 80)}__dia_${cr.slice(0, 10)}`] = true
            if (mt) {
              existingKeys[`${p}__${d}__${c.slice(0, 80)}__dia_${mt.slice(0, 10)}`] = true
            }
          }
          try {
            const meta = r.get('meta') || {}
            if (meta && meta.message_id) {
              existingKeys[`id_${meta.message_id}`] = true
            }
          } catch (_) {}
        }
      } catch (existErr) {
        console.warn('[whatsapp_poll] Erro ao ler mensagens existentes:', existErr)
      }

      const candidateUrls = [
        `${baseUrl}/chat/findMessages/${encodeURIComponent(instanceName)}`,
        `${baseUrl}/message/findMessages/${encodeURIComponent(instanceName)}`,
      ]

      let remoteMessages = []
      for (let ci = 0; ci < candidateUrls.length; ci++) {
        const epUrl = candidateUrls[ci]
        try {
          const res = $http.send({
            url: epUrl,
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ take: 100, limit: 100, page: 1 }),
            timeout: 20,
          })
          if (res.statusCode >= 200 && res.statusCode < 300) {
            let parsed = res.json
            if (!parsed) {
              try {
                parsed = JSON.parse((res.raw || '').toString() || '[]')
              } catch (_) {
                parsed = []
              }
            }
            let list = []
            if (Array.isArray(parsed)) list = parsed
            else if (parsed && typeof parsed === 'object') {
              list =
                parsed.messages?.records ||
                parsed.messages ||
                parsed.records ||
                parsed.data ||
                parsed.result ||
                []
            }
            if (Array.isArray(list) && list.length > 0) {
              remoteMessages = list
              break
            }
          }
        } catch (epErr) {
          console.warn(`[whatsapp_poll] Exceção ao consultar ${epUrl}:`, epErr)
        }
      }

      if (remoteMessages.length === 0) {
        try {
          const chatsRes = $http.send({
            url: `${baseUrl}/chat/findChats/${encodeURIComponent(instanceName)}`,
            method: 'POST',
            headers: headers,
            body: '{}',
            timeout: 15,
          })
          if (chatsRes.statusCode >= 200 && chatsRes.statusCode < 300) {
            let chats = chatsRes.json || []
            if (!Array.isArray(chats) && chats && typeof chats === 'object') {
              chats = chats.chats || chats.data || chats.records || []
            }
            if (Array.isArray(chats)) {
              for (let chi = 0; chi < Math.min(chats.length, 30); chi++) {
                const ch = chats[chi]
                if (ch && (ch.lastMessage || ch.message)) {
                  remoteMessages.push(ch.lastMessage || ch.message)
                }
              }
            }
          }
        } catch (chErr) {
          console.warn('[whatsapp_poll] Fallback findChats falhou:', chErr)
        }
      }

      // Configuração de remetente / escritório para detecção de fromMe
      const officeSenderNumber = (config.getString('sender_number') || '').replace(/\D/g, '')

      // Lista de respostas conhecidas / padrões do bot / IA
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

      // Função tolerante para extrair messageId de múltiplos níveis do payload
      const extractMessageId = (rawMsg) => {
        if (!rawMsg || typeof rawMsg !== 'object') return ''
        const k = rawMsg.key || {}
        const cand =
          rawMsg.id ||
          k.id ||
          rawMsg.messageId ||
          rawMsg.message_id ||
          k.messageId ||
          k.message_id ||
          (rawMsg.meta && rawMsg.meta.message_id) ||
          ''
        return String(cand || '').trim()
      }

      // Função tolerante para detecção de fromMe profundo
      const extractFromMeDeep = (rawMsg, senderOfficeDigits) => {
        if (!rawMsg || typeof rawMsg !== 'object') return false
        const k = rawMsg.key || {}
        if (k.fromMe === true || k.fromMe === 'true' || k.fromMe === 1) return true
        if (rawMsg.fromMe === true || rawMsg.fromMe === 'true' || rawMsg.fromMe === 1) return true
        if (rawMsg.from_me === true || rawMsg.from_me === 'true' || rawMsg.from_me === 1)
          return true

        // Se o remetente bater com o número oficial do escritório
        if (senderOfficeDigits && senderOfficeDigits.length >= 8) {
          const pJid = (k.participant || rawMsg.participant || '').toString().replace(/\D/g, '')
          if (
            pJid &&
            (pJid === senderOfficeDigits || pJid.endsWith(senderOfficeDigits.slice(-8)))
          ) {
            return true
          }
        }
        return false
      }

      const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
      let importedCount = 0
      let duplicatesCount = 0
      const newlyImportedInbounds = []

      for (let mi = 0; mi < remoteMessages.length; mi++) {
        const m = remoteMessages[mi]
        if (!m || typeof m !== 'object') continue

        const key = m.key || {}
        let fromMe = extractFromMeDeep(m, officeSenderNumber)
        const msgId = extractMessageId(m)
        const remoteJid = (key.remoteJid || m.remoteJid || '').toString().trim()

        if (!remoteJid || remoteJid.includes('@g.us') || remoteJid.includes('@broadcast')) {
          continue
        }

        // Se remoteJid for @lid, não é um número de telefone roteável para envio via WhatsApp!
        const isLidRemote = remoteJid.includes('@lid')
        let realPhoneDigits = ''

        const participantJid = (key.participant || m.participant || '').toString()
        if (participantJid && !participantJid.includes('@lid')) {
          realPhoneDigits = participantJid.replace(/@.*$/, '').replace(/\D/g, '')
        }
        if (!realPhoneDigits && !isLidRemote) {
          realPhoneDigits = remoteJid.replace(/@.*$/, '').replace(/\D/g, '')
        }

        // Se ainda não temos número roteável ou for LID puro, verificar se o payload traz jid com s.whatsapp.net
        if (!realPhoneDigits || realPhoneDigits.length > 13) {
          const rawJsonStr = JSON.stringify(m)
          const netMatches = rawJsonStr.match(/(\d{10,13})@s\.whatsapp\.net/g)
          if (netMatches && netMatches.length > 0) {
            for (let nmi = 0; nmi < netMatches.length; nmi++) {
              const cand = netMatches[nmi].replace(/@.*$/, '').replace(/\D/g, '')
              if (cand && (cand.startsWith('55') || cand.length === 10 || cand.length === 11)) {
                realPhoneDigits = cand
                break
              }
            }
          }
        }

        if (isLidRemote && (!realPhoneDigits || realPhoneDigits.length > 13)) {
          // Ignorar LID interno pois a Evolution API recusa com 400 exists:false
          continue
        }

        let cleanDigits = String(realPhoneDigits || '').replace(/\D/g, '')
        while (cleanDigits.startsWith('0')) cleanDigits = cleanDigits.slice(1)
        if (cleanDigits.startsWith('55')) {
          if (cleanDigits.startsWith('5555') && cleanDigits.length >= 14)
            cleanDigits = cleanDigits.slice(2)
        } else if (cleanDigits.length === 10 || cleanDigits.length === 11) {
          cleanDigits = '55' + cleanDigits
        }
        const phoneDigits = cleanDigits
        if (!phoneDigits || phoneDigits.length < 10) continue

        let text = ''
        let mediaType = ''
        let mediaName = ''
        let mimetype = ''
        const msgObj = m.message || m

        if (typeof msgObj === 'string') text = msgObj
        else if (msgObj.conversation) text = msgObj.conversation
        else if (msgObj.extendedTextMessage?.text) text = msgObj.extendedTextMessage.text
        else if (msgObj.imageMessage) {
          mediaType = 'image'
          text = msgObj.imageMessage.caption || '[Imagem]'
          mimetype = msgObj.imageMessage.mimetype || 'image/jpeg'
        } else if (msgObj.documentMessage) {
          mediaType = 'document'
          mediaName = msgObj.documentMessage.fileName || ''
          mimetype = msgObj.documentMessage.mimetype || 'application/pdf'
          text = msgObj.documentMessage.caption || msgObj.documentMessage.fileName || '[Documento]'
        } else if (msgObj.audioMessage) {
          mediaType = 'audio'
          mimetype = msgObj.audioMessage.mimetype || 'audio/ogg'
          text = '[Mensagem de Voz/Áudio]'
        } else if (msgObj.videoMessage) {
          mediaType = 'video'
          mimetype = msgObj.videoMessage.mimetype || 'video/mp4'
          text = msgObj.videoMessage.caption || '[Vídeo]'
        } else if (msgObj.buttonsResponseMessage?.selectedDisplayText) {
          text = msgObj.buttonsResponseMessage.selectedDisplayText
        } else if (msgObj.listResponseMessage?.title) {
          text = msgObj.listResponseMessage.title
        } else if (m.text) {
          text = m.text
        } else if (m.content) {
          text = m.content
        }

        text = (text || '').trim()
        if (!text && !mediaType) continue

        // 3. REFORÇO DE fromMe: se o texto for resposta padrão conhecida do bot, tratar como OUTBOUND!
        if (!fromMe && isKnownBotText(text)) {
          fromMe = true
          console.log(
            `[whatsapp_poll] Mensagem com texto reconhecido de bot classificada forçadamente como OUTBOUND para ${phoneDigits}: "${text.slice(0, 40)}"`,
          )
        }

        let createdIso = new Date().toISOString()
        const ts = m.messageTimestamp || m.timestamp || (key && key.timestamp)
        if (ts) {
          const numTs = Number(ts)
          if (!isNaN(numTs)) {
            const ms = numTs < 1e11 ? numTs * 1000 : numTs
            const d = new Date(ms)
            if (!isNaN(d.getTime())) createdIso = d.toISOString()
          }
        }

        const direction = fromMe ? 'outbound' : 'inbound'
        // W1 (mesma causa raiz do cron): createdIso usa 'T' e o banco devolve
        // espaço — sem normalizar, dupKey1/dupKey2 nunca batiam e a varredura
        // HTTP regravava as mensagens. Normaliza 'T' -> ' ' + chave por dia.
        const isoDb = (s) => String(s || '').replace('T', ' ')
        const dateKey = isoDb(createdIso).slice(0, 16)
        const dupKey1 = `${phoneDigits}__${direction}__${text.slice(0, 80)}__${dateKey}`
        const dupKey2 = `${phoneDigits}__${direction}__${text.slice(0, 80)}__${isoDb(createdIso)}`
        const dupKeyDay = `${phoneDigits}__${direction}__${text.slice(0, 80)}__dia_${isoDb(createdIso).slice(0, 10)}`
        const dupKeyId = msgId ? `id_${msgId}` : ''

        if (
          (dupKeyId && existingKeys[dupKeyId]) ||
          existingKeys[dupKey2] ||
          existingKeys[dupKey1] ||
          existingKeys[dupKeyDay]
        ) {
          duplicatesCount++
          continue
        }

        // DEDUPLICAÇÃO VIA processed_messages PARA TODAS AS MENSAGENS (INBOUND E OUTBOUND)
        if (msgId) {
          try {
            const pmCol = $app.findCollectionByNameOrId('processed_messages')
            const pmExists = $app.findRecordsByFilter(
              'processed_messages',
              `message_id = '${msgId}'`,
              '',
              1,
              0,
            )
            if (pmExists && pmExists.length > 0) {
              duplicatesCount++
              existingKeys[dupKeyId] = true
              continue
            }
            const pmRec = new Record(pmCol)
            pmRec.set('message_id', msgId)
            pmRec.set('remote_jid', remoteJid || phoneDigits)
            pmRec.set('event', 'polling_import_' + direction)
            pmRec.set('processed_at', new Date().toISOString())
            $app.save(pmRec)
          } catch (_) {
            // Em caso de chave única violada em processed_messages, ignorar como duplicada
            duplicatesCount++
            existingKeys[dupKeyId] = true
            continue
          }
        }

        // 1. GUARD DE ECO:
        // Verificar se já existe mensagem no banco com o MESMO conteúdo (ou conteúdo equivalente normalizado)
        // e mesma direção (outbound/bot) para o MESMO contato, criada nos últimos ~10 minutos.
        // Se existir, NÃO gravar como nova mensagem do cliente e NÃO disparar resposta — pular (é eco).
        let isEchoDetected = false
        try {
          const normIncomingContent = text
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^\w\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()

          const recentSamePhoneMsgs = $app.findRecordsByFilter(
            'whatsapp_messages',
            `phone = '${phoneDigits}' || phone ~ '${phoneDigits.slice(-8)}'`,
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

            // Eco Caso A: a mensagem que chegou tem mesmo conteúdo de uma mensagem outbound recente do bot
            if (rDir === 'outbound' && normIncomingContent && rNorm === normIncomingContent) {
              isEchoDetected = true
              console.log(
                `[whatsapp_poll] GUARD DE ECO ATIVADO: mensagem recebida para ${phoneDigits} é eco idêntico de outbound recente ("${text.slice(0, 40)}"). Ignorando.`,
              )
              break
            }

            // Eco Caso B: a mesma mensagem já foi gravada nos últimos 10 minutos (mesmo conteúdo e mesma direção)
            if (rDir === direction && normIncomingContent && rNorm === normIncomingContent) {
              isEchoDetected = true
              console.log(
                `[whatsapp_poll] GUARD DE ECO ATIVADO: conteúdo já registrado na base nos últimos 10min para ${phoneDigits}. Ignorando.`,
              )
              break
            }

            // Eco Caso C: messageId idêntico nos metadados
            if (msgId) {
              const rMeta = rMsg.get('meta') || {}
              if (rMeta.message_id && String(rMeta.message_id) === msgId) {
                isEchoDetected = true
                console.log(
                  `[whatsapp_poll] GUARD DE ECO ATIVADO: messageId ${msgId} já existente para ${phoneDigits}. Ignorando.`,
                )
                break
              }
            }
          }
        } catch (echoErr) {
          console.warn('[whatsapp_poll] Erro na checagem de eco:', echoErr)
        }

        if (isEchoDetected) {
          if (dupKeyId) existingKeys[dupKeyId] = true
          existingKeys[dupKey1] = true
          existingKeys[dupKey2] = true
          duplicatesCount++
          continue
        }

        const matchedClient = findClient(phoneDigits)
        const clientId = matchedClient ? matchedClient.id : ''

        const rawPushName = (m.pushName || '').toString().trim()
        const isValidPush =
          rawPushName &&
          rawPushName.toLowerCase() !== 'você' &&
          rawPushName.toLowerCase() !== 'voce' &&
          rawPushName.toLowerCase() !== 'interlocutor whatsapp'

        const resolvedContactName =
          (matchedClient && matchedClient.name) || (isValidPush ? rawPushName : '') || phoneDigits

        try {
          let content = String(text || '').slice(0, 5000)
          const rec = new Record(msgCol)
          if (clientId) rec.set('client_id', clientId)
          rec.set('phone', phoneDigits)
          rec.set('contact_name', resolvedContactName)
          rec.set('direction', direction)
          rec.set('content', content)
          rec.set('classification', clientId ? 'cliente_atual' : 'desconhecido')
          rec.set('priority', 'media')
          rec.set('status', fromMe ? 'sent' : 'recebida')

          if (mediaType) rec.set('media_type', mediaType)
          if (mediaName) rec.set('media_name', mediaName)
          if (mimetype) rec.set('media_mimetype', mimetype)

          // Timestamp real da mensagem do WhatsApp para ordenação cronológica precisa
          if (createdIso) {
            rec.set('message_time', createdIso)
          }

          // Controle de Status (Não Lidas): qualquer nova mensagem recebida DEVE ser não lida
          const isUnread = !fromMe
          rec.set('read', !isUnread)

          rec.set('meta', {
            origin: 'evolution_polling',
            message_id: msgId,
            remote_jid: remoteJid,
            from_me: fromMe,
            push_name: isValidPush ? rawPushName : null,
            polled_at: new Date().toISOString(),
            original_timestamp: createdIso,
            gateway_payload: m,
          })

          $app.save(rec)

          if (dupKeyId) existingKeys[dupKeyId] = true
          existingKeys[dupKey1] = true
          existingKeys[dupKey2] = true
          importedCount++

          if (!fromMe) {
            newlyImportedInbounds.push({
              record: rec,
              phone: phoneDigits,
              contactName: resolvedContactName,
              clientId: clientId,
              content: content,
              createdIso: createdIso,
            })
          }
        } catch (saveErr) {
          console.warn(
            `[whatsapp_poll] Erro ao gravar mensagem individual (msgId=${msgId || 'sem_id'}, telefone=${phoneDigits}, motivo=${(saveErr && saveErr.message) || String(saveErr)}):`,
            saveErr,
          )
          // Registrar chave para não travar os ciclos seguintes nem reprocessar infinitamente
          if (dupKeyId) existingKeys[dupKeyId] = true
          existingKeys[dupKey1] = true
          existingKeys[dupKey2] = true
          result.errors_count++
          continue
        }
      }

      result.imported_messages = importedCount
      result.duplicates_skipped = duplicatesCount

      // Atualizar config com registro do último polling
      try {
        config.set('polling_last_run', new Date().toISOString())
        config.set(
          'polling_last_status',
          `Sucesso: ${importedCount} importadas, ${duplicatesCount} ignoradas (${result.trigger})`,
        )
        $app.save(config)
      } catch (updErr) {
        console.warn('[whatsapp_poll] Erro ao gravar status na config:', updErr)
      }

      // SPEC DO USUÁRIO ITEM 6: UMA ÚNICA FONTE DE RESPOSTA
      // O webhook oficial /backend/v1/whatsapp/webhook é a ÚNICA fonte de respostas automáticas.
      // O polling manual/rota HTTP apenas sincroniza mensagens na base, sem disparar respostas duplicadas.
      let autoReplyEnabled = false // DESATIVADO NO POLLING CONFORME ITEM 6 DA SPEC

      if (false && autoReplyEnabled && newlyImportedInbounds.length > 0) {
        let defaultAdminId = ''
        try {
          const admins = $app.findRecordsByFilter('users', "role = 'admin'", 'created', 1, 0)
          if (admins && admins.length > 0) defaultAdminId = admins[0].id
        } catch (_) {}

        const byPhone = {}
        for (let ni = 0; ni < newlyImportedInbounds.length; ni++) {
          const item = newlyImportedInbounds[ni]
          const p = item.phone
          if (!byPhone[p]) byPhone[p] = []
          byPhone[p].push(item)
        }

        const phones = Object.keys(byPhone)
        for (let pi = 0; pi < phones.length; pi++) {
          const pPhone = phones[pi]
          const items = byPhone[pPhone]
          items.sort((a, b) => new Date(a.createdIso).getTime() - new Date(b.createdIso).getTime())
          const latest = items[items.length - 1]
          const latestRec = latest.record

          let alreadyReplied = false
          let repliedRefTime = ''
          try {
            const latestRefTime =
              latestRec.getString('message_time') || latestRec.getString('created')
            // Buscar os últimos 20 outbounds ordenados por -message_time e verificar em memória se são da IA
            const outbounds = $app.findRecordsByFilter(
              'whatsapp_messages',
              `phone = '${pPhone}' && direction = 'outbound'`,
              '-message_time',
              20,
              0,
            )
            if (outbounds && outbounds.length > 0) {
              for (let oi = 0; oi < outbounds.length; oi++) {
                const outRec = outbounds[oi]
                const outMeta = outRec.get('meta') || {}
                const isAiOutbound =
                  outMeta.origin === 'ai_agent' ||
                  outMeta.auto_reply === true ||
                  outMeta.auto_replied === true ||
                  outMeta.replied_by_agent === true
                if (!isAiOutbound) continue

                const outTime = outRec.getString('message_time') || outRec.getString('created')
                if (outTime && outTime > latestRefTime) {
                  alreadyReplied = true
                  repliedRefTime = outTime
                  break
                }
              }
            }
          } catch (guardErr) {
            console.warn(
              `[whatsapp_poll] Erro ao verificar alreadyReplied para ${pPhone}:`,
              guardErr,
            )
          }

          if (alreadyReplied) {
            console.log(
              `[whatsapp_poll] Auto-reply pulado para ${pPhone}: já existe resposta da IA posterior (message_time=${repliedRefTime}).`,
            )
            continue
          }

          // 4. LIMITE DE TAXA: um mesmo contato não pode receber resposta automática da IA a intervalos
          // menores que 120 segundos desde a última mensagem outbound do bot para esse contato.
          let rateLimitBlocked = false
          try {
            const recentBotOutbounds = $app.findRecordsByFilter(
              'whatsapp_messages',
              `(phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}') && direction = 'outbound'`,
              '-created',
              5,
              0,
            )
            if (recentBotOutbounds && recentBotOutbounds.length > 0) {
              recentBotOutbounds.sort((a, b) => {
                const tA = new Date(
                  a.getString('message_time') || a.getString('created') || 0,
                ).getTime()
                const tB = new Date(
                  b.getString('message_time') || b.getString('created') || 0,
                ).getTime()
                return tB - tA
              })
              const lastBotOut = recentBotOutbounds[0]
              const lastBotOutTimeMs = new Date(
                lastBotOut.getString('message_time') || lastBotOut.getString('created') || 0,
              ).getTime()
              const elapsedSec = (Date.now() - lastBotOutTimeMs) / 1000
              if (elapsedSec < 120) {
                rateLimitBlocked = true
                console.log(
                  `[whatsapp_poll] disparo bloqueado: intervalo mínimo de 120s para ${pPhone} (passaram-se apenas ${Math.round(elapsedSec)}s).`,
                )
              }
            }
          } catch (rlErr) {
            console.warn('[whatsapp_poll] Erro ao checar limite de taxa:', rlErr)
          }

          if (rateLimitBlocked) {
            continue
          }

          // 2. TRAVA DE DIREÇÃO: o pipeline de resposta só pode rodar quando a última mensagem REAL
          // da conversa for do cliente. Se a última mensagem registrada for outbound (bot/IA/humano do escritório),
          // bloquear o disparo com log nomeado ("disparo bloqueado: última mensagem é do bot").
          let isLastMsgOutbound = false
          try {
            const recentChatMsgs = $app.findRecordsByFilter(
              'whatsapp_messages',
              `phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}'`,
              '-created',
              10,
              0,
            )
            if (recentChatMsgs && recentChatMsgs.length > 0) {
              recentChatMsgs.sort((a, b) => {
                const tA = new Date(
                  a.getString('message_time') || a.getString('created') || 0,
                ).getTime()
                const tB = new Date(
                  b.getString('message_time') || b.getString('created') || 0,
                ).getTime()
                return tB - tA
              })
              const absoluteLast = recentChatMsgs[0]
              // Se a mensagem mais recente absoluta for outbound, independente da origem (bot ou humano), bloqueia!
              if (absoluteLast && absoluteLast.getString('direction') === 'outbound') {
                isLastMsgOutbound = true
              }
            }
          } catch (chkLastErr) {
            console.warn('[whatsapp_poll] Erro ao verificar última mensagem do chat:', chkLastErr)
          }

          if (isLastMsgOutbound) {
            console.log(
              `[whatsapp_poll] disparo bloqueado: última mensagem é do bot (número ${pPhone}).`,
            )
            continue
          }

          // CORREÇÃO 1: MARCA ATÔMICA DE CLAIM (IDEMPOTÊNCIA) NO POLLING
          // Logo após a checagem da última mensagem outbound (isLastMsgOutbound),
          // cobrindo TODO envio automático (LGPD, crítico e IA geral).
          let isAlreadyClaimedPoll = false
          try {
            const freshInboundRec = $app.findRecordById('whatsapp_messages', latestRec.id)
            const freshMeta = freshInboundRec.get('meta') || {}
            if (freshMeta.ai_claimed === true && freshMeta.claimed_at) {
              const claimedTimeMs = new Date(freshMeta.claimed_at).getTime()
              if (!isNaN(claimedTimeMs) && Date.now() - claimedTimeMs < 10 * 60 * 1000) {
                isAlreadyClaimedPoll = true
              }
            }

            if (!isAlreadyClaimedPoll) {
              freshMeta.ai_claimed = true
              freshMeta.claimed_at = new Date().toISOString()
              freshMeta.claimed_by = 'whatsapp_polling'
              freshInboundRec.set('meta', freshMeta)
              $app.save(freshInboundRec)
              latestRec.set('meta', freshMeta)
            }
          } catch (claimErr) {
            console.warn('[whatsapp_poll] Erro ao gravar claim de IA na mensagem:', claimErr)
          }

          if (isAlreadyClaimedPoll) {
            console.log(
              '[whatsapp_poll claim] mensagem já em processamento por outro caminho, abortando',
            )
            continue
          }

          // Deduplicação / identificação idêntica ao webhook
          const lowerContent = (latest.content || '').toLowerCase()
          const isClientAuth = Boolean(latest.clientId)

          // Verificar se o cliente forneceu nome, CPF/CNPJ ou telefone
          const cpfCnpjRegexPoll =
            /\b(\d{3}\.?\d{3}\.?\d{3}-?\d{2}|\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})\b/
          const phoneRegexPoll = /\b(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?(?:9\s?)?\d{4}[-\s]?\d{4}\b/
          const hasProvidedIdentityDataPoll =
            cpfCnpjRegexPoll.test(latest.content || '') ||
            phoneRegexPoll.test(latest.content || '') ||
            lowerContent.includes('meu nome é') ||
            lowerContent.includes('me chamo') ||
            lowerContent.includes('sou o ') ||
            lowerContent.includes('sou a ')

          let hasPreviousIdentificationPoll = false
          try {
            const recentPhoneMsgsPoll = $app.findRecordsByFilter(
              'whatsapp_messages',
              `phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}'`,
              '-created',
              10,
              0,
            )
            if (recentPhoneMsgsPoll && recentPhoneMsgsPoll.length > 0) {
              for (let rpi = 0; rpi < recentPhoneMsgsPoll.length; rpi++) {
                const rm = recentPhoneMsgsPoll[rpi]
                if (rm.getString('status') === 'identificado') {
                  hasPreviousIdentificationPoll = true
                  break
                }
                const rmMeta = rm.get('meta') || {}
                if (
                  rmMeta.client_identified === true ||
                  rmMeta.validation_status === 'IDENTIFICADO'
                ) {
                  hasPreviousIdentificationPoll = true
                  break
                }
              }
            }
          } catch (_) {}

          const isIdentifiedNowPoll =
            isClientAuth || hasPreviousIdentificationPoll || hasProvidedIdentityDataPoll

          const isMeetingIntentPoll =
            lowerContent.includes('reuniao') ||
            lowerContent.includes('reunião') ||
            lowerContent.includes('agendar') ||
            lowerContent.includes('horario') ||
            lowerContent.includes('horário') ||
            lowerContent.includes('marcar')

          const asksFiscal =
            !isMeetingIntentPoll &&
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

          const sendTextDirect = (replyText, targetStatus) => {
            if (!pPhone || !replyText) return
            try {
              let outContent = String(replyText || '').slice(0, 5000)

              // 1. DISPARAR CHAMADA HTTP À EVOLUTION API ANTES DE QUALQUER GRAVAÇÃO NO BANCO
              let isSent = false
              let evoStatusCode = 0
              let evoRawBody = ''
              const sendUrl = `${baseUrl}/message/sendText/${encodeURIComponent(instanceName)}`

              console.log(
                `[whatsapp_poll] Disparando auto-reply para Evolution API: ${sendUrl} (número: ${pPhone}, tamanho: ${outContent.length} chars)`,
              )

              try {
                // Rota técnica da Evolution API:
                // POST /message/sendText/{instancia}
                // Header: apikey
                // Payload: { "number": "55XX9XXXXXXXX", "text": "..." }
                const evoSendPayload = {
                  number: pPhone,
                  text: outContent,
                }
                const sRes = $http.send({
                  url: sendUrl,
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', apikey: apiToken },
                  body: JSON.stringify(evoSendPayload),
                  timeout: 25,
                })
                evoStatusCode = sRes.statusCode || 0
                evoRawBody = (sRes.raw || '').toString()

                if (evoStatusCode >= 200 && evoStatusCode < 300) {
                  isSent = true
                  console.log(
                    `[whatsapp_poll] Evolution API respondeu HTTP ${evoStatusCode} (sucesso) para ${pPhone}.`,
                  )
                } else {
                  console.error(
                    `[whatsapp_poll] FALHA Evolution API ao enviar para ${pPhone}: HTTP ${evoStatusCode}. Resposta JSON retornado pela Evolution API: ${evoRawBody.slice(0, 500)}`,
                  )
                }
              } catch (httpErr) {
                console.error(
                  `[whatsapp_poll] Exceção de rede ao chamar Evolution API para ${pPhone}:`,
                  httpErr,
                )
                evoRawBody = (httpErr && httpErr.message) || String(httpErr)
              }

              // 2. GRAVAÇÃO INDIVIDUAL DO REGISTRO OUTBOUND (NUNCA USA BATCH)
              const nowIso = new Date().toISOString()
              const outRec = new Record(msgCol)
              outRec.set('phone', pPhone)
              outRec.set('contact_name', latest.contactName || 'Contato WhatsApp')
              if (latest.clientId) outRec.set('client_id', latest.clientId)
              outRec.set('direction', 'outbound')
              outRec.set('content', outContent)
              outRec.set('classification', latest.clientId ? 'cliente_atual' : 'desconhecido')
              outRec.set('priority', 'baixa')
              outRec.set('status', isSent ? 'sent' : 'failed')
              outRec.set('read', true)
              outRec.set('message_time', nowIso)

              const metaObj = {
                origin: 'ai_agent',
                auto_reply: true,
                via: 'evolution_polling',
                agent: usedPollAgent || 'agente-atendimento',
                sent_at: nowIso,
                status_code: evoStatusCode,
              }
              if (!isSent && evoRawBody) {
                metaObj.gateway_error = evoRawBody.slice(0, 500)
              }
              outRec.set('meta', metaObj)
              $app.save(outRec)

              // 3. Atualizar mensagem de entrada correspondente de forma individual
              try {
                latestRec.set('status', targetStatus || 'triada')
                $app.save(latestRec)
              } catch (updLatestErr) {
                console.warn(
                  '[whatsapp_poll] Erro ao atualizar status da mensagem inbound:',
                  updLatestErr,
                )
              }

              if (isSent) {
                result.auto_replies_sent++
              }
            } catch (autoErr) {
              console.warn(
                `[whatsapp_poll] Erro ao processar auto-reply para ${pPhone} (motivo=${(autoErr && autoErr.message) || String(autoErr)}):`,
                autoErr,
              )
            }
          }

          if (!isIdentifiedNowPoll && asksFiscal) {
            let isConsecutiveLgpdDup = false
            try {
              const lastOuts = $app.findRecordsByFilter(
                'whatsapp_messages',
                `(phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}') && direction = 'outbound'`,
                '-message_time',
                5,
                0,
              )
              if (lastOuts && lastOuts.length > 0) {
                const prevTxt = (lastOuts[0].getString('content') || '').toLowerCase()
                const prevMeta = lastOuts[0].get('meta') || {}
                if (
                  prevMeta.agent === 'lgpd_refusal' ||
                  prevTxt.includes('por motivos de segurança e conformidade com a lgpd')
                ) {
                  isConsecutiveLgpdDup = true
                }
              }
            } catch (_) {}

            if (isConsecutiveLgpdDup) {
              console.log(`[whatsapp_poll] Resposta LGPD consecutiva BLOQUEADA para ${pPhone}.`)
              try {
                latestRec.set('status', 'triada')
                $app.save(latestRec)
              } catch (_) {}
              continue
            }

            const LGPD_MSG =
              'Por motivos de segurança e conformidade com a LGPD, preciso que você confirme sua identidade no nosso canal seguro antes de prosseguir com dados fiscais sensíveis.'
            sendTextDirect(LGPD_MSG, 'triada')
            continue
          }

          const isCritical =
            /(lan[çc]amento\s+cont[áa]bil|lan[çc]ar\s+nota|emitir\s+guia|guia\s+das|darf|imposto\s+de\s+renda|declarar|rescis[ãa]o|recis[ãa]o)/i.test(
              latest.content || '',
            )

          if (isCritical) {
            try {
              const queueCol = $app.findCollectionByNameOrId('ai_action_queue')
              const actionEntry = new Record(queueCol)
              actionEntry.set('action_type', 'orientacao_tributaria')
              actionEntry.set('title', `Demanda crítica: "${latest.content.slice(0, 60)}"`)
              actionEntry.set('whatsapp_message_id', latestRec.id)
              if (latest.clientId) actionEntry.set('client_id', latest.clientId)
              actionEntry.set('status', 'pending_review')
              $app.save(actionEntry)
            } catch (_) {}

            const critMsg = `Olá, ${latest.contactName || 'tudo bem'}! Recebemos sua solicitação sobre rotinas fiscais e contábeis. Por normas de validação humana obrigatória do nosso escritório ("Ô Vila!"), nossa equipe técnica já foi notificada para analisar e retornaremos em breve!`
            sendTextDirect(critMsg, 'encaminhada')
            continue
          }

          // Checar se já existe mensagem anterior enviada na conversa para travar re-saudação (Prompt 2)
          let hasPriorOutboundsPoll = false
          try {
            const pOuts = $app.findRecordsByFilter(
              'whatsapp_messages',
              `(phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}') && direction = 'outbound'`,
              '-created',
              1,
              0,
            )
            if (pOuts && pOuts.length > 0) hasPriorOutboundsPoll = true
          } catch (_) {}

          let replyContent = ''
          let usedPollAgent = 'agente-atendimento'
          if (defaultAdminId && latest.content) {
            const statusValidationStr = isIdentifiedNowPoll ? 'IDENTIFICADO' : 'NÃO_IDENTIFICADO'
            const triagePrompt = `[MENSAGEM RECEBIDA VIA WHATSAPP - POLLING]
Remetente: ${latest.contactName || 'Desconhecido'} (${pPhone})
Classificação da Base: ${isClientAuth ? 'CLIENTE_ATUAL' : 'DESCONHECIDO'}
Status de Validação Cadastral: ${statusValidationStr}
Cliente Autenticado: ${isClientAuth ? 'SIM' : 'NÃO'}
Conversa em Andamento: ${hasPriorOutboundsPoll ? 'SIM (PROIBIDO RE-SAUDAR / PROIBIDO DIZER OLÁ OU BOAS-VINDAS)' : 'NÃO (PRIMEIRA MENSAGEM DO CHAT)'}
Mensagem: "${latest.content}"

DIRETRIZES DO AGENTE DE ATENDIMENTO E TRIAGEM (VILAMAIOR CONTABILIDADE - Ô VILA!):
1. REGRA ABSOLUTA DE NÃO RE-SAUDAÇÃO:
   ${hasPriorOutboundsPoll ? '- ATENÇÃO: CONVERSA EM ANDAMENTO! NUNCA repita a saudação inicial ("Olá", "Aqui é o Ô Vila", "Como posso ajudar hoje?"). Prossiga DIRETO ao assunto respondendo o que o cliente disse.' : '- Esta é a PRIMEIRA mensagem: acolha cordialmente e pergunte o objetivo.'}
2. MEMÓRIA DE ESTADO E FLUXO DE CONCLUSÃO DE AGENDAMENTO (REUNIÃO):
   - Passo 1 (Captura): O cliente informa que quer reunião / data / horário (ex: "amanhã às 8:30" ou "revisão de documentos").
   - Passo 2 (Confirmação Direta): Se o cliente já informou data, horário ou objetivo, NÃO torne a perguntar o que ele já disse.
   - Passo 3 (Fechamento e Escalamento): Assim que o cliente fornecer a preferência (ex: "Manhã"), CONSOLIDE IMEDIATAMENTE, dispare [ESCALONAR: REUNIAO] e envie a mensagem de confirmação final exata:
     "Perfeito, [Nome]! Sua reunião para [Data/Horário e Assunto] está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes."
3. STATUS IDENTIFICADO E LGPD:
   - Status atual: ${statusValidationStr}. Se o cliente forneceu Nome, CPF/CNPJ ou Telefone, considere-o IDENTIFICADO e avance direto sem pedir cadastro.
   - Proibido loop de LGPD ou re-perguntas desnecessárias se o dado já foi entregue. Validação rígida LGPD apenas para dados fiscais confidenciais pedidos sem identificação.
4. REGRAS RÍGIDAS:
   - Responda com cordialidade, simpatia, precisão e clareza para leitura rápida no WhatsApp.`

            try {
              console.log(
                `[whatsapp_poll] Invocando agente 'agente-atendimento' para ${pPhone} (mensagem: "${latest.content.slice(0, 40)}")...`,
              )
              const agentRes = $ai.agent('agente-atendimento').chat({
                user_id: defaultAdminId,
                message: triagePrompt,
              })
              replyContent = (agentRes && agentRes.content ? agentRes.content : '').trim()
              if (replyContent) {
                console.log(
                  `[whatsapp_poll] Agente 'agente-atendimento' respondeu com sucesso para ${pPhone}.`,
                )
              }
            } catch (aErr) {
              console.warn('[whatsapp_poll] Falha ao invocar agente-atendimento:', aErr)
              try {
                console.log(`[whatsapp_poll] Tentando fallback para agente 'o-vila' (${pPhone})...`)
                const fallbackRes = $ai.agent('o-vila').chat({
                  user_id: defaultAdminId,
                  message: triagePrompt,
                })
                replyContent = (
                  fallbackRes && fallbackRes.content ? fallbackRes.content : ''
                ).trim()
                if (replyContent) {
                  usedPollAgent = 'o-vila'
                  console.log(
                    `[whatsapp_poll] Agente fallback 'o-vila' respondeu com sucesso para ${pPhone}.`,
                  )
                }
              } catch (fbErr) {
                console.error(
                  `[whatsapp_poll] Fallback 'o-vila' também falhou para ${pPhone}:`,
                  fbErr,
                )
              }
            }

            if (replyContent) {
              try {
                const aiUsageCol = $app.findCollectionByNameOrId('ai_usage_logs')
                const usageRec = new Record(aiUsageCol)
                usageRec.set('agent_slug', usedPollAgent)
                if (defaultAdminId) usageRec.set('user_id', defaultAdminId)
                if (latest.clientId) usageRec.set('client_id', latest.clientId)
                usageRec.set('action_type', 'whatsapp_auto_reply')
                usageRec.set('accessed_data', {
                  phone: pPhone,
                  name: latest.contactName,
                  is_auth: isClientAuth,
                  via: 'evolution_polling',
                })
                usageRec.set('input_summary', latest.content.slice(0, 500))
                usageRec.set('output_summary', replyContent.slice(0, 500))
                usageRec.set('status', 'success')
                $app.save(usageRec)
              } catch (uErr) {
                console.warn('[whatsapp_poll] Erro ao gravar ai_usage_logs:', uErr)
              }
            }
          }

          // Detectar agendamento de reunião no Polling síncrono
          const isMeetingScheduledPoll =
            replyContent.includes('[ESCALONAR: REUNIAO]') ||
            /\[DADOS_AGENDAMENTO:.*?\]/i.test(replyContent) ||
            (replyContent.includes('está anotada') &&
              (replyContent.includes('reunião') || replyContent.includes('reuniao')))

          if (isMeetingScheduledPoll) {
            let pName = latest.contactName || pPhone
            let pSubject = 'Reunião com Cliente'
            let pDate = 'amanhã'
            let pTime = '10:00'

            const tagMatch = replyContent.match(/\[DADOS_AGENDAMENTO:\s*(\{.*?\})\]/i)
            if (tagMatch) {
              try {
                const parsed = JSON.parse(tagMatch[1])
                if (parsed.nome) pName = parsed.nome
                if (parsed.assunto) pSubject = parsed.assunto
                if (parsed.data) pDate = parsed.data
                if (parsed.horario) pTime = parsed.horario
              } catch (_) {}
            }

            const fullPollText = latest.content + ' ' + replyContent
            if (fullPollText.match(/(\d{1,2}:\d{2})/)) {
              pTime = fullPollText.match(/(\d{1,2}:\d{2})/)[1]
            }
            if (
              fullPollText.match(
                /(abertura|imposto|fiscal|declaracao|declaração|contrato|revisão|revisao|duvida|dúvida|alinhamento)/i,
              )
            ) {
              const sm = fullPollText.match(/(?:sobre|de|assunto:?)\s+([^.,\n]{3,40})/i)
              if (sm) pSubject = sm[1].trim()
            }

            let apptSaved = false
            try {
              const nowD = new Date()
              let targetD = new Date()
              const lowerD = pDate.toLowerCase()
              if (lowerD.includes('amanhã') || lowerD.includes('amanha')) {
                targetD.setDate(targetD.getDate() + 1)
              } else {
                const dmy = pDate.match(/(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?/)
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
              const tm = pTime.match(/(\d{1,2})(?:[:hH](\d{2}))?/)
              if (tm) {
                hour = parseInt(tm[1], 10)
                minute = tm[2] ? parseInt(tm[2], 10) : 0
              }
              targetD.setHours(hour, minute, 0, 0)
              const startIso = targetD.toISOString()
              const endIso = new Date(targetD.getTime() + 60 * 60 * 1000).toISOString()

              const apptCol = $app.findCollectionByNameOrId('appointments')
              const apptRec = new Record(apptCol)
              apptRec.set('title', `Reunião: ${pName} - ${pSubject}`.slice(0, 200))
              apptRec.set(
                'description',
                `Agendamento via Agente WhatsApp ("Ô Vila").\nCliente: ${pName}\nTelefone: ${pPhone}\nAssunto: ${pSubject}\nHorário Solicitado: ${pDate} às ${pTime}\nOrigem: WhatsApp / IA\nStatus: Aguardando confirmação da equipe.`,
              )
              apptRec.set('start_date', startIso)
              apptRec.set('end_date', endIso)
              if (latest.clientId) apptRec.set('client_id', latest.clientId)
              if (defaultAdminId) apptRec.set('created_by', defaultAdminId)
              apptRec.set('status', 'pendente')
              apptRec.set('pauta_origem', `WhatsApp (${pPhone}) / IA`)
              apptRec.set('pauta_gerada_ia', true)
              $app.save(apptRec)
              apptSaved = true
              console.log('[whatsapp_poll] Agendamento REAL gravado no banco! ID:', apptRec.id)
            } catch (pApptErr) {
              console.error('[whatsapp_poll] FALHA ao gravar compromisso:', pApptErr)
              apptSaved = false
            }

            if (!apptSaved) {
              replyContent = `Olá, ${pName || 'tudo bem'}! Tivemos uma oscilação técnica ao registrar sua reunião no sistema neste momento. Nossa equipe foi notificada e entrará em contato com você em instantes para confirmar o agendamento.`
            } else {
              if (
                !replyContent.includes('está anotada') &&
                !replyContent.includes('esta anotada')
              ) {
                replyContent = `Perfeito, ${pName}! Sua reunião para ${pDate} às ${pTime} sobre ${pSubject} está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes.`
              }
            }
          }

          let cleanedPollReply = replyContent
            .replace(/\[INTENCAO:\s*ENCERRADO\]/gi, '')
            .replace(/\[DADOS_AGENDAMENTO:.*?\]/gi, '')
            .replace(/\[ESCALONAR:.*?\]/gi, '')
            .trim()

          // CORREÇÃO 2: CORTE DE SAUDAÇÃO NO POLLING (DEFESA EM PROFUNDIDADE)
          if (hasPriorOutboundsPoll && cleanedPollReply) {
            const greetingPattern =
              /^(bom dia|boa tarde|boa noite|ol[áa]|olá,?\s*[^\s,.!]+[,.!]?|prezado[a]?)/i
            if (greetingPattern.test(cleanedPollReply.trim())) {
              const cutIndex = cleanedPollReply.search(/[.!?]/)
              if (cutIndex !== -1 && cutIndex < 120) {
                const sliced = cleanedPollReply.slice(cutIndex + 1).trim()
                if (sliced.length > 0) {
                  console.log(
                    `[whatsapp_poll] Anti-re-saudação ativado: removida saudação inicial de '${cleanedPollReply.slice(0, cutIndex + 1)}'`,
                  )
                  cleanedPollReply = sliced
                }
              }
            }
          }

          const defaultGreeting =
            config.getString('default_greeting') ||
            'Olá! Agradecemos o contato com a Vilamaior Contabilidade. Sua mensagem foi recebida e nossa equipe já está verificando.'
          const targetStatusPoll = isIdentifiedNowPoll ? 'identificado' : 'triada'
          sendTextDirect(cleanedPollReply || defaultGreeting, targetStatusPoll)
        }
      }

      result.success = true
      result.message =
        importedCount > 0
          ? `Polling concluído: ${importedCount} nova(s) mensagem(ns) importada(s). ${duplicatesCount} duplicadas ignoradas.`
          : `Polling finalizado: nenhuma mensagem nova na Evolution API (${duplicatesCount} já existentes).`

      return e.json(200, result)
    } catch (err) {
      console.error('[whatsapp_poll] Exceção crítica:', err)
      return e.json(500, {
        success: false,
        error: (err && err.message) || String(err),
      })
    }
  },
  $apis.requireAuth(),
)

// 2. Job Cron periódico de resiliência: roda a cada minuto (e respeita polling_interval_seconds de whatsapp_config)
cronAdd('whatsapp_evolution_polling_cron', '* * * * *', () => {
  try {
    let config = null
    try {
      const activeConfigs = $app.findRecordsByFilter(
        'whatsapp_config',
        'is_active = true',
        '-created',
        1,
        0,
      )
      if (activeConfigs && activeConfigs.length > 0) {
        config = activeConfigs[0]
      } else {
        const anyConfigs = $app.findRecordsByFilter('whatsapp_config', '', '-created', 1, 0)
        if (anyConfigs && anyConfigs.length > 0) config = anyConfigs[0]
      }
    } catch (cfgErr) {
      console.warn('[whatsapp_cron] Erro ao buscar whatsapp_config:', cfgErr)
    }

    // Se config ausente no banco, logar warn detalhado e abortar pois não há como inferir URL ou credenciais
    if (!config) {
      console.warn(
        '[whatsapp_cron] Não executado: nenhum registro de whatsapp_config encontrado no banco de dados.',
      )
      return
    }

    const provider = config.getString('provider') || 'gateway' // default resiliente para gateway
    if (provider !== 'gateway') {
      console.warn(
        `[whatsapp_cron] Não executado: provider configurado é '${provider}' (requer gateway).`,
      )
      return
    }

    let pollingEnabled = true
    try {
      if (config.get('polling_enabled') !== null && config.get('polling_enabled') !== undefined) {
        pollingEnabled = Boolean(config.getBool('polling_enabled'))
      }
    } catch (_) {}

    if (!pollingEnabled) {
      console.warn(
        '[whatsapp_cron] Não executado: polling_enabled está desativado em whatsapp_config.',
      )
      return
    }

    const rawInterval = config.getInt('polling_interval_seconds')
    // O cron agenda roda a cada minuto (* * * * *). Garantimos que cada ciclo execute a busca ativa
    // para capturar novas mensagens em ≤1 minuto. Se o intervalo configurado for >60, limitamos a 60s no cron.
    const intervalSec = rawInterval > 0 ? Math.min(rawInterval, 60) : 60
    const lastRunIso = config.getString('polling_last_run')
    if (lastRunIso) {
      const lastRunMs = new Date(lastRunIso).getTime()
      // Cooldown de 45s para evitar concorrência com webhook ou trigger manual imediato,
      // mas garantindo que toda execução de 1 minuto do cron execute normalmente.
      if (!isNaN(lastRunMs) && Date.now() - lastRunMs < 45 * 1000) {
        return // Ainda dentro da mesma janela da última execução
      }
    }

    const apiUrl = (config.getString('api_url') || '').trim()
    const instanceName = (config.getString('instance_name') || '').trim()
    const apiToken = (config.getString('api_token') || '').trim()

    // SPEC DO USUÁRIO (ITEM 6): GARANTIR UMA ÚNICA FONTE DE RESPOSTA (O WEBHOOK).
    // O Cron de polling não deve disparar respostas automáticas ou competir com o webhook.
    // Ele apenas mantém histórico ou pode ser pausado se o webhook for a fonte única.
    const missingFields = []
    if (!apiUrl) missingFields.push('api_url')
    if (!instanceName) missingFields.push('instance_name')
    if (!apiToken) missingFields.push('api_token')

    if (missingFields.length > 0) {
      return
    }

    // Função de sanitização canônica de telefone E.164 com 55 e DDD (rejeita LIDs internos)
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

    const baseUrl = apiUrl.replace(/\/+$/, '')
    const headers = {
      'Content-Type': 'application/json',
      apikey: apiToken,
      'User-Agent': 'Vilamaior-WhatsApp-Cron/2.0',
    }

    const candidateUrls = [
      `${baseUrl}/chat/findMessages/${encodeURIComponent(instanceName)}`,
      `${baseUrl}/message/findMessages/${encodeURIComponent(instanceName)}`,
    ]

    let remoteMessages = []
    for (let ci = 0; ci < candidateUrls.length; ci++) {
      const epUrl = candidateUrls[ci]
      try {
        const res = $http.send({
          url: epUrl,
          method: 'POST',
          headers: headers,
          body: JSON.stringify({ take: 50, limit: 50, page: 1 }),
          timeout: 20,
        })
        if (res.statusCode >= 200 && res.statusCode < 300) {
          let parsed = res.json
          if (!parsed) {
            try {
              parsed = JSON.parse((res.raw || '').toString() || '[]')
            } catch (_) {
              parsed = []
            }
          }
          let list = []
          if (Array.isArray(parsed)) list = parsed
          else if (parsed && typeof parsed === 'object') {
            list =
              parsed.messages?.records ||
              parsed.messages ||
              parsed.records ||
              parsed.data ||
              parsed.result ||
              []
          }
          if (Array.isArray(list) && list.length > 0) {
            remoteMessages = list
            break
          }
        }
      } catch (_) {}
    }

    if (remoteMessages.length === 0) {
      // Sem mensagens: silencioso (logando 1 linha/minuto tomava o log do sistema)
      return
    }

    // Buscar mensagens recentes para não duplicar
    const existingKeys = {}
    try {
      const existingRecords = $app.findRecordsByFilter('whatsapp_messages', '', '-created', 1000, 0)
      for (let i = 0; i < existingRecords.length; i++) {
        const r = existingRecords[i]
        const p = (r.getString('phone') || '').replace(/\D/g, '')
        const c = (r.getString('content') || '').trim()
        const d = r.getString('direction') || ''
        const cr = (r.getString('created') || '').slice(0, 16)
        const mt = (r.getString('message_time') || '').slice(0, 16)
        const crIso = r.getString('created') || ''
        const mtIso = r.getString('message_time') || ''
        if (p && c) {
          existingKeys[`${p}__${d}__${c.slice(0, 80)}__${cr}`] = true
          if (mt) {
            existingKeys[`${p}__${d}__${c.slice(0, 80)}__${mt}`] = true
          }
          if (crIso) {
            existingKeys[`${p}__${d}__${c.slice(0, 80)}__${crIso}`] = true
          }
          if (mtIso) {
            existingKeys[`${p}__${d}__${c.slice(0, 80)}__${mtIso}`] = true
          }
          // W1: chave por DIA — mensagens reimportadas com created/message_time
          // diferentes no mesmo dia eram gravadas de novo (10–13x).
          existingKeys[`${p}__${d}__${c.slice(0, 80)}__dia_${cr.slice(0, 10)}`] = true
          if (mt) {
            existingKeys[`${p}__${d}__${c.slice(0, 80)}__dia_${mt.slice(0, 10)}`] = true
          }
        }
        try {
          const meta = r.get('meta') || {}
          if (meta && meta.message_id) existingKeys[`id_${meta.message_id}`] = true
        } catch (_) {}
      }
    } catch (_) {}

    // Mapeamento de usuários
    const clientMap = []
    try {
      const users = $app.findRecordsByFilter('users', '', '-created', 500, 0)
      for (let i = 0; i < users.length; i++) {
        const u = users[i]
        const rawP = (u.getString('phone') || '').replace(/\D/g, '')
        if (rawP) clientMap.push({ id: u.id, name: u.getString('name') || '', digits: rawP })
      }
    } catch (_) {}

    const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
    let importedCount = 0
    let duplicatesCount = 0
    let autoRepliesTriggered = 0
    const newlyImportedInbounds = []

    for (let mi = 0; mi < remoteMessages.length; mi++) {
      const m = remoteMessages[mi]
      if (!m || typeof m !== 'object') continue

      const key = m.key || {}
      const fromMe = key.fromMe !== undefined ? Boolean(key.fromMe) : Boolean(m.fromMe)
      const msgId = String(m.id || (key && key.id) || m.messageId || '')
      const remoteJid = (key.remoteJid || m.remoteJid || '').toString().trim()

      if (!remoteJid || remoteJid.includes('@g.us') || remoteJid.includes('@broadcast')) continue

      // Se remoteJid for @lid, não é um número de telefone roteável para envio via WhatsApp!
      const isLidRemote = remoteJid.includes('@lid')
      let realPhoneDigits = ''

      const participantJid = (key.participant || m.participant || '').toString()
      if (participantJid && !participantJid.includes('@lid')) {
        realPhoneDigits = participantJid.replace(/@.*$/, '').replace(/\D/g, '')
      }
      if (!realPhoneDigits && !isLidRemote) {
        realPhoneDigits = remoteJid.replace(/@.*$/, '').replace(/\D/g, '')
      }

      // Se ainda não temos número roteável ou for LID puro, verificar se o payload traz jid com s.whatsapp.net
      if (!realPhoneDigits || realPhoneDigits.length > 13) {
        const rawJsonStr = JSON.stringify(m)
        const netMatches = rawJsonStr.match(/(\d{10,13})@s\.whatsapp\.net/g)
        if (netMatches && netMatches.length > 0) {
          for (let nmi = 0; nmi < netMatches.length; nmi++) {
            const cand = netMatches[nmi].replace(/@.*$/, '').replace(/\D/g, '')
            if (cand && (cand.startsWith('55') || cand.length === 10 || cand.length === 11)) {
              realPhoneDigits = cand
              break
            }
          }
        }
      }

      // Se mesmo assim não achou número válido ou ainda parece um LID interno (ex: 14 dígitos ou mais sem 55)
      if (isLidRemote && (!realPhoneDigits || realPhoneDigits.length > 13)) {
        // Ignorar LID interno pois a Evolution API recusa com 400 exists:false
        continue
      }

      const cleanPhone = sanitizePhoneDigits(realPhoneDigits)
      if (!cleanPhone || cleanPhone.length < 10) continue
      const phoneDigits = cleanPhone

      let text = ''
      let mediaType = ''
      let mediaName = ''
      let mimetype = ''
      const msgObj = m.message || m

      if (typeof msgObj === 'string') text = msgObj
      else if (msgObj.conversation) text = msgObj.conversation
      else if (msgObj.extendedTextMessage?.text) text = msgObj.extendedTextMessage.text
      else if (msgObj.imageMessage) {
        mediaType = 'image'
        text = msgObj.imageMessage.caption || '[Imagem]'
        mimetype = msgObj.imageMessage.mimetype || 'image/jpeg'
      } else if (msgObj.documentMessage) {
        mediaType = 'document'
        mediaName = msgObj.documentMessage.fileName || ''
        mimetype = msgObj.documentMessage.mimetype || 'application/pdf'
        text = msgObj.documentMessage.caption || msgObj.documentMessage.fileName || '[Documento]'
      } else if (msgObj.audioMessage) {
        mediaType = 'audio'
        mimetype = msgObj.audioMessage.mimetype || 'audio/ogg'
        text = '[Mensagem de Voz/Áudio]'
      } else if (msgObj.videoMessage) {
        mediaType = 'video'
        mimetype = msgObj.videoMessage.mimetype || 'video/mp4'
        text = msgObj.videoMessage.caption || '[Vídeo]'
      } else if (m.text) text = m.text
      else if (m.content) text = m.content

      text = (text || '').trim()
      if (!text && !mediaType) continue

      let createdIso = new Date().toISOString()
      const ts = m.messageTimestamp || m.timestamp || (key && key.timestamp)
      if (ts) {
        const numTs = Number(ts)
        if (!isNaN(numTs)) {
          const ms = numTs < 1e11 ? numTs * 1000 : numTs
          const d = new Date(ms)
          if (!isNaN(d.getTime())) createdIso = d.toISOString()
        }
      }

      const direction = fromMe ? 'outbound' : 'inbound'
      // W1 (causa raiz confirmada no banco): o PocketBase devolve created/
      // message_time com ESPAÇO ('2026-11-14 20:21:02...') e createdIso do JS
      // usa 'T' — dupKey1/dupKey2 NUNCA batiam com as chaves existentes e toda
      // varredura do cron regravava as mensagens. Normaliza 'T' -> ' ' e
      // acrescenta chave por dia.
      const isoDb = (s) => String(s || '').replace('T', ' ')
      const dateKey = isoDb(createdIso).slice(0, 16)
      const dupKey1 = `${phoneDigits}__${direction}__${text.slice(0, 80)}__${dateKey}`
      const dupKey2 = `${phoneDigits}__${direction}__${text.slice(0, 80)}__${isoDb(createdIso)}`
      const dupKeyDay = `${phoneDigits}__${direction}__${text.slice(0, 80)}__dia_${isoDb(createdIso).slice(0, 10)}`
      const dupKeyId = msgId ? `id_${msgId}` : ''

      if (
        (dupKeyId && existingKeys[dupKeyId]) ||
        existingKeys[dupKey2] ||
        existingKeys[dupKey1] ||
        existingKeys[dupKeyDay]
      ) {
        duplicatesCount++
        continue
      }

      // DEDUPLICAÇÃO VIA processed_messages PARA TODAS AS MENSAGENS NO CRON (INBOUND E OUTBOUND)
      if (msgId) {
        try {
          const pmCol = $app.findCollectionByNameOrId('processed_messages')
          const pmExists = $app.findRecordsByFilter(
            'processed_messages',
            `message_id = '${msgId}'`,
            '',
            1,
            0,
          )
          if (pmExists && pmExists.length > 0) {
            duplicatesCount++
            existingKeys[dupKeyId] = true
            continue
          }
          const pmRec = new Record(pmCol)
          pmRec.set('message_id', msgId)
          pmRec.set('remote_jid', remoteJid || phoneDigits)
          pmRec.set('event', 'cron_import_' + direction)
          pmRec.set('processed_at', new Date().toISOString())
          $app.save(pmRec)
        } catch (_) {
          duplicatesCount++
          existingKeys[dupKeyId] = true
          continue
        }
      }

      let matchedClient = null
      for (let ci = 0; ci < clientMap.length; ci++) {
        if (clientMap[ci].digits === phoneDigits || phoneDigits.endsWith(clientMap[ci].digits)) {
          matchedClient = clientMap[ci]
          break
        }
      }
      const clientId = matchedClient ? matchedClient.id : ''

      const rawPushName = (m.pushName || '').toString().trim()
      const isValidPush =
        rawPushName &&
        rawPushName.toLowerCase() !== 'você' &&
        rawPushName.toLowerCase() !== 'voce' &&
        rawPushName.toLowerCase() !== 'interlocutor whatsapp'

      const resolvedContactName =
        (matchedClient && matchedClient.name) || (isValidPush ? rawPushName : '') || phoneDigits

      try {
        let content = String(text || '').slice(0, 5000)
        const rec = new Record(msgCol)
        if (clientId) rec.set('client_id', clientId)
        rec.set('phone', phoneDigits)
        rec.set('contact_name', resolvedContactName)
        rec.set('direction', direction)
        rec.set('content', content)
        rec.set('classification', clientId ? 'cliente_atual' : 'desconhecido')
        rec.set('priority', 'media')
        rec.set('status', fromMe ? 'sent' : 'recebida')

        if (mediaType) rec.set('media_type', mediaType)
        if (mediaName) rec.set('media_name', mediaName)
        if (mimetype) rec.set('media_mimetype', mimetype)

        // Timestamp real da mensagem do WhatsApp para ordenação cronológica precisa
        if (createdIso) {
          rec.set('message_time', createdIso)
        }

        // Controle de Status (Não Lidas): qualquer nova mensagem recebida DEVE ser não lida
        const isUnread = !fromMe
        rec.set('read', !isUnread)

        rec.set('meta', {
          origin: 'evolution_polling_cron',
          message_id: msgId,
          remote_jid: remoteJid,
          from_me: fromMe,
          push_name: isValidPush ? rawPushName : null,
          polled_at: new Date().toISOString(),
          original_timestamp: createdIso,
          gateway_payload: m,
        })

        $app.save(rec)

        if (dupKeyId) existingKeys[dupKeyId] = true
        existingKeys[dupKey1] = true
        existingKeys[dupKey2] = true
        importedCount++

        if (!fromMe) {
          newlyImportedInbounds.push({
            record: rec,
            phone: phoneDigits,
            contactName: resolvedContactName,
            clientId: clientId,
            content: content,
            createdIso: createdIso,
          })
        }
      } catch (cronSaveErr) {
        console.warn(
          `[whatsapp_cron] Erro ao gravar mensagem individual no cron (msgId=${msgId || 'sem_id'}, telefone=${phoneDigits}, motivo=${(cronSaveErr && cronSaveErr.message) || String(cronSaveErr)}):`,
          cronSaveErr,
        )
        // Registrar chave para que mensagem com erro seja ignorada e não trave os ciclos seguintes
        if (dupKeyId) existingKeys[dupKeyId] = true
        existingKeys[dupKey1] = true
        existingKeys[dupKey2] = true
        continue
      }
    }

    try {
      config.set('polling_last_run', new Date().toISOString())
      config.set(
        'polling_last_status',
        `Cron executado: ${importedCount} importadas, ${duplicatesCount} duplicadas ignoradas`,
      )
      $app.save(config)
    } catch (_) {}

    // SPEC DO USUÁRIO ITEM 6: UMA ÚNICA FONTE DE RESPOSTA
    // O webhook é a ÚNICA fonte de resposta automática do bot WhatsApp.
    // O cron periódico NÃO deve disparar auto-replies em background para evitar duplicações e respostas fantasmas.
    let autoReplyEnabled = false // DESATIVADO NO CRON CONFORME ITEM 6 DA SPEC
    if (false && autoReplyEnabled && newlyImportedInbounds.length > 0) {
      let defaultAdminId = ''
      try {
        const admins = $app.findRecordsByFilter('users', "role = 'admin'", 'created', 1, 0)
        if (admins && admins.length > 0) defaultAdminId = admins[0].id
      } catch (_) {}

      // Responder apenas a mais recente de cada contato
      const byPhone = {}
      for (let ni = 0; ni < newlyImportedInbounds.length; ni++) {
        const item = newlyImportedInbounds[ni]
        const p = item.phone
        if (!byPhone[p]) byPhone[p] = []
        byPhone[p].push(item)
      }

      const phones = Object.keys(byPhone)
      for (let pi = 0; pi < phones.length; pi++) {
        const pPhone = phones[pi]
        const items = byPhone[pPhone]
        items.sort((a, b) => new Date(a.createdIso).getTime() - new Date(b.createdIso).getTime())
        const latest = items[items.length - 1]
        const latestRec = latest.record

        let alreadyReplied = false
        let repliedRefTime = ''
        try {
          const latestRefTime =
            latestRec.getString('message_time') || latestRec.getString('created')
          // Buscar os últimos 20 outbounds ordenados por -message_time e verificar em memória se são da IA
          const outbounds = $app.findRecordsByFilter(
            'whatsapp_messages',
            `phone = '${pPhone}' && direction = 'outbound'`,
            '-message_time',
            20,
            0,
          )
          if (outbounds && outbounds.length > 0) {
            for (let oi = 0; oi < outbounds.length; oi++) {
              const outRec = outbounds[oi]
              const outMeta = outRec.get('meta') || {}
              const isAiOutbound =
                outMeta.origin === 'ai_agent' ||
                outMeta.auto_reply === true ||
                outMeta.auto_replied === true ||
                outMeta.replied_by_agent === true
              if (!isAiOutbound) continue

              const outTime = outRec.getString('message_time') || outRec.getString('created')
              if (outTime && outTime > latestRefTime) {
                alreadyReplied = true
                repliedRefTime = outTime
                break
              }
            }
          }
        } catch (cronGuardErr) {
          console.warn(
            `[whatsapp_cron] Erro ao verificar alreadyReplied para ${pPhone}:`,
            cronGuardErr,
          )
        }

        if (alreadyReplied) {
          console.log(
            `[whatsapp_cron] Auto-reply pulado para ${pPhone}: já existe resposta da IA posterior (message_time=${repliedRefTime}).`,
          )
          continue
        }

        // TRAVA RÍGIDA DE DISPARO (EVENT-DRIVEN APENAS - PROMPT 1 DO USUÁRIO & SILÊNCIO ATIVO):
        // 1. Antes de disparar qualquer resposta, o sistema DEVE verificar se a última mensagem do chat foi enviada pelo cliente.
        //    Se a última mensagem já foi do próprio bot/IA, o sistema DEVE BLOQUEAR qualquer novo envio automático.
        // 2. Se a conversa estiver marcada como encerrada/concluída ("Aguardando Cliente / Concluído") e NÃO houver nova mensagem inbound
        //    do cliente depois do encerramento, BLOQUEAR qualquer novo disparo automático da IA.
        let isLastMsgFromBotCron = false
        let isConversationClosedCron = false
        try {
          const recentChatCron = $app.findRecordsByFilter(
            'whatsapp_messages',
            `phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}'`,
            '-created',
            10,
            0,
          )
          if (recentChatCron && recentChatCron.length > 0) {
            recentChatCron.sort((a, b) => {
              const tA = new Date(
                a.getString('message_time') || a.getString('created') || 0,
              ).getTime()
              const tB = new Date(
                b.getString('message_time') || b.getString('created') || 0,
              ).getTime()
              return tB - tA
            })
            const absoluteLastCron = recentChatCron[0]
            if (absoluteLastCron && absoluteLastCron.id !== latestRec.id) {
              const dirCron = absoluteLastCron.getString('direction')
              const metaCron = absoluteLastCron.get('meta') || {}
              const isBotCron =
                dirCron === 'outbound' &&
                (metaCron.origin === 'ai_agent' ||
                  metaCron.auto_reply === true ||
                  metaCron.auto_replied === true ||
                  metaCron.via === 'evolution_polling' ||
                  metaCron.via === 'evolution_polling_cron' ||
                  metaCron.via === 'evolution_sync' ||
                  metaCron.via === 'manual_ai_reply')
              if (isBotCron) {
                isLastMsgFromBotCron = true
              }
            }

            // Verificar se a conversa foi encerrada
            let closedTimeCron = 0
            for (let ci = 0; ci < recentChatCron.length; ci++) {
              const r = recentChatCron[ci]
              if (r.id === latestRec.id) continue
              const rStatus = r.getString('status')
              const rMeta = r.get('meta') || {}
              if (
                rStatus === 'concluido' ||
                rMeta.conversation_closed === true ||
                rMeta.chat_intent === 'ENCERRADO' ||
                rMeta.closing_reason === 'satisfacao_agradecimento'
              ) {
                closedTimeCron = new Date(
                  r.getString('message_time') || r.getString('created') || 0,
                ).getTime()
                break
              }
            }

            if (closedTimeCron > 0) {
              const currentInboundTime = new Date(
                latestRec.getString('message_time') || latestRec.getString('created') || Date.now(),
              ).getTime()
              if (currentInboundTime <= closedTimeCron) {
                isConversationClosedCron = true
              }
            }
          }
        } catch (chkLastCronErr) {
          console.warn('[whatsapp_cron] Erro ao checar última mensagem do chat:', chkLastCronErr)
        }

        if (isConversationClosedCron) {
          console.log(
            `[whatsapp_cron] BLOQUEIO DE DISPARO: conversa de ${pPhone} está em "Aguardando Cliente / Concluído". Disparo bloqueado por conversa encerrada.`,
          )
          continue
        }

        if (isLastMsgFromBotCron) {
          console.log(
            `[whatsapp_cron] BLOQUEIO DE DISPARO: última mensagem do chat de ${pPhone} já é do bot. Disparo autônomo cancelado.`,
          )
          continue
        }

        // CORREÇÃO 1: MARCA ATÔMICA DE CLAIM (IDEMPOTÊNCIA) NO CRON DO POLLING
        let isAlreadyClaimedCron = false
        try {
          const freshInboundRec = $app.findRecordById('whatsapp_messages', latestRec.id)
          const freshMeta = freshInboundRec.get('meta') || {}
          if (freshMeta.ai_claimed === true && freshMeta.claimed_at) {
            const claimedTimeMs = new Date(freshMeta.claimed_at).getTime()
            if (!isNaN(claimedTimeMs) && Date.now() - claimedTimeMs < 10 * 60 * 1000) {
              isAlreadyClaimedCron = true
            }
          }

          if (!isAlreadyClaimedCron) {
            freshMeta.ai_claimed = true
            freshMeta.claimed_at = new Date().toISOString()
            freshMeta.claimed_by = 'whatsapp_evolution_polling_cron'
            freshInboundRec.set('meta', freshMeta)
            $app.save(freshInboundRec)
            latestRec.set('meta', freshMeta)
          }
        } catch (claimErr) {
          console.warn('[whatsapp_cron] Erro ao gravar claim de IA na mensagem:', claimErr)
        }

        if (isAlreadyClaimedCron) {
          console.log(
            '[whatsapp_cron claim] mensagem já em processamento por outro caminho, abortando',
          )
          continue
        }

        const lowerContent = (latest.content || '').toLowerCase()
        const isClientAuth = Boolean(latest.clientId)

        // Deduplicação / identificação idêntica ao webhook
        const cpfCnpjRegexCron =
          /\b(\d{3}\.?\d{3}\.?\d{3}-?\d{2}|\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})\b/
        const phoneRegexCron = /\b(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?(?:9\s?)?\d{4}[-\s]?\d{4}\b/
        const hasProvidedIdentityDataCron =
          cpfCnpjRegexCron.test(latest.content || '') ||
          phoneRegexCron.test(latest.content || '') ||
          lowerContent.includes('meu nome é') ||
          lowerContent.includes('me chamo') ||
          lowerContent.includes('sou o ') ||
          lowerContent.includes('sou a ')

        let hasPreviousIdentificationCron = false
        try {
          const recentPhoneMsgsCron = $app.findRecordsByFilter(
            'whatsapp_messages',
            `phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}'`,
            '-created',
            10,
            0,
          )
          if (recentPhoneMsgsCron && recentPhoneMsgsCron.length > 0) {
            for (let rci = 0; rci < recentPhoneMsgsCron.length; rci++) {
              const rm = recentPhoneMsgsCron[rci]
              if (rm.getString('status') === 'identificado') {
                hasPreviousIdentificationCron = true
                break
              }
              const rmMeta = rm.get('meta') || {}
              if (
                rmMeta.client_identified === true ||
                rmMeta.validation_status === 'IDENTIFICADO'
              ) {
                hasPreviousIdentificationCron = true
                break
              }
            }
          }
        } catch (_) {}

        const isIdentifiedNowCron =
          isClientAuth || hasPreviousIdentificationCron || hasProvidedIdentityDataCron

        const isMeetingIntentCron =
          lowerContent.includes('reuniao') ||
          lowerContent.includes('reunião') ||
          lowerContent.includes('agendar') ||
          lowerContent.includes('horario') ||
          lowerContent.includes('horário') ||
          lowerContent.includes('marcar')

        const asksFiscal =
          !isMeetingIntentCron &&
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

        const sendCronReply = (text, targetStatus) => {
          try {
            let outContent = String(text || '').slice(0, 5000)

            // 1. DISPARAR CHAMADA HTTP REAL À EVOLUTION API ANTES DE QUALQUER GRAVAÇÃO NO BANCO
            let isSent = false
            let evoStatusCode = 0
            let evoRawBody = ''
            const sendUrl = `${baseUrl}/message/sendText/${encodeURIComponent(instanceName)}`

            console.log(
              `[whatsapp_cron] Disparando auto-reply para Evolution API: ${sendUrl} (número: ${pPhone}, tamanho: ${outContent.length} chars)`,
            )

            try {
              // Rota técnica da Evolution API:
              // POST /message/sendText/{instancia}
              // Header: apikey
              // Payload: { "number": "55XX9XXXXXXXX", "text": "..." }
              const evoSendPayload = {
                number: pPhone,
                text: outContent,
              }
              const sRes = $http.send({
                url: sendUrl,
                method: 'POST',
                headers: { 'Content-Type': 'application/json', apikey: apiToken },
                body: JSON.stringify(evoSendPayload),
                timeout: 25,
              })
              evoStatusCode = sRes.statusCode || 0
              evoRawBody = (sRes.raw || '').toString()

              if (evoStatusCode >= 200 && evoStatusCode < 300) {
                isSent = true
                console.log(
                  `[whatsapp_cron] Evolution API respondeu HTTP ${evoStatusCode} (sucesso) para ${pPhone}.`,
                )
              } else {
                console.error(
                  `[whatsapp_cron] FALHA Evolution API ao enviar para ${pPhone}: HTTP ${evoStatusCode}. Resposta JSON retornado pela Evolution API: ${evoRawBody.slice(0, 500)}`,
                )
              }
            } catch (cronSendErr) {
              console.error(
                `[whatsapp_cron] Exceção de rede ao chamar Evolution API para ${pPhone}:`,
                cronSendErr,
              )
              evoRawBody = (cronSendErr && cronSendErr.message) || String(cronSendErr)
            }

            // 2. GRAVAÇÃO INDIVIDUAL DO REGISTRO OUTBOUND (NUNCA USA BATCH)
            const nowIso = new Date().toISOString()
            const outRec = new Record(msgCol)
            outRec.set('phone', pPhone)
            outRec.set('contact_name', latest.contactName || 'Contato WhatsApp')
            if (latest.clientId) outRec.set('client_id', latest.clientId)
            outRec.set('direction', 'outbound')
            outRec.set('content', outContent)
            outRec.set('classification', latest.clientId ? 'cliente_atual' : 'desconhecido')
            outRec.set('priority', 'baixa')
            outRec.set('status', isSent ? 'sent' : 'failed')
            outRec.set('read', true)
            outRec.set('message_time', nowIso)

            const isClosingText =
              /\[INTENCAO:\s*ENCERRADO\]/i.test(text || '') ||
              (text || '').toLowerCase().includes('por nada! fico à disposição') ||
              (text || '').toLowerCase().includes('por nada! fico a disposicao') ||
              (text || '').toLowerCase().includes('disponha! qualquer dúvida') ||
              (text || '').toLowerCase().includes('disponha! qualquer duvida') ||
              (text || '').toLowerCase().includes('fico à disposição. um abraço')

            const metaObj = {
              origin: 'ai_agent',
              auto_reply: true,
              via: 'evolution_polling_cron',
              agent: usedAgentSlug || 'agente-atendimento',
              sent_at: nowIso,
              status_code: evoStatusCode,
              chat_intent: isClosingText ? 'ENCERRADO' : 'EM_ANDAMENTO',
              conversation_closed: isClosingText,
              closing_reason: isClosingText ? 'satisfacao_agradecimento' : undefined,
            }
            if (!isSent && evoRawBody) {
              metaObj.gateway_error = evoRawBody.slice(0, 500)
            }
            outRec.set('meta', metaObj)
            $app.save(outRec)

            // 3. Atualizar mensagem de entrada correspondente de forma individual
            try {
              if (isClosingText) {
                latestRec.set('status', 'concluido')
                const curM = latestRec.get('meta') || {}
                curM.conversation_closed = true
                curM.chat_intent = 'ENCERRADO'
                curM.closing_reason = 'satisfacao_agradecimento'
                latestRec.set('meta', curM)
              } else {
                latestRec.set('status', targetStatus || 'triada')
              }
              $app.save(latestRec)
            } catch (updLatestErr) {
              console.warn(
                '[whatsapp_cron] Erro ao atualizar status da mensagem inbound:',
                updLatestErr,
              )
            }

            if (isSent) {
              autoRepliesTriggered++
            }
          } catch (cronReplyErr) {
            console.warn(
              `[whatsapp_cron] Erro ao processar auto-reply para ${pPhone} (motivo=${(cronReplyErr && cronReplyErr.message) || String(cronReplyErr)}):`,
              cronReplyErr,
            )
          }
        }

        if (!isIdentifiedNowCron && asksFiscal) {
          let isConsecutiveLgpdDupCron = false
          try {
            const lastOutsCron = $app.findRecordsByFilter(
              'whatsapp_messages',
              `(phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}') && direction = 'outbound'`,
              '-message_time',
              5,
              0,
            )
            if (lastOutsCron && lastOutsCron.length > 0) {
              const prevTxtCron = (lastOutsCron[0].getString('content') || '').toLowerCase()
              const prevMetaCron = lastOutsCron[0].get('meta') || {}
              if (
                prevMetaCron.agent === 'lgpd_refusal' ||
                prevTxtCron.includes('por motivos de segurança e conformidade com a lgpd')
              ) {
                isConsecutiveLgpdDupCron = true
              }
            }
          } catch (_) {}

          if (isConsecutiveLgpdDupCron) {
            console.log(`[whatsapp_cron] Resposta LGPD consecutiva BLOQUEADA para ${pPhone}.`)
            try {
              latestRec.set('status', 'triada')
              $app.save(latestRec)
            } catch (_) {}
            continue
          }

          const LGPD_MSG =
            'Por motivos de segurança e conformidade com a LGPD, preciso que você confirme sua identidade no nosso canal seguro antes de prosseguir com dados fiscais sensíveis.'
          sendCronReply(LGPD_MSG, 'triada')
          continue
        }

        const isCritical =
          /(lan[çc]amento\s+cont[áa]bil|lan[çc]ar\s+nota|emitir\s+guia|guia\s+das|darf|imposto\s+de\s+renda|declarar|rescis[ãa]o|recis[ãa]o)/i.test(
            latest.content || '',
          )

        if (isCritical) {
          try {
            const queueCol = $app.findCollectionByNameOrId('ai_action_queue')
            const actionEntry = new Record(queueCol)
            actionEntry.set('action_type', 'orientacao_tributaria')
            actionEntry.set('title', `Demanda crítica: "${latest.content.slice(0, 60)}"`)
            actionEntry.set('whatsapp_message_id', latestRec.id)
            if (latest.clientId) actionEntry.set('client_id', latest.clientId)
            actionEntry.set('status', 'pending_review')
            $app.save(actionEntry)
          } catch (qErr) {
            console.warn('[whatsapp_cron] Erro ao criar ai_action_queue:', qErr)
          }

          const critMsg = `Olá, ${latest.contactName || 'tudo bem'}! Recebemos sua solicitação sobre rotinas fiscais e contábeis. Por normas de validação humana obrigatória do nosso escritório ("Ô Vila!"), nossa equipe técnica já foi notificada para analisar e retornaremos em breve!`
          sendCronReply(critMsg, 'encaminhada')
          continue
        }

        // Checar se já existe mensagem outbound anterior na conversa para travar re-saudação (Prompt 2)
        let hasPriorOutboundsCron = false
        try {
          const pOutsCron = $app.findRecordsByFilter(
            'whatsapp_messages',
            `(phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}') && direction = 'outbound'`,
            '-created',
            1,
            0,
          )
          if (pOutsCron && pOutsCron.length > 0) hasPriorOutboundsCron = true
        } catch (_) {}

        let replyContent = ''
        let usedAgentSlug = 'agente-atendimento'

        if (defaultAdminId && latest.content) {
          const statusValidationStr = isIdentifiedNowCron ? 'IDENTIFICADO' : 'NÃO_IDENTIFICADO'
          const triagePrompt = `[MENSAGEM RECEBIDA VIA WHATSAPP - POLLING CRON]
Remetente: ${latest.contactName || 'Desconhecido'} (${pPhone})
Classificação da Base: ${isClientAuth ? 'CLIENTE_ATUAL' : 'DESCONHECIDO'}
Status de Validação Cadastral: ${statusValidationStr}
Cliente Autenticado: ${isClientAuth ? 'SIM' : 'NÃO'}
Conversa em Andamento: ${hasPriorOutboundsCron ? 'SIM (PROIBIDO RE-SAUDAR / PROIBIDO DIZER OLÁ OU BOAS-VINDAS)' : 'NÃO (PRIMEIRA MENSAGEM DO CHAT)'}
Mensagem: "${latest.content}"

DIRETRIZES DO AGENTE DE ATENDIMENTO E TRIAGEM (VILAMAIOR CONTABILIDADE - Ô VILA!):
1. REGRA ABSOLUTA DE NÃO RE-SAUDAÇÃO:
   ${hasPriorOutboundsCron ? '- ATENÇÃO: CONVERSA EM ANDAMENTO! NUNCA repita a saudação inicial ("Olá", "Aqui é o Ô Vila", "Como posso ajudar hoje?"). Prossiga DIRETO ao assunto respondendo o que o cliente disse.' : '- Esta é a PRIMEIRA mensagem: acolha cordialmente e pergunte o objetivo.'}
2. MEMÓRIA DE ESTADO E FLUXO DE CONCLUSÃO DE AGENDAMENTO (REUNIÃO):
   - Passo 1 (Captura): O cliente informa que quer reunião / data / horário (ex: "amanhã às 8:30" ou "revisão de documentos").
   - Passo 2 (Confirmação Direta): Se o cliente já informou data, horário ou objetivo, NÃO torne a perguntar o que ele já disse.
   - Passo 3 (Fechamento e Escalamento): Assim que o cliente fornecer a preferência (ex: "Manhã"), CONSOLIDE IMEDIATAMENTE, dispare [ESCALONAR: REUNIAO] e envie a mensagem de confirmação final exata:
     "Perfeito, [Nome]! Sua reunião para [Data/Horário e Assunto] está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes."
3. STATUS IDENTIFICADO E LGPD:
   - Status atual: ${statusValidationStr}. Se o cliente forneceu Nome, CPF/CNPJ ou Telefone, considere-o IDENTIFICADO e avance direto sem pedir cadastro.
   - Proibido loop de LGPD ou re-perguntas desnecessárias se o dado já foi entregue. Validação rígida LGPD apenas para dados fiscais confidenciais pedidos sem identificação.
4. REGRAS RÍGIDAS:
   - Responda com cordialidade, simpatia, precisão e clareza para leitura rápida no WhatsApp.`

          try {
            console.log(
              `[whatsapp_cron] Invocando agente 'agente-atendimento' para ${pPhone} (mensagem: "${latest.content.slice(0, 40)}")...`,
            )
            const agentRes = $ai.agent('agente-atendimento').chat({
              user_id: defaultAdminId,
              message: triagePrompt,
            })
            replyContent = (agentRes && agentRes.content ? agentRes.content : '').trim()
            if (replyContent) {
              console.log(
                `[whatsapp_cron] Agente 'agente-atendimento' respondeu com sucesso para ${pPhone} (${replyContent.length} chars).`,
              )
            }
          } catch (agentErr) {
            console.warn(
              `[whatsapp_cron] Falha ao invocar agente-atendimento para ${pPhone}:`,
              agentErr,
            )
            // Fallback para agente operacional 'o-vila'
            try {
              console.log(`[whatsapp_cron] Tentando fallback para agente 'o-vila' (${pPhone})...`)
              const fallbackRes = $ai.agent('o-vila').chat({
                user_id: defaultAdminId,
                message: triagePrompt,
              })
              replyContent = (fallbackRes && fallbackRes.content ? fallbackRes.content : '').trim()
              if (replyContent) {
                usedAgentSlug = 'o-vila'
                console.log(
                  `[whatsapp_cron] Agente fallback 'o-vila' respondeu com sucesso para ${pPhone}.`,
                )
              }
            } catch (fbErr) {
              console.error(
                `[whatsapp_cron] Fallback 'o-vila' também falhou para ${pPhone}:`,
                fbErr,
              )
            }
          }

          // Registrar no ai_usage_logs se houve resposta da IA
          if (replyContent) {
            try {
              const aiUsageCol = $app.findCollectionByNameOrId('ai_usage_logs')
              const usageRec = new Record(aiUsageCol)
              usageRec.set('agent_slug', usedAgentSlug)
              if (defaultAdminId) usageRec.set('user_id', defaultAdminId)
              if (latest.clientId) usageRec.set('client_id', latest.clientId)
              usageRec.set('action_type', 'whatsapp_auto_reply')
              usageRec.set('accessed_data', {
                phone: pPhone,
                name: latest.contactName,
                is_auth: isClientAuth,
                via: 'evolution_polling_cron',
              })
              usageRec.set('input_summary', latest.content.slice(0, 500))
              usageRec.set('output_summary', replyContent.slice(0, 500))
              usageRec.set('status', 'success')
              $app.save(usageRec)
            } catch (uErr) {
              console.warn('[whatsapp_cron] Erro ao gravar ai_usage_logs:', uErr)
            }
          }
        } else {
          console.warn(
            `[whatsapp_cron] defaultAdminId ausente ou content vazio para ${pPhone}; auto-reply usará default_greeting.`,
          )
        }

        // Detectar agendamento de reunião no Cron
        const isMeetingScheduledCron =
          replyContent.includes('[ESCALONAR: REUNIAO]') ||
          /\[DADOS_AGENDAMENTO:.*?\]/i.test(replyContent) ||
          (replyContent.includes('está anotada') &&
            (replyContent.includes('reunião') || replyContent.includes('reuniao')))

        if (isMeetingScheduledCron) {
          let cName = latest.contactName || pPhone
          let cSubject = 'Reunião com Cliente'
          let cDate = 'amanhã'
          let cTime = '10:00'

          const tagMatch = replyContent.match(/\[DADOS_AGENDAMENTO:\s*(\{.*?\})\]/i)
          if (tagMatch) {
            try {
              const parsed = JSON.parse(tagMatch[1])
              if (parsed.nome) cName = parsed.nome
              if (parsed.assunto) cSubject = parsed.assunto
              if (parsed.data) cDate = parsed.data
              if (parsed.horario) cTime = parsed.horario
            } catch (_) {}
          }

          const fullCronText = latest.content + ' ' + replyContent
          if (fullCronText.match(/(\d{1,2}:\d{2})/)) {
            cTime = fullCronText.match(/(\d{1,2}:\d{2})/)[1]
          }
          if (
            fullCronText.match(
              /(abertura|imposto|fiscal|declaracao|declaração|contrato|revisão|revisao|duvida|dúvida|alinhamento)/i,
            )
          ) {
            const sm = fullCronText.match(/(?:sobre|de|assunto:?)\s+([^.,\n]{3,40})/i)
            if (sm) cSubject = sm[1].trim()
          }

          let apptSavedCron = false
          try {
            const nowD = new Date()
            let targetD = new Date()
            const lowerD = cDate.toLowerCase()
            if (lowerD.includes('amanhã') || lowerD.includes('amanha')) {
              targetD.setDate(targetD.getDate() + 1)
            } else {
              const dmy = cDate.match(/(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?/)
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
            const tm = cTime.match(/(\d{1,2})(?:[:hH](\d{2}))?/)
            if (tm) {
              hour = parseInt(tm[1], 10)
              minute = tm[2] ? parseInt(tm[2], 10) : 0
            }
            targetD.setHours(hour, minute, 0, 0)
            const startIso = targetD.toISOString()
            const endIso = new Date(targetD.getTime() + 60 * 60 * 1000).toISOString()

            const apptCol = $app.findCollectionByNameOrId('appointments')
            const apptRec = new Record(apptCol)
            apptRec.set('title', `Reunião: ${cName} - ${cSubject}`.slice(0, 200))
            apptRec.set(
              'description',
              `Agendamento via Agente WhatsApp ("Ô Vila").\nCliente: ${cName}\nTelefone: ${pPhone}\nAssunto: ${cSubject}\nHorário Solicitado: ${cDate} às ${cTime}\nOrigem: WhatsApp / IA\nStatus: Aguardando confirmação da equipe.`,
            )
            apptRec.set('start_date', startIso)
            apptRec.set('end_date', endIso)
            if (latest.clientId) apptRec.set('client_id', latest.clientId)
            if (defaultAdminId) apptRec.set('created_by', defaultAdminId)
            apptRec.set('status', 'pendente')
            apptRec.set('pauta_origem', `WhatsApp (${pPhone}) / IA`)
            apptRec.set('pauta_gerada_ia', true)
            $app.save(apptRec)
            apptSavedCron = true
            console.log('[whatsapp_cron] Agendamento REAL gravado no banco! ID:', apptRec.id)
          } catch (cApptErr) {
            console.error('[whatsapp_cron] FALHA ao gravar compromisso:', cApptErr)
            apptSavedCron = false
          }

          if (!apptSavedCron) {
            replyContent = `Olá, ${cName || 'tudo bem'}! Tivemos uma oscilação técnica ao registrar sua reunião no sistema neste momento. Nossa equipe foi notificada e entrará em contato com você em instantes para confirmar o agendamento.`
          } else {
            if (!replyContent.includes('está anotada') && !replyContent.includes('esta anotada')) {
              replyContent = `Perfeito, ${cName}! Sua reunião para ${cDate} às ${cTime} sobre ${cSubject} está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes.`
            }
          }
        }

        const hasCloseTagCron = /\[INTENCAO:\s*ENCERRADO\]/i.test(replyContent)
        const lowerReplyCron = replyContent.toLowerCase()
        const isClosingCron =
          hasCloseTagCron ||
          lowerReplyCron.includes('por nada! fico à disposição') ||
          lowerReplyCron.includes('por nada! fico a disposicao') ||
          lowerReplyCron.includes('disponha! qualquer dúvida') ||
          lowerReplyCron.includes('disponha! qualquer duvida') ||
          lowerReplyCron.includes('fico à disposição. um abraço')

        let cleanedReplyCron = replyContent
          .replace(/\[INTENCAO:\s*ENCERRADO\]/gi, '')
          .replace(/\[DADOS_AGENDAMENTO:.*?\]/gi, '')
          .replace(/\[ESCALONAR:.*?\]/gi, '')
          .trim()

        // CORREÇÃO 2: CORTE DE SAUDAÇÃO NO CRON (DEFESA EM PROFUNDIDADE)
        if (hasPriorOutboundsCron && cleanedReplyCron) {
          const greetingPattern =
            /^(bom dia|boa tarde|boa noite|ol[áa]|olá,?\s*[^\s,.!]+[,.!]?|prezado[a]?)/i
          if (greetingPattern.test(cleanedReplyCron.trim())) {
            const cutIndex = cleanedReplyCron.search(/[.!?]/)
            if (cutIndex !== -1 && cutIndex < 120) {
              const sliced = cleanedReplyCron.slice(cutIndex + 1).trim()
              if (sliced.length > 0) {
                console.log(
                  `[whatsapp_cron] Anti-re-saudação ativado: removida saudação inicial de '${cleanedReplyCron.slice(0, cutIndex + 1)}'`,
                )
                cleanedReplyCron = sliced
              }
            }
          }
        }

        const defaultGreeting =
          config.getString('default_greeting') ||
          'Olá! Agradecemos o contato com a Vilamaior Contabilidade. Sua mensagem foi recebida e nossa equipe já está verificando.'
        const targetStatusCron = isClosingCron
          ? 'concluido'
          : isIdentifiedNowCron
            ? 'identificado'
            : 'triada'
        sendCronReply(cleanedReplyCron || defaultGreeting, targetStatusCron)
      }
    }

    // Ao fim de cada execução, logar apenas quando houve trabalho (mensagens
    // importadas ou auto-replies) — ciclos vazios não produzem log
    if (importedCount > 0 || autoRepliesTriggered > 0) {
      console.log(
        `[whatsapp_cron] Ciclo finalizado com sucesso: ${remoteMessages.length} mensagens remotas buscadas, ${importedCount} importadas, ${duplicatesCount} duplicadas ignoradas, ${autoRepliesTriggered} auto-replies disparados.`,
      )
    }
  } catch (cronErr) {
    console.error('[whatsapp_cron] Erro no job de cron:', cronErr)
  }
})
