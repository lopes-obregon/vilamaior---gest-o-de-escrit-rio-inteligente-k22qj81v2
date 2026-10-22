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
      'User-Agent': 'Vilamaior-WhatsApp-Sync/2.0',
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

    function normalizeBrPhoneCanonical(raw) {
      if (!raw) return ''
      let digits = String(raw).replace(/\D/g, '')
      if (!digits) return ''
      // Se vier com prefixo 55 internacional
      if (digits.startsWith('55') && digits.length >= 12) {
        digits = digits.slice(2)
      }
      // Se sobrou 10 ou 11 dígitos (DDD + 8 ou 9 dígitos)
      if (digits.length === 11) {
        return digits // ex: 6798707059 -> 67998707059 ou ddd + 9 digitos
      }
      if (digits.length === 10) {
        // Inserir 9 no número móvel (DDD + 9 + 8 dígitos) se DDD for válido
        const ddd = digits.slice(0, 2)
        const rest = digits.slice(2)
        return `${ddd}9${rest}`
      }
      return digits
    }

    function findClientMatch(rawDigits) {
      if (!rawDigits) return null
      const normInput = normalizeBrPhoneCanonical(rawDigits)
      const plainDigits = String(rawDigits).replace(/\D/g, '')

      for (let i = 0; i < clientMap.length; i++) {
        const c = clientMap[i]
        if (!c.phoneDigits) continue

        const normClient = normalizeBrPhoneCanonical(c.phoneDigits)

        // 1. Match canônico exato (DDI ignorado, 9º dígito normalizado no padrão brasileiro de 11 dígitos)
        if (normInput && normClient && normInput.length >= 10 && normInput === normClient) {
          return c
        }

        // 2. Match de dígitos brutos exatos
        if (plainDigits && c.phoneDigits && plainDigits === c.phoneDigits) {
          return c
        }

        // 3. Match com DDD obrigatório (mínimo 10 dígitos) - NUNCA comparar apenas os 8 últimos dígitos soltos
        if (normInput.length >= 10 && normClient.length >= 10) {
          if (normInput.slice(-10) === normClient.slice(-10)) {
            return c
          }
        }
      }
      return null
    }

    // 2. Buscar lista de chats / contatos na Evolution API
    // Tentativa 1: POST /chat/findChats/{instance} (Evolution v2 padrão)
    // Tentativa 2: GET /chat/findChats/{instance}
    // Tentativa 3: POST /chat/findContacts/{instance}
    // Tentativa 4: GET /chat/findContacts/{instance}
    let chatsList = []
    let fetchMethodUsed = ''
    let lastHttpError = ''
    const listAttempts = []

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
        console.log('[whatsapp_sync] Tentando listar conversas/contatos:', ep.method, ep.url)
        const sendOpts = {
          url: ep.url,
          method: ep.method,
          headers: headers,
          timeout: 25,
        }
        if (ep.body) sendOpts.body = ep.body

        const res = $http.send(sendOpts)
        const snippet = (res.raw || '').toString().slice(0, 150)
        listAttempts.push(`${ep.method} ${ep.url} -> HTTP ${res.statusCode}: ${snippet}`)
        console.log('[whatsapp_sync] Resposta chats HTTP', res.statusCode, 'trecho:', snippet)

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
          lastHttpError = `HTTP ${res.statusCode}: ${snippet}`
        }
      } catch (err) {
        const errMsg = (err && err.message) || String(err)
        lastHttpError = errMsg
        listAttempts.push(`${ep.method} ${ep.url} -> Erro: ${errMsg}`)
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

    // Logar 2 a 3 exemplos do objeto bruto para depuração (conforme instrução da task)
    if (chatsList.length > 0) {
      try {
        const sample1 = JSON.stringify(chatsList[0] || {}).slice(0, 300)
        const sample2 = chatsList[1] ? JSON.stringify(chatsList[1]).slice(0, 300) : null
        const sample3 = chatsList[2] ? JSON.stringify(chatsList[2]).slice(0, 300) : null
        console.log('[whatsapp_sync] Amostra contato 1:', sample1)
        if (sample2) console.log('[whatsapp_sync] Amostra contato 2:', sample2)
        if (sample3) console.log('[whatsapp_sync] Amostra contato 3:', sample3)
      } catch (_) {}
    }

    if (chatsList.length === 0) {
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
        success: false,
        synced_conversations: 0,
        imported_messages: 0,
        duplicates_skipped: 0,
        errors_count: 1,
        message:
          'Nenhuma conversa ou contato encontrado na Evolution API para sincronizar.' +
          (stateMsg || (lastHttpError ? ` Detalhes: ${lastHttpError}` : '')),
        details: listAttempts.slice(-3),
      })
    }

    // Helper para extrair remoteJid / JID legítimo do WhatsApp (terminando em @s.whatsapp.net ou número de 10-15 dígitos)
    function extractValidJid(rawJid, rawItem) {
      const candidates = [
        rawJid,
        rawItem && rawItem.remoteJid,
        rawItem && rawItem.jid,
        rawItem && rawItem.key && rawItem.key.remoteJid,
        rawItem && rawItem.id,
        rawItem && rawItem.number,
        rawItem && rawItem.phone,
      ]
      for (let c = 0; c < candidates.length; c++) {
        let val = candidates[c]
        if (!val) continue
        if (typeof val === 'number') val = String(val)
        if (typeof val !== 'string') continue
        val = val.trim()
        if (val.includes('@s.whatsapp.net')) return val
        // Telefone com DDI + DDD + número (mínimo 10 dígitos)
        const digits = val.replace(/\D/g, '')
        if (digits.length >= 10 && digits.length <= 15) {
          return `${digits}@s.whatsapp.net`
        }
      }
      return ''
    }

    // 3. Normalizar alvos de conversa (máximo 50 conversas mais recentes para performance)
    const targets = []
    const seenJids = {}

    for (let i = 0; i < chatsList.length && targets.length < 50; i++) {
      const item = chatsList[i]
      if (!item) continue

      // Extrair JID / RemoteJid em todas as variações conhecidas da Evolution, rejeitando IDs internos curtos
      let jid = extractValidJid(null, item)
      if (!jid) continue

      if (jid.includes('@g.us') || jid.includes('@broadcast') || jid.includes('status@broadcast')) {
        // Ignorar grupos e transmissões/status do WhatsApp
        continue
      }

      if (seenJids[jid]) continue
      seenJids[jid] = true

      const name =
        item.name ||
        item.pushName ||
        item.contactName ||
        item.verifiedName ||
        item.notify ||
        (item.contact && (item.contact.name || item.contact.pushName)) ||
        ''

      targets.push({
        jid: jid,
        name: typeof name === 'string' ? name.trim() : '',
        item: item,
      })
    }

    console.log(
      '[whatsapp_sync] Alvos de conversa após filtro individual (máx 50):',
      targets.length,
    )

    if (targets.length === 0) {
      return e.json(200, {
        success: false,
        synced_conversations: 0,
        imported_messages: 0,
        duplicates_skipped: 0,
        errors_count: 1,
        message:
          'Nenhum contato individual válido foi encontrado (todos eram grupos ou transmissões).',
      })
    }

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

    // Endpoints oficiais da Evolution API v2:
    // 1. Busca e filtro de mensagens: POST /chat/findMessages/{instanceName}
    // 2. Rota alternativa em algumas distribuições: POST /message/findMessages/{instanceName}
    // 3. Fallback: GET /chat/findChatByRemoteJid/{instanceName}?remoteJid=...
    const findMessagesChatUrl = `${baseUrl}/chat/findMessages/${encodeURIComponent(instanceName)}`
    const findMessagesMsgUrl = `${baseUrl}/message/findMessages/${encodeURIComponent(instanceName)}`
    const findChatByJidUrl = `${baseUrl}/chat/findChatByRemoteJid/${encodeURIComponent(instanceName)}`

    // Registro das últimas falhas HTTP de busca de mensagens para diagnóstico claro e sem vazamento de segredos
    let lastMsgHttpError = ''
    let loggedAttemptsCount = 0

    // Helper para sanitizar snippets de resposta (remove apikey, tokens e credenciais caso presentes)
    function sanitizeErrorSnippet(raw) {
      if (!raw) return ''
      return String(raw)
        .replace(
          /("?(?:apikey|api_token|token|authorization|password|secret)"?\s*[:=]\s*)"[^"]+"/gi,
          '$1"***"',
        )
        .replace(/(Bearer\s+)[a-zA-Z0-9_\-\.]+/gi, '$1***')
        .slice(0, 220)
    }

    // Helper para extrair lista de mensagens de qualquer formato de resposta da Evolution API v1/v2
    function parseMessagesResponse(rawRes) {
      if (!rawRes) return []
      let p = rawRes.json
      if (!p) {
        try {
          p = JSON.parse((rawRes.raw || '').toString() || '[]')
        } catch (_) {
          return []
        }
      }

      if (Array.isArray(p)) return p
      if (p && typeof p === 'object') {
        const rec =
          p.messages?.records ||
          p.messages ||
          p.records ||
          p.data ||
          p.result ||
          p.response ||
          (p.chat && (p.chat.messages || p.chat.records)) ||
          []
        if (Array.isArray(rec)) return rec
      }
      return []
    }

    // 4.1. Carregamento de mensagens da instância via POST /chat/findMessages (e /message/findMessages como fallback)
    // Na Evolution API v2, quando a busca por remoteJid não é suportada diretamente pelo banco prisma da instância
    // ou ignora o filtro, a busca global da instância retorna o repositório completo com paginação.
    // Lemos as páginas recentes para criar um índice local em memória indexado por remoteJid!
    let instanceWideMessages = []
    try {
      // Testar endpoints de listagem de mensagens da instância (POST /chat/findMessages e POST /message/findMessages)
      const globalEndpoints = [findMessagesChatUrl, findMessagesMsgUrl]
      let activeGlobalUrl = ''
      let initialRes = null

      for (let geIdx = 0; geIdx < globalEndpoints.length; geIdx++) {
        const candidateUrl = globalEndpoints[geIdx]
        try {
          const resCandidate = $http.send({
            url: candidateUrl,
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
              take: 100,
              limit: 100,
              page: 1,
            }),
            timeout: 15,
          })
          if (resCandidate.statusCode >= 200 && resCandidate.statusCode < 300) {
            activeGlobalUrl = candidateUrl
            initialRes = resCandidate
            break
          } else {
            console.warn(
              `[whatsapp_sync] Global probe em ${candidateUrl} -> HTTP ${resCandidate.statusCode}`,
            )
          }
        } catch (probeErr) {
          console.warn(`[whatsapp_sync] Global probe exceção em ${candidateUrl}:`, probeErr)
        }
      }

      if (
        initialRes &&
        activeGlobalUrl &&
        initialRes.statusCode >= 200 &&
        initialRes.statusCode < 300
      ) {
        let parsedInitial = null
        try {
          parsedInitial = JSON.parse((initialRes.raw || '').toString())
        } catch (_) {}

        const list = parseMessagesResponse(initialRes)
        if (Array.isArray(list) && list.length > 0) {
          instanceWideMessages = instanceWideMessages.concat(list)
        }

        // Checar se a resposta contém metadados de paginação (ex: { total: 1434, pages: 29, currentPage: 1 })
        let totalPages = 1
        if (parsedInitial && typeof parsedInitial === 'object') {
          const pInfo = parsedInitial.messages || parsedInitial
          if (pInfo.pages && Number(pInfo.pages) > 1) {
            totalPages = Number(pInfo.pages)
          } else if (pInfo.total && Number(pInfo.total) > 100) {
            totalPages = Math.ceil(Number(pInfo.total) / 100)
          }
        }

        // Detectar se a ordenação da API veio crescente (mensagens antigas na página 1)
        // Se for crescente, as mensagens mais recentes estarão nas últimas páginas!
        let isAscending = false
        if (list.length >= 2) {
          const tsFirst = Number(list[0]?.messageTimestamp || list[0]?.timestamp || 0)
          const tsLast = Number(
            list[list.length - 1]?.messageTimestamp || list[list.length - 1]?.timestamp || 0,
          )
          if (tsFirst > 0 && tsLast > 0 && tsLast >= tsFirst) {
            isAscending = true
          }
        }

        // Buscar páginas mais recentes (se crescente: últimas 6 páginas = ~600 mensagens mais recentes;
        // se decrescente: páginas 2 a 6)
        if (totalPages > 1) {
          const pagesToFetch = []
          if (isAscending) {
            for (let p = totalPages; p >= Math.max(1, totalPages - 5); p--) {
              if (p !== 1) pagesToFetch.push(p)
            }
          } else {
            for (let p = 2; p <= Math.min(totalPages, 6); p++) {
              pagesToFetch.push(p)
            }
          }

          for (let pi = 0; pi < pagesToFetch.length; pi++) {
            const pageNum = pagesToFetch[pi]
            try {
              const pageRes = $http.send({
                url: activeGlobalUrl,
                method: 'POST',
                headers: headers,
                body: JSON.stringify({
                  take: 100,
                  limit: 100,
                  page: pageNum,
                }),
                timeout: 15,
              })
              if (pageRes.statusCode >= 200 && pageRes.statusCode < 300) {
                const pageList = parseMessagesResponse(pageRes)
                if (Array.isArray(pageList) && pageList.length > 0) {
                  instanceWideMessages = instanceWideMessages.concat(pageList)
                }
              }
            } catch (pageErr) {
              console.warn(`[whatsapp_sync] Erro ao buscar página ${pageNum}:`, pageErr)
            }
          }
        }

        console.log(
          `[whatsapp_sync] Carregadas ${instanceWideMessages.length} mensagens da instância via ${activeGlobalUrl} (total páginas: ${totalPages}) para mapeamento estrito.`,
        )
      }
    } catch (gErr) {
      console.warn('[whatsapp_sync] Aviso na consulta global de mensagens:', gErr)
    }

    // Mapear instanceWideMessages por remoteJid / dígitos canônicos
    const messagesByJid = {}
    for (let g = 0; g < instanceWideMessages.length; g++) {
      const gm = instanceWideMessages[g]
      if (!gm) continue
      const gKey = gm.key || {}
      const gJid = (gKey.remoteJid || gm.remoteJid || '').toString().trim()
      if (!gJid || gJid.includes('@g.us') || gJid.includes('@broadcast')) continue
      const gDigits = gJid.replace(/@.*$/, '').replace(/\D/g, '')
      if (!gDigits || gDigits.length < 10) continue
      if (!messagesByJid[gDigits]) messagesByJid[gDigits] = []
      messagesByJid[gDigits].push(gm)
    }

    for (let i = 0; i < targets.length; i++) {
      const target = targets[i]
      const cleanDigits = target.jid.replace(/@.*$/, '').replace(/\D/g, '')
      if (!cleanDigits) continue

      // Identificar cliente vinculado na base do escritório
      const matchedClient = findClientMatch(cleanDigits)
      const clientId = matchedClient ? matchedClient.id : ''
      const contactDisplayName = (matchedClient && matchedClient.name) || target.name || cleanDigits

      // Verificar se temos mensagens para este contato no cache indexado da instância
      let remoteMsgs = messagesByJid[cleanDigits] || []
      // Também verificar variações de 10 vs 11 dígitos no índice local
      if (remoteMsgs.length === 0 && cleanDigits.length >= 10) {
        const last10 = cleanDigits.slice(-10)
        const allKeys = Object.keys(messagesByJid)
        for (let k = 0; k < allKeys.length; k++) {
          if (allKeys[k].endsWith(last10)) {
            remoteMsgs = messagesByJid[allKeys[k]] || []
            if (remoteMsgs.length > 0) break
          }
        }
      }

      let lastAttemptStatus =
        remoteMsgs.length > 0 ? `Cache global (${remoteMsgs.length} msgs)` : ''
      // JID oficial e variações
      const fullJid = target.jid.includes('@') ? target.jid : `${target.jid}@s.whatsapp.net`

      // Se ainda não temos mensagens da consulta ampla, tentar chamadas específicas por contato
      // Endpoints alinhados com Evolution API v2:
      // A) POST /chat/findMessages/{instance} com prisma where { remoteJid } (suportado por instâncias com mongo/db)
      // B) POST /message/findMessages/{instance} (singular v2 especificado no manual)
      // C) GET /chat/findChatByRemoteJid/{instance}?remoteJid=... (rota GET nativa do ChatRouter da Evolution v2)
      // D) POST /chat/findMessages/{instance} com { where: { key: { id } } } se target tiver lastMessage
      if (remoteMsgs.length === 0) {
        const attempts = [
          {
            name: 'POST /chat/findMessages (where.remoteJid)',
            url: findMessagesChatUrl,
            method: 'POST',
            body: JSON.stringify({
              where: {
                remoteJid: fullJid,
              },
              take: 25,
              limit: 25,
            }),
          },
          {
            name: 'POST /message/findMessages (Evolution API v2)',
            url: findMessagesMsgUrl,
            method: 'POST',
            body: JSON.stringify({
              remoteJid: fullJid,
              where: {
                remoteJid: fullJid,
              },
              take: 25,
              limit: 25,
            }),
          },
          {
            name: 'GET /chat/findChatByRemoteJid',
            url: `${findChatByJidUrl}?remoteJid=${encodeURIComponent(fullJid)}`,
            method: 'GET',
          },
        ]

        for (let aIdx = 0; aIdx < attempts.length; aIdx++) {
          const att = attempts[aIdx]
          try {
            const reqOpts = {
              url: att.url,
              method: att.method,
              headers: headers,
              timeout: 15,
            }
            if (att.body) reqOpts.body = att.body

            const res = $http.send(reqOpts)
            const snippet = sanitizeErrorSnippet((res.raw || '').toString())

            if (loggedAttemptsCount < 10) {
              console.warn(
                `[whatsapp_sync] Tentativa [${att.name}] para ${fullJid} -> HTTP ${res.statusCode}: ${snippet}`,
              )
              loggedAttemptsCount++
            }

            if (res.statusCode >= 200 && res.statusCode < 300) {
              const list = parseMessagesResponse(res)
              if (list.length > 0) {
                // FILTRAR RIGOROSAMENTE apenas mensagens que pertençam de fato a este remoteJid
                const filtered = []
                for (let l = 0; l < list.length; l++) {
                  const itemMsg = list[l]
                  const itemKey = (itemMsg && itemMsg.key) || {}
                  const itemJid = (itemKey.remoteJid || (itemMsg && itemMsg.remoteJid) || '')
                    .toString()
                    .trim()
                  if (itemJid && itemJid.includes('@s.whatsapp.net')) {
                    const itemDigits = itemJid.replace(/@.*$/, '').replace(/\D/g, '')
                    if (
                      itemDigits === cleanDigits ||
                      (cleanDigits.length >= 10 && itemDigits.endsWith(cleanDigits.slice(-10)))
                    ) {
                      filtered.push(itemMsg)
                    }
                  }
                }
                if (filtered.length > 0) {
                  remoteMsgs = filtered
                  lastAttemptStatus = `HTTP ${res.statusCode} via [${att.name}] (${filtered.length} msgs filtradas)`
                  break
                }
              }
            } else {
              lastAttemptStatus = `HTTP ${res.statusCode} via [${att.name}]: ${snippet}`
              lastMsgHttpError = lastAttemptStatus
            }
          } catch (callErr) {
            const errMsg = (callErr && callErr.message) || String(callErr)
            lastAttemptStatus = `Erro via [${att.name}]: ${errMsg}`
            lastMsgHttpError = lastAttemptStatus
            if (loggedAttemptsCount < 10) {
              console.warn(`[whatsapp_sync] Exceção em [${att.name}]:`, errMsg)
              loggedAttemptsCount++
            }
          }
        }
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

      if (remoteMsgs.length === 0) {
        for (let aIdx = 0; aIdx < attempts.length; aIdx++) {
          const att = attempts[aIdx]
          try {
            const reqOpts = {
              url: att.url,
              method: att.method,
              headers: headers,
              timeout: 15,
            }
            if (att.body) reqOpts.body = att.body

            const res = $http.send(reqOpts)
            const snippet = (res.raw || '').toString().slice(0, 180)

            // Log em nível warn apenas para as primeiras conversas para depuração detalhada sem poluir
            if (loggedAttemptsCount < 12) {
              console.warn(
                `[whatsapp_sync] Tentativa [${att.name}] para ${fullJid} -> HTTP ${res.statusCode}: ${snippet}`,
              )
              loggedAttemptsCount++
            }

            if (res.statusCode >= 200 && res.statusCode < 300) {
              const list = parseMessagesResponse(res)
              if (list.length > 0) {
                // FILTRAR RIGOROSAMENTE apenas mensagens que pertençam de fato a este remoteJid
                const filtered = []
                for (let l = 0; l < list.length; l++) {
                  const itemMsg = list[l]
                  const itemKey = (itemMsg && itemMsg.key) || {}
                  const itemJid = (itemKey.remoteJid || (itemMsg && itemMsg.remoteJid) || '')
                    .toString()
                    .trim()
                  if (itemJid && itemJid.includes('@s.whatsapp.net')) {
                    const itemDigits = itemJid.replace(/@.*$/, '').replace(/\D/g, '')
                    if (
                      itemDigits === cleanDigits ||
                      (cleanDigits.length >= 10 && itemDigits.endsWith(cleanDigits.slice(-10)))
                    ) {
                      filtered.push(itemMsg)
                    }
                  }
                }
                if (filtered.length > 0) {
                  remoteMsgs = filtered
                  lastAttemptStatus = `HTTP ${res.statusCode} via [${att.name}] (${filtered.length} msgs filtradas)`
                  break
                } else {
                  lastAttemptStatus = `HTTP ${res.statusCode} via [${att.name}] (retornou ${list.length} msgs mas nenhuma pertence ao JID ${cleanDigits})`
                }
              } else {
                lastAttemptStatus = `HTTP ${res.statusCode} via [${att.name}] (vazio)`
              }
            } else {
              lastAttemptStatus = `HTTP ${res.statusCode} via [${att.name}]: ${snippet}`
              lastMsgHttpError = lastAttemptStatus
            }
          } catch (callErr) {
            const errMsg = (callErr && callErr.message) || String(callErr)
            lastAttemptStatus = `Erro via [${att.name}]: ${errMsg}`
            lastMsgHttpError = lastAttemptStatus
            if (loggedAttemptsCount < 12) {
              console.warn(`[whatsapp_sync] Exceção em [${att.name}]:`, errMsg)
              loggedAttemptsCount++
            }
          }
        }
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

      // Se nenhuma mensagem foi encontrada para este alvo e todas as tentativas falharam
      if (remoteMsgs.length === 0) {
        totalErrors++
        continue
      }

      syncedConversations++

      // Processar cada mensagem encontrada
      for (let mIdx = 0; mIdx < remoteMsgs.length; mIdx++) {
        const m = remoteMsgs[mIdx]
        if (!m || typeof m !== 'object') continue

        const key = m.key || {}
        // Determinar direção com precisão a partir de key.fromMe
        const fromMe = key.fromMe !== undefined ? Boolean(key.fromMe) : Boolean(m.fromMe)
        const msgId = String(key.id || m.id || m.messageId || '')

        // Identificar o remoteJid real da própria mensagem (se disponível)
        let msgJid = (key.remoteJid || m.remoteJid || '').toString().trim()
        if (
          msgJid.includes('@g.us') ||
          msgJid.includes('@broadcast') ||
          msgJid.includes('status@broadcast')
        ) {
          // Descartar mensagens de grupos ou transmissões
          continue
        }

        let actualPhoneDigits = ''
        if (msgJid && msgJid.includes('@s.whatsapp.net')) {
          actualPhoneDigits = msgJid.replace(/@.*$/, '').replace(/\D/g, '')
        }

        // CRUCIAL: Se a mensagem NÃO tem remoteJid legítimo próprio e a busca não foi filtrada por JID no backend (ex: retornou dump geral de 1316 msgs),
        // NUNCA assumir cegamente o cleanDigits do alvo do loop!
        if (!actualPhoneDigits || actualPhoneDigits.length < 10) {
          if (cleanDigits && cleanDigits.length >= 10 && lastAttemptStatus.includes('HTTP 200')) {
            actualPhoneDigits = cleanDigits
            msgJid = fullJid
          } else {
            continue
          }
        }

        // Se a mensagem possui um remoteJid que NÃO corresponde à conversa atual,
        // só aceitar se tiver pelo menos 10 dígitos (DDD + número) para seu próprio número real!
        const msgDigits = actualPhoneDigits
        if (!msgDigits || msgDigits.length < 10) {
          continue
        }

        // Resolver o cliente correto para o REMETENTE REAL DA MENSAGEM (msgDigits), NÃO do target da iteração!
        const msgClient = findClientMatch(msgDigits)
        const msgClientId = msgClient ? msgClient.id : ''

        // Nome do remetente específico da mensagem, com fallback para o contato da conversa
        const msgPushName = (m.pushName || (key && key.participant) || '').toString().trim()
        const resolvedContactName =
          (msgClient && msgClient.name) ||
          msgPushName ||
          (msgDigits === cleanDigits ? target.name : '') ||
          msgDigits

        // Extrair texto da mensagem e dados de mídia em todos os nós conhecidos da Evolution
        let text = ''
        let syncMediaType = ''
        let syncMediaName = ''
        let syncMimetype = ''
        const msgObj = m.message || m
        if (typeof msgObj === 'string') {
          text = msgObj
        } else if (msgObj.conversation) {
          text = msgObj.conversation
        } else if (msgObj.extendedTextMessage && msgObj.extendedTextMessage.text) {
          text = msgObj.extendedTextMessage.text
        } else if (msgObj.imageMessage) {
          syncMediaType = 'image'
          text = msgObj.imageMessage.caption || '[Imagem]'
          syncMimetype = msgObj.imageMessage.mimetype || 'image/jpeg'
        } else if (msgObj.documentMessage) {
          syncMediaType = 'document'
          syncMediaName = msgObj.documentMessage.fileName || ''
          syncMimetype = msgObj.documentMessage.mimetype || 'application/pdf'
          text = msgObj.documentMessage.caption || msgObj.documentMessage.fileName || '[Documento]'
        } else if (msgObj.audioMessage) {
          syncMediaType = 'audio'
          syncMimetype = msgObj.audioMessage.mimetype || 'audio/ogg'
          text = '[Mensagem de Voz/Áudio]'
        } else if (msgObj.videoMessage) {
          syncMediaType = 'video'
          syncMimetype = msgObj.videoMessage.mimetype || 'video/mp4'
          text = msgObj.videoMessage.caption || '[Vídeo]'
        } else if (msgObj.buttonsResponseMessage?.selectedDisplayText) {
          text = msgObj.buttonsResponseMessage.selectedDisplayText
        } else if (msgObj.templateButtonReplyMessage?.selectedDisplayText) {
          text = msgObj.templateButtonReplyMessage.selectedDisplayText
        } else if (msgObj.listResponseMessage?.title) {
          text = msgObj.listResponseMessage.title
        } else if (m.text) {
          text = m.text
        } else if (m.content) {
          text = m.content
        }

        text = (text || '').trim()
        if (!text && !syncMediaType) continue
        if (!text && syncMediaType === 'image') text = '[Imagem]'
        if (!text && syncMediaType === 'document') text = '[Documento]'
        if (!text && syncMediaType === 'audio') text = '[Mensagem de Voz/Áudio]'

        // Timestamp da mensagem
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
        const dupKey1 = `${msgDigits}__${direction}__${text.slice(0, 80)}__${dateKey}`
        const dupKey2 = `${msgDigits}__${text.slice(0, 80)}`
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
          if (msgClientId) rec.set('client_id', msgClientId)
          rec.set('phone', msgDigits)
          rec.set('contact_name', resolvedContactName)
          rec.set('direction', direction)
          rec.set('content', text)
          rec.set('classification', msgClientId ? 'cliente_atual' : 'desconhecido')
          rec.set('priority', 'media')
          if (syncMediaType) rec.set('media_type', syncMediaType)
          if (syncMediaName) rec.set('media_name', syncMediaName)
          if (syncMimetype) rec.set('media_mimetype', syncMimetype)
          // Status: 'sent' se enviada por nós, 'recebida' se recebida do cliente
          rec.set('status', fromMe ? 'sent' : 'recebida')
          // Mensagens inbound recentes (últimas 48h) entram como NÃO LIDAS (read = false)
          // para irem para a fila de atendimento do operador humano.
          // Regra: mensagem inbound recente => read = false sempre.
          let msgTimestampMs = new Date(createdIso).getTime()
          if (isNaN(msgTimestampMs)) {
            const rawNum = Number(ts)
            if (!isNaN(rawNum) && rawNum > 0) {
              msgTimestampMs = rawNum < 1e12 ? rawNum * 1000 : rawNum
            } else {
              msgTimestampMs = Date.now()
            }
          } else if (msgTimestampMs < 1e12) {
            msgTimestampMs = msgTimestampMs * 1000
          }
          const nowMs = Date.now()
          // Se timestamp ausente ou absurdo (no futuro distante ou no passado além de 10 anos), usar data atual como fallback
          if (
            isNaN(msgTimestampMs) ||
            msgTimestampMs <= 0 ||
            msgTimestampMs > nowMs + 24 * 60 * 60 * 1000
          ) {
            msgTimestampMs = nowMs
          }
          const isRecentInbound = !fromMe && nowMs - msgTimestampMs <= 48 * 60 * 60 * 1000
          rec.set('read', !isRecentInbound)
          rec.set('meta', {
            origin: 'evolution_sync',
            message_id: msgId,
            remote_jid: msgJid,
            from_me: fromMe,
            push_name: msgPushName || null,
            synced_at: new Date().toISOString(),
            raw_timestamp: ts || null,
            gateway_payload: m,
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

    // Se nenhuma mensagem foi importada e houve erros, retornar resposta clara e honesta
    if (totalImported === 0 && totalDuplicates === 0) {
      const reasonMsg = lastMsgHttpError
        ? `Nenhuma mensagem pôde ser importada da Evolution API. Motivo: ${lastMsgHttpError}`
        : 'Nenhuma mensagem pôde ser importada. As conversas foram localizadas, mas a busca de histórico não retornou registros.'

      return e.json(200, {
        success: false,
        synced_conversations: syncedConversations,
        imported_messages: 0,
        duplicates_skipped: 0,
        errors_count: totalErrors > 0 ? totalErrors : targets.length,
        last_error: lastMsgHttpError || null,
        endpoint: findMessagesChatUrl,
        message: reasonMsg,
      })
    }

    return e.json(200, {
      success: true,
      synced_conversations: syncedConversations,
      imported_messages: totalImported,
      duplicates_skipped: totalDuplicates,
      errors_count: totalErrors,
      last_error: lastMsgHttpError || null,
      message:
        totalImported > 0
          ? `Sincronização concluída! ${totalImported} nova(s) mensagem(ns) importada(s) de ${syncedConversations} conversa(s).`
          : `Sincronização finalizada. Todas as conversas já estavam atualizadas (${totalDuplicates} mensagens já existentes no histórico).`,
    })
  },
  $apis.requireAuth(),
)
