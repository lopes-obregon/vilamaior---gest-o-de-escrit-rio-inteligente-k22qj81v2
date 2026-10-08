// Hook backend para sincronização de histórico de conversas do WhatsApp (Evolution API / Gateways)
// Rota: POST /backend/v1/whatsapp/sync
// Lê a configuração ativa em whatsapp_config, busca as conversas da instância
// e as últimas mensagens de cada uma, gravando na coleção whatsapp_messages sem duplicidades.

routerAdd(
  'POST',
  '/backend/v1/whatsapp/sync',
  (e) => {
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('auth required')

    // 1. Carregar configuração do WhatsApp
    let config = null
    try {
      const activeConfigs = $app.findRecordsByFilter(
        'whatsapp_config',
        'is_active = true',
        '-created',
        1,
        0,
      )
      if (activeConfigs.length > 0) {
        config = activeConfigs[0]
      } else {
        const anyConfigs = $app.findRecordsByFilter('whatsapp_config', '', '-created', 1, 0)
        if (anyConfigs.length > 0) config = anyConfigs[0]
      }
    } catch (cfgErr) {
      console.warn('[whatsapp_sync] Erro ao buscar config:', cfgErr)
    }

    if (!config) {
      return e.json(400, {
        success: false,
        error:
          'Configuração do WhatsApp não encontrada. Acesse Configurações > WhatsApp para configurar a URL e credenciais.',
      })
    }

    const provider = config.getString('provider') || 'none'
    if (provider === 'none') {
      return e.json(400, {
        success: false,
        error:
          'O provedor do WhatsApp está definido como "Estrutura pronta (conectar depois)". Altere para "Gateway próprio (Evolution / Z-API)" em Configurações > WhatsApp para sincronizar o histórico.',
      })
    }

    if (provider !== 'gateway') {
      return e.json(400, {
        success: false,
        error:
          'A sincronização de histórico está disponível para o Gateway próprio (Evolution API). Provedor atual: ' +
          provider,
      })
    }

    const apiUrl = (config.getString('api_url') || '').trim()
    const instanceName = (config.getString('instance_name') || '').trim()
    const apiToken = (config.getString('api_token') || '').trim()

    if (!apiUrl || !instanceName || !apiToken) {
      return e.json(400, {
        success: false,
        error:
          'Configurações incompletas da Evolution API (URL, instância ou API Key ausente). Verifique em Configurações > WhatsApp.',
      })
    }

    const baseUrl = apiUrl.replace(/\/+$/, '')
    const headers = {
      'Content-Type': 'application/json',
      apikey: apiToken,
      'User-Agent': 'Vilamaior-WhatsApp-Sync/1.0',
    }

    // Pré-carregar usuários para mapeamento rápido de client_id por telefone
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
      console.warn('[whatsapp_sync] Erro ao carregar usuários:', uErr)
    }

    function findClientMatch(digits) {
      if (!digits) return null
      for (let i = 0; i < clientMap.length; i++) {
        const c = clientMap[i]
        if (
          digits.endsWith(c.phoneDigits) ||
          c.phoneDigits.endsWith(digits) ||
          digits.includes(c.phoneDigits)
        ) {
          return c
        }
      }
      return null
    }

    // 2. Buscar lista de chats / contatos na Evolution API
    // Tentativa 1: POST /chat/findChats/{instance} (Evolution v2 padrão)
    // Tentativa 2: GET /chat/findChats/{instance} (Evolution v1 / v2 alternativo)
    // Tentativa 3: POST /chat/findContacts/{instance}
    // Tentativa 4: GET /chat/findContacts/{instance}
    let chatsList = []
    let fetchMethodUsed = ''
    let lastHttpError = ''

    const chatEndpoints = [
      {
        url: `${baseUrl}/chat/findChats/${encodeURIComponent(instanceName)}`,
        method: 'POST',
        body: '{}',
      },
      { url: `${baseUrl}/chat/findChats/${encodeURIComponent(instanceName)}`, method: 'GET' },
      {
        url: `${baseUrl}/chat/findContacts/${encodeURIComponent(instanceName)}`,
        method: 'POST',
        body: '{}',
      },
      { url: `${baseUrl}/chat/findContacts/${encodeURIComponent(instanceName)}`, method: 'GET' },
    ]

    for (let i = 0; i < chatEndpoints.length; i++) {
      const ep = chatEndpoints[i]
      try {
        console.log('[whatsapp_sync] Tentando listar conversas:', ep.method, ep.url)
        const sendOpts = {
          url: ep.url,
          method: ep.method,
          headers: headers,
          timeout: 25,
        }
        if (ep.body) sendOpts.body = ep.body

        const res = $http.send(sendOpts)
        console.log('[whatsapp_sync] Resposta chats HTTP', res.statusCode)

        if (res.statusCode >= 200 && res.statusCode < 300) {
          let parsed = res.json
          if (!parsed) {
            try {
              parsed = JSON.parse((res.raw || '').toString() || '[]')
            } catch (_) {
              parsed = []
            }
          }

          if (Array.isArray(parsed) && parsed.length > 0) {
            chatsList = parsed
            fetchMethodUsed = `${ep.method} ${ep.url}`
            break
          } else if (parsed && typeof parsed === 'object') {
            const arr = parsed.chats || parsed.contacts || parsed.data || parsed.records || []
            if (Array.isArray(arr) && arr.length > 0) {
              chatsList = arr
              fetchMethodUsed = `${ep.method} ${ep.url}`
              break
            }
          }
        } else {
          lastHttpError = `HTTP ${res.statusCode}: ${(res.raw || '').toString().slice(0, 200)}`
        }
      } catch (err) {
        lastHttpError = (err && err.message) || String(err)
        console.warn('[whatsapp_sync] Exceção ao consultar endpoint de chats:', ep.url, err)
      }
    }

    console.log(
      '[whatsapp_sync] Chats/Contatos encontrados:',
      chatsList.length,
      'via',
      fetchMethodUsed,
      'lastHttpError:',
      lastHttpError,
    )

    if (chatsList.length === 0) {
      // Se não encontrou chats via endpoints de lista, testar se a instância está conectada
      let stateMsg = ''
      try {
        const stateRes = $http.send({
          url: `${baseUrl}/instance/connectionState/${encodeURIComponent(instanceName)}`,
          method: 'GET',
          headers: headers,
          timeout: 10,
        })
        if (stateRes.statusCode >= 200 && stateRes.statusCode < 300) {
          const s = (stateRes.json && (stateRes.json.state || stateRes.json.instance?.state)) || ''
          if (s && s.toLowerCase() !== 'open') {
            stateMsg = ` A instância está com status "${s}". Escaneie o QR Code na Evolution para conectar.`
          }
        }
      } catch (_) {}

      return e.json(200, {
        success: true,
        synced_conversations: 0,
        imported_messages: 0,
        duplicates_skipped: 0,
        errors_count: 0,
        message:
          'Nenhuma conversa encontrada no WhatsApp da instância para importar.' +
          (stateMsg || (lastHttpError ? ` Detalhes: ${lastHttpError}` : '')),
      })
    }

    // 3. Normalizar alvos de conversa (máximo 50 conversas mais recentes para performance)
    const targets = []
    const seenJids = {}

    for (let i = 0; i < chatsList.length && targets.length < 50; i++) {
      const item = chatsList[i]
      if (!item) continue

      // Extrair JID / RemoteJid
      let jid =
        item.id ||
        item.remoteJid ||
        item.jid ||
        (item.key && item.key.remoteJid) ||
        item.number ||
        item.phone ||
        ''

      if (typeof jid !== 'string') continue
      jid = jid.trim()
      if (
        !jid ||
        jid.includes('@g.us') ||
        jid.includes('@broadcast') ||
        jid.includes('status@broadcast')
      ) {
        // Ignorar grupos e transmissões/status do WhatsApp
        continue
      }

      if (seenJids[jid]) continue
      seenJids[jid] = true

      const name =
        item.name ||
        item.pushName ||
        item.contactName ||
        (item.contact && item.contact.name) ||
        item.verifiedName ||
        ''

      targets.push({
        jid: jid,
        name: name,
        item: item,
      })
    }

    console.log(
      '[whatsapp_sync] Alvos de conversa após filtro individual (máx 50):',
      targets.length,
    )

    // 4. Carregar mensagens já existentes no banco para checar duplicatas em memória
    // Chave composta de unicidade: phone + content + direction + dateKey OU external_id
    const existingKeys = {}
    try {
      const existingRecords = $app.findRecordsByFilter('whatsapp_messages', '', '-created', 1500, 0)
      for (let i = 0; i < existingRecords.length; i++) {
        const r = existingRecords[i]
        const p = (r.getString('phone') || '').replace(/\D/g, '')
        const c = (r.getString('content') || '').trim()
        const d = r.getString('direction') || ''
        const cr = (r.getString('created') || '').slice(0, 16)
        if (p && c) {
          existingKeys[`${p}__${d}__${c.slice(0, 80)}__${cr}`] = true
          existingKeys[`${p}__${c.slice(0, 80)}`] = true
        }
        try {
          const meta = r.get('meta') || {}
          if (meta && meta.message_id) {
            existingKeys[`id_${meta.message_id}`] = true
          }
        } catch (_) {}
      }
    } catch (existErr) {
      console.warn('[whatsapp_sync] Erro ao ler mensagens existentes:', existErr)
    }

    // 5. Para cada conversa, buscar as últimas mensagens (~20 por conversa)
    const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
    let totalImported = 0
    let totalDuplicates = 0
    let totalErrors = 0
    let syncedConversations = 0

    // Endpoint preferido de busca de mensagens por conversa
    const findMessagesUrl = `${baseUrl}/chat/findMessages/${encodeURIComponent(instanceName)}`

    for (let i = 0; i < targets.length; i++) {
      const target = targets[i]
      const cleanDigits = target.jid.replace(/@.*$/, '').replace(/\D/g, '')
      if (!cleanDigits) continue

      // Identificar cliente vinculado
      const matchedClient = findClientMatch(cleanDigits)
      const clientId = matchedClient ? matchedClient.id : ''
      const contactDisplayName = (matchedClient && matchedClient.name) || target.name || cleanDigits

      // Tentar buscar mensagens dessa conversa na Evolution
      let remoteMsgs = []

      try {
        // Tentativa Evolution v2: POST /chat/findMessages/{instance} com where { key: { remoteJid } }
        const searchPayload = {
          where: {
            key: {
              remoteJid: target.jid,
            },
          },
          take: 25,
        }

        const msgRes = $http.send({
          url: findMessagesUrl,
          method: 'POST',
          headers: headers,
          body: JSON.stringify(searchPayload),
          timeout: 20,
        })

        if (msgRes.statusCode >= 200 && msgRes.statusCode < 300) {
          let p = msgRes.json
          if (!p) {
            try {
              p = JSON.parse((msgRes.raw || '').toString() || '[]')
            } catch (_) {
              p = []
            }
          }

          if (Array.isArray(p)) {
            remoteMsgs = p
          } else if (p && typeof p === 'object') {
            const records = p.messages?.records || p.messages || p.records || p.data || []
            if (Array.isArray(records)) remoteMsgs = records
          }
        } else if (msgRes.statusCode === 404 || msgRes.statusCode === 400) {
          // Tentativa alternativa com query param: GET /chat/findMessages/{instance}?remoteJid=...
          const altRes = $http.send({
            url: `${findMessagesUrl}?remoteJid=${encodeURIComponent(target.jid)}&take=25`,
            method: 'GET',
            headers: headers,
            timeout: 15,
          })
          if (altRes.statusCode >= 200 && altRes.statusCode < 300) {
            let p = altRes.json
            if (Array.isArray(p)) remoteMsgs = p
            else if (p && typeof p === 'object') {
              const records = p.messages?.records || p.messages || p.records || p.data || []
              if (Array.isArray(records)) remoteMsgs = records
            }
          }
        }
      } catch (fMsgErr) {
        console.warn(
          '[whatsapp_sync] Erro ao buscar mensagens de:',
          target.jid,
          fMsgErr && fMsgErr.message,
        )
      }

      // Se o target já veio do findChats com última mensagem (lastMessage) e remoteMsgs veio vazio
      if (
        remoteMsgs.length === 0 &&
        target.item &&
        (target.item.lastMessage || target.item.message)
      ) {
        const lm = target.item.lastMessage || target.item.message
        remoteMsgs = [lm]
      }

      if (remoteMsgs.length > 0) {
        syncedConversations++
      }

      // Processar cada mensagem encontrada
      for (let mIdx = 0; mIdx < remoteMsgs.length; mIdx++) {
        const m = remoteMsgs[mIdx]
        if (!m || typeof m !== 'object') continue

        const key = m.key || {}
        const fromMe = Boolean(key.fromMe || m.fromMe)
        const msgId = String(key.id || m.id || m.messageId || '')

        // Extrair texto da mensagem
        let text = ''
        const msgObj = m.message || m
        if (typeof msgObj === 'string') {
          text = msgObj
        } else if (msgObj.conversation) {
          text = msgObj.conversation
        } else if (msgObj.extendedTextMessage && msgObj.extendedTextMessage.text) {
          text = msgObj.extendedTextMessage.text
        } else if (msgObj.imageMessage) {
          text = msgObj.imageMessage.caption || '[Imagem]'
        } else if (msgObj.documentMessage) {
          text = msgObj.documentMessage.caption || msgObj.documentMessage.fileName || '[Documento]'
        } else if (msgObj.audioMessage) {
          text = '[Mensagem de Voz/Áudio]'
        } else if (msgObj.videoMessage) {
          text = msgObj.videoMessage.caption || '[Vídeo]'
        } else if (msgObj.buttonsResponseMessage?.selectedDisplayText) {
          text = msgObj.buttonsResponseMessage.selectedDisplayText
        } else if (m.text) {
          text = m.text
        } else if (m.content) {
          text = m.content
        }

        text = (text || '').trim()
        if (!text) continue

        // Timestamp
        let createdIso = new Date().toISOString()
        const ts = m.messageTimestamp || m.timestamp || (key && key.timestamp)
        if (ts) {
          const numTs = Number(ts)
          if (!isNaN(numTs)) {
            // Se for em segundos (epoch 10 dígitos), multiplicar por 1000
            const ms = numTs < 10000000000 ? numTs * 1000 : numTs
            const d = new Date(ms)
            if (!isNaN(d.getTime())) {
              createdIso = d.toISOString()
            }
          }
        }

        // Checar duplicatas
        const direction = fromMe ? 'outbound' : 'inbound'
        const dateKey = createdIso.slice(0, 16)
        const dupKey1 = `${cleanDigits}__${direction}__${text.slice(0, 80)}__${dateKey}`
        const dupKey2 = `${cleanDigits}__${text.slice(0, 80)}`
        const dupKeyId = msgId ? `id_${msgId}` : ''

        if (
          (dupKeyId && existingKeys[dupKeyId]) ||
          existingKeys[dupKey1] ||
          existingKeys[dupKey2]
        ) {
          totalDuplicates++
          continue
        }

        // Gravar nova mensagem na coleção whatsapp_messages
        try {
          const rec = new Record(msgCol)
          if (clientId) rec.set('client_id', clientId)
          rec.set('phone', cleanDigits)
          rec.set('contact_name', contactDisplayName)
          rec.set('direction', direction)
          rec.set('content', text)
          rec.set('classification', clientId ? 'cliente_atual' : 'desconhecido')
          rec.set('priority', 'media')
          rec.set('status', fromMe ? 'sent' : 'recebida')
          // Mensagens importadas do histórico antigo são marcadas como lidas para não sujar o contador
          rec.set('read', true)
          rec.set('meta', {
            origin: 'evolution_sync',
            message_id: msgId,
            synced_at: new Date().toISOString(),
            raw_timestamp: ts || null,
          })

          $app.save(rec)

          // Marcar chave como conhecida para evitar duplicar na mesma rodada
          if (dupKeyId) existingKeys[dupKeyId] = true
          existingKeys[dupKey1] = true
          existingKeys[dupKey2] = true

          totalImported++
        } catch (saveErr) {
          console.warn('[whatsapp_sync] Erro ao gravar mensagem:', saveErr)
          totalErrors++
        }
      }
    }

    console.log(
      `[whatsapp_sync] Concluído: conversas=${syncedConversations}, importadas=${totalImported}, duplicadas=${totalDuplicates}, erros=${totalErrors}`,
    )

    return e.json(200, {
      success: true,
      synced_conversations: syncedConversations,
      imported_messages: totalImported,
      duplicates_skipped: totalDuplicates,
      errors_count: totalErrors,
      message:
        totalImported > 0
          ? `Sincronização concluída! ${totalImported} nova(s) mensagem(ns) importada(s) de ${syncedConversations} conversa(s).`
          : `Sincronização finalizada. Todas as conversas já estavam atualizadas (${totalDuplicates} mensagens já existentes).`,
    })
  },
  $apis.requireAuth(),
)
