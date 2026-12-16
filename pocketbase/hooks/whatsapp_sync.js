// Hook backend para sincronização de histórico de conversas do WhatsApp (Evolution API / Gateways)
// Rota: POST /backend/v1/whatsapp/sync
// Lê a configuração ativa em whatsapp_config, busca as conversas da instância
// e as últimas mensagens de cada uma, gravando na coleção whatsapp_messages sem duplicidades.

routerAdd(
  'POST',
  '/backend/v1/whatsapp/sync',
  (e) => {
    try {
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
            const s =
              (stateRes.json && (stateRes.json.state || stateRes.json.instance?.state)) || ''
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

        if (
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
      // Chave composta de unicidade: message_id (primário) OU phone + direction + content + dateKey (minuto)
      const existingKeys = {}
      try {
        const existingRecords = $app.findRecordsByFilter(
          'whatsapp_messages',
          '',
          '-created',
          2000,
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
            // W1: chave por DIA — reimportações com created/message_time
            // diferentes no mesmo dia eram gravadas de novo (10–13x).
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
        console.warn('[whatsapp_sync] Erro ao ler mensagens existentes:', existErr)
      }

      // 5. Para cada conversa, buscar as últimas mensagens (~20 por conversa)
      const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
      let totalImported = 0
      let totalDuplicates = 0
      let totalErrors = 0
      let syncedConversations = 0
      const newlyImportedInboundList = []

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

          // Detectar ordenação e carregar as páginas mais relevantes.
          // Na Evolution API, page=1 traz os registros mais recentes por padrão OU mais antigos dependendo da versão.
          // Para garantir que cobrimos as mensagens recentes sem depender de hipótese de ordenação:
          // Se totalPages > 1:
          // 1. Buscamos as páginas 2, 3, 4, 5 (próximas de 1)
          // 2. Buscamos também as últimas páginas (totalPages, totalPages-1, totalPages-2) caso venha em ordem crescente
          if (totalPages > 1) {
            const pagesSet = {}
            // Primeiras páginas
            for (let p = 2; p <= Math.min(totalPages, 6); p++) {
              pagesSet[p] = true
            }
            // Últimas páginas (caso ordenação seja crescente)
            for (let p = totalPages; p >= Math.max(1, totalPages - 4); p--) {
              if (p !== 1) pagesSet[p] = true
            }

            const pagesToFetch = Object.keys(pagesSet).map((n) => Number(n))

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

        // Indexar também pela forma canônica BR
        const gCanon = normalizeBrPhoneCanonical(gDigits)
        if (gCanon && gCanon !== gDigits) {
          if (!messagesByJid[gCanon]) messagesByJid[gCanon] = []
          messagesByJid[gCanon].push(gm)
        }
      }

      for (let i = 0; i < targets.length; i++) {
        const target = targets[i]
        const cleanDigits = target.jid.replace(/@.*$/, '').replace(/\D/g, '')
        if (!cleanDigits) continue

        // Identificar cliente vinculado na base do escritório
        const matchedClient = findClientMatch(cleanDigits)
        const clientId = matchedClient ? matchedClient.id : ''
        const contactDisplayName =
          (matchedClient && matchedClient.name) || target.name || cleanDigits

        // Verificar se temos mensagens para este contato no cache indexado da instância
        const normTarget = normalizeBrPhoneCanonical(cleanDigits)
        let remoteMsgs =
          messagesByJid[cleanDigits] || (normTarget ? messagesByJid[normTarget] : []) || []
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
                  const normClean = normalizeBrPhoneCanonical(cleanDigits)
                  for (let l = 0; l < list.length; l++) {
                    const itemMsg = list[l]
                    const itemKey = (itemMsg && itemMsg.key) || {}
                    const itemJid = (itemKey.remoteJid || (itemMsg && itemMsg.remoteJid) || '')
                      .toString()
                      .trim()
                    if (itemJid && itemJid.includes('@s.whatsapp.net')) {
                      const itemDigits = itemJid.replace(/@.*$/, '').replace(/\D/g, '')
                      const normItem = normalizeBrPhoneCanonical(itemDigits)
                      if (
                        itemDigits === cleanDigits ||
                        (normClean && normItem && normClean === normItem) ||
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

        // Se nenhuma mensagem foi encontrada para este alvo e todas as tentativas falharam
        if (remoteMsgs.length === 0) {
          if (lastAttemptStatus && !lastAttemptStatus.includes('HTTP 200')) {
            totalErrors++
          }
          continue
        }

        syncedConversations++

        // Processar cada mensagem encontrada
        for (let mIdx = 0; mIdx < remoteMsgs.length; mIdx++) {
          const m = remoteMsgs[mIdx]
          if (!m || typeof m !== 'object') continue

          const key = m.key || {}
          // Determinar direção com precisão a partir de key.fromMe tolerante a múltiplos formatos
          let fromMe = key.fromMe !== undefined ? Boolean(key.fromMe) : Boolean(m.fromMe)
          if (m.from_me === true || key.from_me === true) fromMe = true
          const msgId = String(
            m.id ||
              (key && key.id) ||
              m.messageId ||
              m.message_id ||
              key.messageId ||
              key.message_id ||
              '',
          )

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
          // NUNCA aceitar "Você", "Voce" ou participante do próprio número como nome do contato
          const rawPushName = (m.pushName || '').toString().trim()
          const isValidPush =
            rawPushName &&
            rawPushName.toLowerCase() !== 'você' &&
            rawPushName.toLowerCase() !== 'voce' &&
            rawPushName.toLowerCase() !== 'interlocutor whatsapp'
          const targetValidName =
            target.name &&
            target.name.toLowerCase() !== 'você' &&
            target.name.toLowerCase() !== 'voce'
              ? target.name
              : ''
          const resolvedContactName =
            (msgClient && msgClient.name) ||
            (isValidPush ? rawPushName : '') ||
            (msgDigits === cleanDigits ? targetValidName : '') ||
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
            text =
              msgObj.documentMessage.caption || msgObj.documentMessage.fileName || '[Documento]'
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

          // 3. REFORÇO DE fromMe: se o texto for resposta padrão de bot, marcar como OUTBOUND
          if (!fromMe && isKnownBotText(text)) {
            fromMe = true
            console.log(
              `[whatsapp_sync] Mensagem reconhecida como resposta padrão de bot convertida para OUTBOUND para ${msgDigits}: "${text.slice(0, 40)}"`,
            )
          }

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

          // Checar duplicatas de forma precisa (idempotente)
          const direction = fromMe ? 'outbound' : 'inbound'
          // W1 (mesma causa raiz do cron/polling): createdIso usa 'T' e o banco
          // devolve espaço — sem normalizar, dupKey1/dupKey2 nunca batiam e o
          // sync regravava as mensagens. Normaliza 'T' -> ' ' + chave por dia.
          const isoDb = (s) => String(s || '').replace('T', ' ')
          const dateKey = isoDb(createdIso).slice(0, 16)
          const dupKey1 = `${msgDigits}__${direction}__${text.slice(0, 80)}__${dateKey}`
          const dupKey2 = `${msgDigits}__${direction}__${text.slice(0, 80)}__${isoDb(createdIso)}`
          const dupKeyDay = `${msgDigits}__${direction}__${text.slice(0, 80)}__dia_${isoDb(createdIso).slice(0, 10)}`
          const dupKeyId = msgId ? `id_${msgId}` : ''

          const isDuplicate = Boolean(
            (dupKeyId && existingKeys[dupKeyId]) ||
            existingKeys[dupKey2] ||
            existingKeys[dupKey1] ||
            existingKeys[dupKeyDay],
          )

          if (isDuplicate) {
            totalDuplicates++
            continue
          }

          // 1. GUARD DE ECO NO SYNC:
          let isSyncEcho = false
          try {
            const normContent = text
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .replace(/[^\w\s]/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()

            const recentDbMsgs = $app.findRecordsByFilter(
              'whatsapp_messages',
              `phone = '${msgDigits}' || phone ~ '${msgDigits.slice(-8)}'`,
              '-created',
              15,
              0,
            )

            const tenMinAgo = Date.now() - 10 * 60 * 1000
            for (let dbi = 0; dbi < recentDbMsgs.length; dbi++) {
              const dbm = recentDbMsgs[dbi]
              const dbmTime = new Date(
                dbm.getString('message_time') || dbm.getString('created') || 0,
              ).getTime()
              if (dbmTime < tenMinAgo) continue

              const dbmDir = dbm.getString('direction')
              const dbmTxt = (dbm.getString('content') || '').trim()
              const dbmNorm = dbmTxt
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/[^\w\s]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim()

              if (dbmDir === 'outbound' && normContent && dbmNorm === normContent) {
                isSyncEcho = true
                console.log(
                  `[whatsapp_sync] GUARD DE ECO ATIVADO: mensagem recebida para ${msgDigits} é eco idêntico de outbound recente ("${text.slice(0, 40)}"). Ignorando.`,
                )
                break
              }

              if (dbmDir === direction && normContent && dbmNorm === normContent) {
                isSyncEcho = true
                console.log(
                  `[whatsapp_sync] GUARD DE ECO ATIVADO: conteúdo já registrado na base nos últimos 10min para ${msgDigits}. Ignorando.`,
                )
                break
              }
            }
          } catch (syncEchoErr) {
            console.warn('[whatsapp_sync] Erro ao checar eco no sync:', syncEchoErr)
          }

          if (isSyncEcho) {
            if (dupKeyId) existingKeys[dupKeyId] = true
            existingKeys[dupKey1] = true
            existingKeys[dupKey2] = true
            totalDuplicates++
            continue
          }

          // Gravar nova mensagem na coleção whatsapp_messages com try/catch isolado e texto truncado em 5000 chars
          try {
            let content = String(text || '').slice(0, 5000)
            const rec = new Record(msgCol)
            if (msgClientId) rec.set('client_id', msgClientId)
            rec.set('phone', msgDigits)
            rec.set('contact_name', resolvedContactName)
            rec.set('direction', direction)
            rec.set('content', content)
            rec.set('classification', msgClientId ? 'cliente_atual' : 'desconhecido')
            rec.set('priority', 'media')
            if (syncMediaType) rec.set('media_type', syncMediaType)
            if (syncMediaName) rec.set('media_name', syncMediaName)
            if (syncMimetype) rec.set('media_mimetype', syncMimetype)
            // Status: 'sent' se enviada por nós, 'recebida' se recebida do cliente
            rec.set('status', fromMe ? 'sent' : 'recebida')
            if (createdIso) {
              rec.set('message_time', createdIso)
            }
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
              push_name: rawPushName || null,
              synced_at: new Date().toISOString(),
              raw_timestamp: ts || null,
              gateway_payload: m,
            })

            $app.save(rec)

            // Marcar chave como conhecida para evitar duplicar na mesma rodada
            if (dupKeyId) existingKeys[dupKeyId] = true
            existingKeys[dupKey1] = true
            existingKeys[dupKey2] = true

            if (!fromMe) {
              newlyImportedInboundList.push({
                record: rec,
                phone: msgDigits,
                contactName: resolvedContactName,
                clientId: msgClientId,
                content: content,
                isRecent: isRecentInbound,
                createdIso: createdIso,
              })
            }

            totalImported++
          } catch (saveErr) {
            const errDetail = (saveErr && saveErr.message) || String(saveErr)
            console.warn(
              `[whatsapp_sync] Erro ao gravar mensagem individual (msgId=${msgId || 'sem_id'}, telefone=${msgDigits}, motivo=${errDetail}):`,
              saveErr,
            )
            totalErrors++
            continue
          }
        }
      }

      console.log(
        `[whatsapp_sync] Concluído: conversas=${syncedConversations}, importadas=${totalImported}, duplicadas=${totalDuplicates}, erros=${totalErrors}`,
      )

      // 6. Resposta automática no sync desativada conforme SPEC DO USUÁRIO ITEM 6 (UMA ÚNICA FONTE DE RESPOSTA).
      // Toda resposta automática via WhatsApp é de responsabilidade EXCLUSIVA do webhook (/backend/v1/whatsapp/webhook).
      // O sync apenas importa histórico de conversas e mensagens para visualização na tela do operador.
      let autoRepliesSent = 0
      if (false && newlyImportedInboundList.length > 0) {
        let autoReplyEnabled = false
        let autoReplyRecurrentContacts = true
        try {
          const rawRec = config.get('auto_reply_recurrent_contacts')
          if (rawRec !== null && rawRec !== undefined && rawRec !== '') {
            autoReplyRecurrentContacts = Boolean(config.getBool('auto_reply_recurrent_contacts'))
          }
        } catch (_) {
          try {
            const rawVal = config.get('auto_reply_recurrent_contacts')
            if (rawVal !== null && rawVal !== undefined && rawVal !== '') {
              autoReplyRecurrentContacts = Boolean(rawVal)
            }
          } catch (_) {}
        }

        console.log(
          `[whatsapp_sync] Verificando auto_reply para ${newlyImportedInboundList.length} mensagens inbound importadas. auto_reply_enabled=${autoReplyEnabled}, auto_reply_recurrent=${autoReplyRecurrentContacts}`,
        )

        if (autoReplyEnabled) {
          // Buscar admin padrão para contexto de IA (ou fallback para qualquer usuário do sistema)
          let defaultAdminId = ''
          try {
            const admins = $app.findRecordsByFilter('users', "role = 'admin'", 'created', 1, 0)
            if (admins && admins.length > 0) {
              defaultAdminId = admins[0].id
            } else {
              const fallbackStaff = $app.findRecordsByFilter(
                'users',
                "role = 'contador' || role = 'assistente' || role = 'staff'",
                'created',
                1,
                0,
              )
              if (fallbackStaff && fallbackStaff.length > 0) {
                defaultAdminId = fallbackStaff[0].id
              } else {
                const anyUser = $app.findRecordsByFilter('users', '', 'created', 1, 0)
                if (anyUser && anyUser.length > 0) defaultAdminId = anyUser[0].id
              }
            }
          } catch (admErr) {
            console.warn('[whatsapp_sync] Erro ao buscar admin para auto-reply:', admErr)
          }

          console.log(
            `[whatsapp_sync] Processando fila de auto_reply para ${newlyImportedInboundList.length} mensagens. defaultAdminId=${defaultAdminId || '(vazio)'}`,
          )

          // Agrupar mensagens inbound por telefone para responder apenas à MAIS RECENTE de cada conversa
          const inboundsByPhone = {}
          for (let ib = 0; ib < newlyImportedInboundList.length; ib++) {
            const item = newlyImportedInboundList[ib]
            if (!item.isRecent) continue // Não responder mensagens antigas (> 48h)
            const p = item.phone
            if (!inboundsByPhone[p]) inboundsByPhone[p] = []
            inboundsByPhone[p].push(item)
          }

          const targetPhones = Object.keys(inboundsByPhone)
          for (let tpIdx = 0; tpIdx < targetPhones.length; tpIdx++) {
            const pPhone = targetPhones[tpIdx]
            const pMsgs = inboundsByPhone[pPhone]
            if (!pMsgs || pMsgs.length === 0) continue

            // Cada contato envolto em try/catch isolado para falha de um não abortar o lote
            try {
              // Ordenar por data para pegar a mais recente
              pMsgs.sort(
                (a, b) => new Date(a.createdIso).getTime() - new Date(b.createdIso).getTime(),
              )
              const latestItem = pMsgs[pMsgs.length - 1]
              const latestRec = latestItem.record

              // Checar se esta mensagem específica já foi respondida ou se já houve resposta da IA posterior
              let alreadyReplied = false
              let syncRepliedRefTime = ''
              try {
                const latestRefTime =
                  latestRec.getString('message_time') || latestRec.getString('created')
                // Buscar os últimos 20 outbounds e checar em memória apenas os originados por IA
                const recentOutbounds = $app.findRecordsByFilter(
                  'whatsapp_messages',
                  `phone = '${pPhone}' && direction = 'outbound'`,
                  '-message_time',
                  20,
                  0,
                )
                if (recentOutbounds && recentOutbounds.length > 0) {
                  for (let soi = 0; soi < recentOutbounds.length; soi++) {
                    const sOutRec = recentOutbounds[soi]
                    const sOutMeta = sOutRec.get('meta') || {}
                    const isAiOut =
                      sOutMeta.origin === 'ai_agent' ||
                      sOutMeta.auto_reply === true ||
                      sOutMeta.auto_replied === true ||
                      sOutMeta.replied_by_agent === true
                    if (!isAiOut) continue

                    const sOutTime =
                      sOutRec.getString('message_time') || sOutRec.getString('created')
                    if (sOutTime && sOutTime > latestRefTime) {
                      alreadyReplied = true
                      syncRepliedRefTime = sOutTime
                      break
                    }
                  }
                }
              } catch (sGuardErr) {
                console.warn(
                  `[whatsapp_sync] Erro ao verificar alreadyReplied para ${pPhone}:`,
                  sGuardErr,
                )
              }

              try {
                const currentStatus = latestRec.getString('status')
                const currentMeta = latestRec.get('meta') || {}
                if (currentMeta.auto_replied === true || currentMeta.replied_by_agent) {
                  alreadyReplied = true
                }
                if (
                  currentStatus === 'triada' ||
                  currentStatus === 'encaminhada' ||
                  currentStatus === 'respondida'
                ) {
                  alreadyReplied = true
                }
              } catch (_) {}

              if (alreadyReplied) {
                console.log(
                  `[whatsapp_sync] Auto-reply pulado para ${pPhone}: já existe resposta da IA posterior ou mensagem já triada (message_time=${syncRepliedRefTime || 'n/d'}).`,
                )
                continue
              }

              // 4. LIMITE DE TAXA: intervalo mínimo de 120s
              let rateLimitBlockedSync = false
              try {
                const recentBotOutboundsSync = $app.findRecordsByFilter(
                  'whatsapp_messages',
                  `(phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}') && direction = 'outbound'`,
                  '-created',
                  5,
                  0,
                )
                if (recentBotOutboundsSync && recentBotOutboundsSync.length > 0) {
                  recentBotOutboundsSync.sort((a, b) => {
                    const tA = new Date(
                      a.getString('message_time') || a.getString('created') || 0,
                    ).getTime()
                    const tB = new Date(
                      b.getString('message_time') || b.getString('created') || 0,
                    ).getTime()
                    return tB - tA
                  })
                  const lastBotOutSync = recentBotOutboundsSync[0]
                  const lastBotOutTimeMsSync = new Date(
                    lastBotOutSync.getString('message_time') ||
                      lastBotOutSync.getString('created') ||
                      0,
                  ).getTime()
                  const elapsedSecSync = (Date.now() - lastBotOutTimeMsSync) / 1000
                  if (elapsedSecSync < 120) {
                    rateLimitBlockedSync = true
                    console.log(
                      `[whatsapp_sync] disparo bloqueado: intervalo mínimo de 120s para ${pPhone} (passaram-se apenas ${Math.round(elapsedSecSync)}s).`,
                    )
                  }
                }
              } catch (rlSyncErr) {
                console.warn('[whatsapp_sync] Erro ao checar limite de taxa:', rlSyncErr)
              }

              if (rateLimitBlockedSync) {
                continue
              }

              // 2. TRAVA DE DIREÇÃO: o pipeline de resposta só pode rodar quando a última mensagem REAL da conversa
              // for do cliente. Se a última mensagem registrada for outbound (bot/IA/humano do escritório),
              // bloquear o disparo com log nomeado ("disparo bloqueado: última mensagem é do bot").
              let isLastMsgOutboundSync = false
              let isConversationClosedSync = false
              try {
                const recentChatSync = $app.findRecordsByFilter(
                  'whatsapp_messages',
                  `phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}'`,
                  '-created',
                  10,
                  0,
                )
                if (recentChatSync && recentChatSync.length > 0) {
                  recentChatSync.sort((a, b) => {
                    const tA = new Date(
                      a.getString('message_time') || a.getString('created') || 0,
                    ).getTime()
                    const tB = new Date(
                      b.getString('message_time') || b.getString('created') || 0,
                    ).getTime()
                    return tB - tA
                  })
                  const absoluteLastSync = recentChatSync[0]
                  if (absoluteLastSync && absoluteLastSync.id !== latestRec.id) {
                    const dirSync = absoluteLastSync.getString('direction')
                    if (dirSync === 'outbound') {
                      isLastMsgOutboundSync = true
                    }
                  }

                  // Verificar se a conversa está no estado Aguardando Cliente / Concluído
                  let closedTimeSync = 0
                  for (let si = 0; si < recentChatSync.length; si++) {
                    const r = recentChatSync[si]
                    if (r.id === latestRec.id) continue
                    const rStatus = r.getString('status')
                    const rMeta = r.get('meta') || {}
                    if (
                      rStatus === 'concluido' ||
                      rMeta.conversation_closed === true ||
                      rMeta.chat_intent === 'ENCERRADO' ||
                      rMeta.closing_reason === 'satisfacao_agradecimento'
                    ) {
                      closedTimeSync = new Date(
                        r.getString('message_time') || r.getString('created') || 0,
                      ).getTime()
                      break
                    }
                  }

                  if (closedTimeSync > 0) {
                    const currentInboundTime = new Date(
                      latestRec.getString('message_time') ||
                        latestRec.getString('created') ||
                        Date.now(),
                    ).getTime()
                    if (currentInboundTime <= closedTimeSync) {
                      isConversationClosedSync = true
                    }
                  }
                }
              } catch (chkLastSyncErr) {
                console.warn(
                  '[whatsapp_sync] Erro ao checar última mensagem do chat:',
                  chkLastSyncErr,
                )
              }

              if (isConversationClosedSync) {
                console.log(
                  `[whatsapp_sync] BLOQUEIO DE DISPARO: conversa de ${pPhone} está em "Aguardando Cliente / Concluído". Disparo bloqueado por conversa encerrada.`,
                )
                continue
              }

              if (isLastMsgOutboundSync) {
                console.log(
                  `[whatsapp_sync] disparo bloqueado: última mensagem é do bot (número ${pPhone}).`,
                )
                continue
              }

              // CORREÇÃO 1: MARCA ATÔMICA DE CLAIM (IDEMPOTÊNCIA) NO SYNC
              // Logo após a checagem da última mensagem outbound (isLastMsgOutboundSync),
              // cobrindo TODO envio automático (LGPD, crítico e IA geral).
              let isAlreadyClaimedSync = false
              try {
                const freshInboundRec = $app.findRecordById('whatsapp_messages', latestRec.id)
                const freshMeta = freshInboundRec.get('meta') || {}
                if (freshMeta.ai_claimed === true && freshMeta.claimed_at) {
                  const claimedTimeMs = new Date(freshMeta.claimed_at).getTime()
                  if (!isNaN(claimedTimeMs) && Date.now() - claimedTimeMs < 10 * 60 * 1000) {
                    isAlreadyClaimedSync = true
                  }
                }

                if (!isAlreadyClaimedSync) {
                  freshMeta.ai_claimed = true
                  freshMeta.claimed_at = new Date().toISOString()
                  freshMeta.claimed_by = 'whatsapp_sync'
                  freshInboundRec.set('meta', freshMeta)
                  $app.save(freshInboundRec)
                  latestRec.set('meta', freshMeta)
                }
              } catch (claimErr) {
                console.warn('[whatsapp_sync] Erro ao gravar claim de IA na mensagem:', claimErr)
              }

              if (isAlreadyClaimedSync) {
                console.log(
                  '[whatsapp_sync claim] mensagem já em processamento por outro caminho, abortando',
                )
                continue
              }

              // Checar se é contato recorrente
              let isRecurrent = false
              try {
                let prevFilter = `id != '${latestRec.id}' && (phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}')`
                if (latestItem.clientId) {
                  prevFilter = `id != '${latestRec.id}' && (client_id = '${latestItem.clientId}' || phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}')`
                }
                const prevMsgs = $app.findRecordsByFilter(
                  'whatsapp_messages',
                  prevFilter,
                  '-created',
                  1,
                  0,
                )
                if (prevMsgs && prevMsgs.length > 0) {
                  isRecurrent = true
                }
              } catch (prevErr) {
                console.warn(
                  '[whatsapp_sync] Erro ao checar mensagens anteriores do contato:',
                  prevErr,
                )
              }

              if (isRecurrent && autoReplyRecurrentContacts === false) {
                console.log(
                  `[whatsapp_sync] Contato recorrente (${pPhone}) silenciado porque auto_reply_recurrent_contacts está explicitamente false.`,
                )
                continue
              }

              // Identificação do cliente e regras idênticas ao webhook/polling
              const lowerContent = (latestItem.content || '').toLowerCase()
              const isClientAuthenticated = Boolean(latestItem.clientId)

              const cpfCnpjRegexSync =
                /\b(\d{3}\.?\d{3}\.?\d{3}-?\d{2}|\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})\b/
              const phoneRegexSync = /\b(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?(?:9\s?)?\d{4}[-\s]?\d{4}\b/
              const hasProvidedIdentityDataSync =
                cpfCnpjRegexSync.test(latestItem.content || '') ||
                phoneRegexSync.test(latestItem.content || '') ||
                lowerContent.includes('meu nome é') ||
                lowerContent.includes('me chamo') ||
                lowerContent.includes('sou o ') ||
                lowerContent.includes('sou a ')

              let hasPreviousIdentificationSync = false
              try {
                const recentPhoneMsgsSync = $app.findRecordsByFilter(
                  'whatsapp_messages',
                  `phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}'`,
                  '-created',
                  10,
                  0,
                )
                if (recentPhoneMsgsSync && recentPhoneMsgsSync.length > 0) {
                  for (let rsi = 0; rsi < recentPhoneMsgsSync.length; rsi++) {
                    const rm = recentPhoneMsgsSync[rsi]
                    if (rm.getString('status') === 'identificado') {
                      hasPreviousIdentificationSync = true
                      break
                    }
                    const rmMeta = rm.get('meta') || {}
                    if (
                      rmMeta.client_identified === true ||
                      rmMeta.validation_status === 'IDENTIFICADO'
                    ) {
                      hasPreviousIdentificationSync = true
                      break
                    }
                  }
                }
              } catch (_) {}

              const isIdentifiedNowSync =
                isClientAuthenticated ||
                hasPreviousIdentificationSync ||
                hasProvidedIdentityDataSync

              const isMeetingIntentSync =
                lowerContent.includes('reuniao') ||
                lowerContent.includes('reunião') ||
                lowerContent.includes('agendar') ||
                lowerContent.includes('horario') ||
                lowerContent.includes('horário') ||
                lowerContent.includes('marcar')

              const asksFiscalSensitiveData =
                !isMeetingIntentSync &&
                (lowerContent.includes('faturamento') ||
                  lowerContent.includes('extrato') ||
                  lowerContent.includes('imposto de renda') ||
                  lowerContent.includes('declaracao') ||
                  lowerContent.includes('declaração') ||
                  lowerContent.includes('recibo') ||
                  lowerContent.includes('folha de pagamento') ||
                  lowerContent.includes('saldo') ||
                  lowerContent.includes('lucro') ||
                  lowerContent.includes('pro-labore') ||
                  lowerContent.includes('pró-labore'))

              const isLgpdBlocked = !isIdentifiedNowSync && asksFiscalSensitiveData
              if (isLgpdBlocked) {
                let isConsecutiveLgpdDupSync = false
                try {
                  const lastOutsSync = $app.findRecordsByFilter(
                    'whatsapp_messages',
                    `(phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}') && direction = 'outbound'`,
                    '-message_time',
                    5,
                    0,
                  )
                  if (lastOutsSync && lastOutsSync.length > 0) {
                    const prevTxt = (lastOutsSync[0].getString('content') || '').toLowerCase()
                    const prevMeta = lastOutsSync[0].get('meta') || {}
                    if (
                      prevMeta.agent === 'lgpd_refusal' ||
                      prevTxt.includes('por motivos de segurança e conformidade com a lgpd')
                    ) {
                      isConsecutiveLgpdDupSync = true
                    }
                  }
                } catch (_) {}

                if (isConsecutiveLgpdDupSync) {
                  console.log(`[whatsapp_sync] Resposta LGPD consecutiva BLOQUEADA para ${pPhone}.`)
                  try {
                    latestRec.set('status', 'triada')
                    $app.save(latestRec)
                  } catch (_) {}
                  continue
                }

                const LGPD_REFUSAL_MESSAGE =
                  'Por motivos de segurança e conformidade com a LGPD, preciso que você confirme sua identidade no nosso canal seguro antes de prosseguir com dados fiscais sensíveis.'
                try {
                  latestRec.set('status', 'triada')
                  $app.save(latestRec)
                  enviarRespostaSync(
                    pPhone,
                    LGPD_REFUSAL_MESSAGE,
                    latestItem.clientId,
                    latestItem.contactName,
                    config,
                    msgCol,
                    'media',
                    'desconhecido',
                    'lgpd_refusal',
                  )
                  autoRepliesSent++
                  console.log(`[whatsapp_sync] Resposta LGPD enviada para ${pPhone}.`)
                } catch (lgpdErr) {
                  const sErr = sanitizeErrorSnippet((lgpdErr && lgpdErr.message) || String(lgpdErr))
                  console.error(
                    `[whatsapp_sync] Erro ao aplicar recusa LGPD para ${pPhone}: ${sErr}`,
                  )
                }
                continue
              }

              // Ato Crítico: IA sugere, humano aprova
              const criticalActionRegex =
                /(lan[çc]amento\s+cont[áa]bil|lan[çc]ar\s+nota|emitir\s+guia|guia\s+das|darf|imposto\s+de\s+renda|declarar|dctf|sped|fechamento\s+fiscal|al[íi]quota|enquadramento|abrir\s+empresa|altera[çc][ãa]o\s+contratual|rescis[ãa]o|recis[ãa]o|folha\s+de\s+pagamento|cobran[çc]a|pagar\s+imposto)/i
              const isCriticalAction = criticalActionRegex.test(latestItem.content || '')

              if (isCriticalAction) {
                console.log(
                  `[whatsapp_sync] Ato crítico detectado para ${pPhone}! Criando ai_action_queue...`,
                )
                try {
                  const actionQueueCol = $app.findCollectionByNameOrId('ai_action_queue')
                  const actionEntry = new Record(actionQueueCol)
                  actionEntry.set('action_type', 'orientacao_tributaria')
                  actionEntry.set('title', `Demanda crítica: "${latestItem.content.slice(0, 60)}"`)
                  actionEntry.set('whatsapp_message_id', latestRec.id)
                  if (latestItem.clientId) actionEntry.set('client_id', latestItem.clientId)
                  actionEntry.set(
                    'context_summary',
                    `Interlocutor: ${latestItem.contactName || 'Contato'} (${pPhone}). Solicitação recebida via sync: "${latestItem.content}"`,
                  )
                  actionEntry.set('proposed_payload', {
                    sender_phone: pPhone,
                    contact_name: latestItem.contactName,
                    raw_message: latestItem.content,
                    received_at: new Date().toISOString(),
                    via: 'evolution_sync',
                  })
                  actionEntry.set('status', 'pending_review')
                  $app.save(actionEntry)
                } catch (qErr) {
                  const sErr = sanitizeErrorSnippet((qErr && qErr.message) || String(qErr))
                  console.warn(
                    `[whatsapp_sync] Erro ao gravar ai_action_queue no sync para ${pPhone}: ${sErr}`,
                  )
                }

                const criticalReply = `Olá, ${latestItem.contactName || 'tudo bem'}! Recebemos sua solicitação sobre rotinas fiscais e contábeis. Por normas de segurança e validação humana obrigatória do nosso escritório ("Ô Vila!"), nossa equipe técnica já foi notificada para analisar e retornaremos em breve!`
                try {
                  latestRec.set('status', 'encaminhada')
                  $app.save(latestRec)

                  enviarRespostaSync(
                    pPhone,
                    criticalReply,
                    latestItem.clientId,
                    latestItem.contactName,
                    config,
                    msgCol,
                    'alta',
                    isClientAuthenticated ? 'cliente_atual' : 'desconhecido',
                    'critical_action_guard',
                  )
                  autoRepliesSent++
                  console.log(`[whatsapp_sync] Resposta de ato crítico enviada para ${pPhone}.`)
                } catch (critErr) {
                  const sErr = sanitizeErrorSnippet((critErr && critErr.message) || String(critErr))
                  console.error(
                    `[whatsapp_sync] Erro ao enviar resposta de ato crítico para ${pPhone}: ${sErr}`,
                  )
                }
                continue
              }

              // Invocação efetiva do agente nativo Skip Cloud ("agente-atendimento") ou fallback ("o-vila")
              const chosenAgentSlug = 'agente-atendimento'
              let agentReply = ''

              // Checar se já existe mensagem outbound anterior na conversa para travar re-saudação (Prompt 2)
              let hasPriorOutboundsSync = false
              try {
                const pOutsSync = $app.findRecordsByFilter(
                  'whatsapp_messages',
                  `(phone = '${pPhone}' || phone ~ '${pPhone.slice(-8)}') && direction = 'outbound'`,
                  '-created',
                  1,
                  0,
                )
                if (pOutsSync && pOutsSync.length > 0) hasPriorOutboundsSync = true
              } catch (_) {}

              if (defaultAdminId && latestItem.content) {
                const statusValidationStr = isIdentifiedNowSync
                  ? 'IDENTIFICADO'
                  : 'NÃO_IDENTIFICADO'
                const triagePrompt = `[MENSAGEM RECEBIDA VIA WHATSAPP]
Remetente: ${latestItem.contactName || 'Desconhecido'} (${pPhone})
Classificação da Base: ${isClientAuthenticated ? 'CLIENTE_ATUAL' : 'DESCONHECIDO'}
Status de Validação Cadastral: ${statusValidationStr}
Cliente Autenticado: ${isClientAuthenticated ? 'SIM' : 'NÃO'}
Conversa em Andamento: ${hasPriorOutboundsSync ? 'SIM (PROIBIDO RE-SAUDAR / PROIBIDO DIZER OLÁ OU BOAS-VINDAS)' : 'NÃO (PRIMEIRA MENSAGEM DO CHAT)'}
Prioridade: MEDIA
Mensagem do Interlocutor: "${latestItem.content}"

DIRETRIZES DO AGENTE DE ATENDIMENTO E TRIAGEM (VILAMAIOR CONTABILIDADE):
1. REGRA ABSOLUTA DE NÃO RE-SAUDAÇÃO:
   ${hasPriorOutboundsSync ? '- ATENÇÃO: CONVERSA EM ANDAMENTO! NUNCA repita a saudação inicial ("Olá", "Aqui é o Ô Vila", "Como posso ajudar hoje?"). Prossiga DIRETO ao assunto respondendo o que o cliente disse.' : '- Esta é a PRIMEIRA mensagem: acolha cordialmente e pergunte o objetivo.'}
2. MEMÓRIA DE ESTADO E FLUXO DE CONCLUSÃO DE AGENDAMENTO (REUNIÃO):
   - Passo 1 (Captura): O cliente informa que quer reunião / data / horário (ex: "amanhã às 8:30" ou "revisão de documentos").
   - Passo 2 (Confirmação Direta): Se o cliente já informou data, horário ou objetivo, NÃO torne a perguntar o que ele já disse.
   - Passo 3 (Fechamento e Escalamento): Assim que o cliente fornecer a preferência (ex: "Manhã"), CONSOLIDE IMEDIATAMENTE, dispare [ESCALONAR: REUNIAO] e envie a mensagem de confirmação final exata:
     "Perfeito, [Nome]! Sua reunião para [Data/Horário e Assunto] está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes."
3. STATUS IDENTIFICADO E LGPD:
   - Status atual: ${statusValidationStr}. Se o cliente forneceu Nome, CPF/CNPJ ou Telefone, considere-o IDENTIFICADO e avance direto sem pedir cadastro.
   - Proibido loop de LGPD ou re-perguntas desnecessárias se o dado já foi entregue. Validação rígida LGPD apenas para dados fiscais confidenciais pedidos sem identificação.
4. REGRAS RÍGIDAS:
   - Responda de forma cordial, humana, direta e objetiva para WhatsApp.`

                console.log(
                  `[whatsapp_sync] Invocando agente '${chosenAgentSlug}' para ${pPhone}...`,
                )
                try {
                  const agentResult = $ai.agent(chosenAgentSlug).chat({
                    user_id: defaultAdminId,
                    message: triagePrompt,
                  })
                  agentReply = (
                    agentResult && agentResult.content ? agentResult.content : ''
                  ).trim()
                  console.log(
                    `[whatsapp_sync] Agente '${chosenAgentSlug}' respondeu com sucesso para ${pPhone} (${agentReply.length} chars): ${agentReply.slice(0, 100)}...`,
                  )
                } catch (agentChatErr) {
                  const chatErrSnippet = sanitizeErrorSnippet(
                    (agentChatErr && agentChatErr.message) || String(agentChatErr),
                  )
                  console.error(
                    `[whatsapp_sync] Falha na execução do agente '${chosenAgentSlug}' para ${pPhone}: ${chatErrSnippet}`,
                  )

                  // Fallback: tentar agente operacional 'o-vila'
                  try {
                    console.log(
                      `[whatsapp_sync] Tentando agente 'o-vila' como fallback para ${pPhone}...`,
                    )
                    const fallbackRes = $ai.agent('o-vila').chat({
                      user_id: defaultAdminId,
                      message: triagePrompt,
                    })
                    agentReply = (
                      fallbackRes && fallbackRes.content ? fallbackRes.content : ''
                    ).trim()
                    if (agentReply) {
                      console.log(
                        `[whatsapp_sync] Agente 'o-vila' fallback respondeu com sucesso para ${pPhone}.`,
                      )
                    }
                  } catch (fbErr) {
                    console.error('[whatsapp_sync] Fallback o-vila também falhou:', fbErr)
                  }
                }

                // Registrar uso da IA no ai_usage_logs quando houver resposta
                if (agentReply) {
                  try {
                    const aiUsageCol = $app.findCollectionByNameOrId('ai_usage_logs')
                    const usageRec = new Record(aiUsageCol)
                    usageRec.set('agent_slug', chosenAgentSlug)
                    if (defaultAdminId) usageRec.set('user_id', defaultAdminId)
                    if (latestItem.clientId) usageRec.set('client_id', latestItem.clientId)
                    usageRec.set('action_type', 'whatsapp_auto_reply')
                    usageRec.set('accessed_data', {
                      phone: pPhone,
                      name: latestItem.contactName,
                      is_auth: isClientAuthenticated,
                      via: 'evolution_sync',
                    })
                    usageRec.set('input_summary', latestItem.content.slice(0, 500))
                    usageRec.set('output_summary', agentReply.slice(0, 500))
                    usageRec.set('status', 'success')
                    $app.save(usageRec)
                  } catch (uLogErr) {
                    console.warn('[whatsapp_sync] Erro ao gravar ai_usage_logs:', uLogErr)
                  }
                }
              } else {
                console.warn(
                  `[whatsapp_sync] defaultAdminId ausente ou content vazio para ${pPhone}; usando saudação padrão.`,
                )
              }

              // Detectar agendamento de reunião no Sync
              const isMeetingScheduledSync =
                agentReply.includes('[ESCALONAR: REUNIAO]') ||
                /\[DADOS_AGENDAMENTO:.*?\]/i.test(agentReply) ||
                (agentReply.includes('está anotada') &&
                  (agentReply.includes('reunião') || agentReply.includes('reuniao')))

              if (isMeetingScheduledSync) {
                let sName = latestItem.contactName || pPhone
                let sSubject = 'Reunião com Cliente'
                let sDate = 'amanhã'
                let sTime = '10:00'

                const tagMatch = agentReply.match(/\[DADOS_AGENDAMENTO:\s*(\{.*?\})\]/i)
                if (tagMatch) {
                  try {
                    const parsed = JSON.parse(tagMatch[1])
                    if (parsed.nome) sName = parsed.nome
                    if (parsed.assunto) sSubject = parsed.assunto
                    if (parsed.data) sDate = parsed.data
                    if (parsed.horario) sTime = parsed.horario
                  } catch (_) {}
                }

                const fullSyncText = latestItem.content + ' ' + agentReply
                if (fullSyncText.match(/(\d{1,2}:\d{2})/)) {
                  sTime = fullSyncText.match(/(\d{1,2}:\d{2})/)[1]
                }
                if (
                  fullSyncText.match(
                    /(abertura|imposto|fiscal|declaracao|declaração|contrato|revisão|revisao|duvida|dúvida|alinhamento)/i,
                  )
                ) {
                  const sm = fullSyncText.match(/(?:sobre|de|assunto:?)\s+([^.,\n]{3,40})/i)
                  if (sm) sSubject = sm[1].trim()
                }

                let apptSavedSync = false
                try {
                  const nowD = new Date()
                  let targetD = new Date()
                  const lowerD = sDate.toLowerCase()
                  if (lowerD.includes('amanhã') || lowerD.includes('amanha')) {
                    targetD.setDate(targetD.getDate() + 1)
                  } else {
                    const dmy = sDate.match(/(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?/)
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
                  const tm = sTime.match(/(\d{1,2})(?:[:hH](\d{2}))?/)
                  if (tm) {
                    hour = parseInt(tm[1], 10)
                    minute = tm[2] ? parseInt(tm[2], 10) : 0
                  }
                  targetD.setHours(hour, minute, 0, 0)
                  const startIso = targetD.toISOString()
                  const endIso = new Date(targetD.getTime() + 60 * 60 * 1000).toISOString()

                  const apptCol = $app.findCollectionByNameOrId('appointments')
                  const apptRec = new Record(apptCol)
                  apptRec.set('title', `Reunião: ${sName} - ${sSubject}`.slice(0, 200))
                  apptRec.set(
                    'description',
                    `Agendamento via Agente WhatsApp ("Ô Vila").\nCliente: ${sName}\nTelefone: ${pPhone}\nAssunto: ${sSubject}\nHorário Solicitado: ${sDate} às ${sTime}\nOrigem: WhatsApp / IA\nStatus: Aguardando confirmação da equipe.`,
                  )
                  apptRec.set('start_date', startIso)
                  apptRec.set('end_date', endIso)
                  if (latestItem.clientId) apptRec.set('client_id', latestItem.clientId)
                  if (defaultAdminId) apptRec.set('created_by', defaultAdminId)
                  apptRec.set('status', 'pendente')
                  apptRec.set('pauta_origem', `WhatsApp (${pPhone}) / IA`)
                  apptRec.set('pauta_gerada_ia', true)
                  $app.save(apptRec)
                  apptSavedSync = true
                  console.log('[whatsapp_sync] Agendamento REAL gravado no banco! ID:', apptRec.id)
                } catch (sApptErr) {
                  console.error('[whatsapp_sync] FALHA ao gravar compromisso:', sApptErr)
                  apptSavedSync = false
                }

                if (!apptSavedSync) {
                  agentReply = `Olá, ${sName || 'tudo bem'}! Tivemos uma oscilação técnica ao registrar sua reunião no sistema neste momento. Nossa equipe foi notificada e entrará em contato com você em instantes para confirmar o agendamento.`
                } else {
                  if (
                    !agentReply.includes('está anotada') &&
                    !agentReply.includes('esta anotada')
                  ) {
                    agentReply = `Perfeito, ${sName}! Sua reunião para ${sDate} às ${sTime} sobre ${sSubject} está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes.`
                  }
                }
              }

              const hasCloseTagSync = /\[INTENCAO:\s*ENCERRADO\]/i.test(agentReply)
              const lowerReplySync = agentReply.toLowerCase()
              const isClosingSync =
                hasCloseTagSync ||
                lowerReplySync.includes('por nada! fico à disposição') ||
                lowerReplySync.includes('por nada! fico a disposicao') ||
                lowerReplySync.includes('disponha! qualquer dúvida') ||
                lowerReplySync.includes('disponha! qualquer duvida') ||
                lowerReplySync.includes('fico à disposição. um abraço')

              let cleanedReply = agentReply
                .replace(/\[INTENCAO:\s*ENCERRADO\]/gi, '')
                .replace(/\[DADOS_AGENDAMENTO:.*?\]/gi, '')
                .replace(/\[ESCALONAR:.*?\]/gi, '')
                .trim()

              // CORREÇÃO 2: CORTE DE SAUDAÇÃO NO SYNC (DEFESA EM PROFUNDIDADE)
              if (hasPriorOutboundsSync && cleanedReply) {
                const greetingPattern =
                  /^(bom dia|boa tarde|boa noite|ol[áa]|olá,?\s*[^\s,.!]+[,.!]?|prezado[a]?)/i
                if (greetingPattern.test(cleanedReply.trim())) {
                  const cutIndex = cleanedReply.search(/[.!?]/)
                  if (cutIndex !== -1 && cutIndex < 120) {
                    const sliced = cleanedReply.slice(cutIndex + 1).trim()
                    if (sliced.length > 0) {
                      console.log(
                        `[whatsapp_sync] Anti-re-saudação ativado: removida saudação inicial de '${cleanedReply.slice(0, cutIndex + 1)}'`,
                      )
                      cleanedReply = sliced
                    }
                  }
                }
              }

              const defaultGreeting =
                config.getString('default_greeting') ||
                'Olá! Agradecemos o contato com a Vilamaior Contabilidade. Sua mensagem foi recebida e nossa equipe já está verificando.'
              const finalReply = cleanedReply || defaultGreeting
              const isEscalated =
                agentReply.includes('[ESCALONAR: SIM]') ||
                agentReply.includes('[ESCALONAR: REUNIAO]')

              const targetStatusSync = isClosingSync
                ? 'concluido'
                : isEscalated
                  ? 'encaminhada'
                  : isIdentifiedNowSync
                    ? 'identificado'
                    : 'triada'

              latestRec.set('status', targetStatusSync)
              if (isClosingSync) {
                const curM = latestRec.get('meta') || {}
                curM.conversation_closed = true
                curM.chat_intent = 'ENCERRADO'
                curM.closing_reason = 'satisfacao_agradecimento'
                latestRec.set('meta', curM)
              }
              $app.save(latestRec)

              enviarRespostaSync(
                pPhone,
                finalReply,
                latestItem.clientId,
                latestItem.contactName,
                config,
                msgCol,
                isEscalated ? 'alta' : 'media',
                isClientAuthenticated ? 'cliente_atual' : 'desconhecido',
                chosenAgentSlug,
              )
              autoRepliesSent++
              console.log(
                `[whatsapp_sync] Auto-reply finalizado com sucesso para ${pPhone} (escalonado=${isEscalated}).`,
              )
            } catch (perPhoneErr) {
              console.warn(
                `[whatsapp_sync] Erro ao processar auto-reply individual para ${pPhone} (motivo=${(perPhoneErr && perPhoneErr.message) || String(perPhoneErr)}):`,
                perPhoneErr,
              )
            }
          }
        }
      }

      if (autoRepliesSent > 0) {
        console.log(`[whatsapp_sync] Respostas automáticas enviadas via sync: ${autoRepliesSent}`)
      }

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
        auto_replies_sent: autoRepliesSent,
        last_error: lastMsgHttpError || null,
        message:
          totalImported > 0
            ? `Sincronização concluída! ${totalImported} nova(s) mensagem(ns) importada(s) de ${syncedConversations} conversa(s).` +
              (autoRepliesSent > 0 ? ` Respostas automáticas enviadas: ${autoRepliesSent}.` : '')
            : `Sincronização finalizada. Todas as conversas já estavam atualizadas (${totalDuplicates} mensagens já existentes no histórico).`,
      })
    } catch (unhandledErr) {
      console.error('[whatsapp_sync] Erro não tratado durante a sincronização:', unhandledErr)
      const errName = (unhandledErr && unhandledErr.name) || 'RuntimeError'
      const rawMsg = (unhandledErr && unhandledErr.message) || String(unhandledErr)
      const safeSnippet =
        typeof sanitizeErrorSnippet === 'function'
          ? sanitizeErrorSnippet(rawMsg)
          : String(rawMsg).slice(0, 180)

      return e.json(500, {
        success: false,
        error: `Erro ao sincronizar WhatsApp (${errName}): ${safeSnippet}`,
      })
    }

    // Função auxiliar para enviar resposta via Evolution API no sync
    function enviarRespostaSync(
      toPhone,
      text,
      cId,
      cName,
      cfg,
      messagesCollection,
      prio,
      classif,
      agentSlugUsed,
    ) {
      if (!toPhone || !text) return

      try {
        // W1: dedupe de outbound — TODA inserção de whatsapp_messages neste hook
        // passa por checagem de chave normalizada. Respostas automáticas eram
        // gravadas/enviadas em dobro quando o handler era acionado duas vezes.
        // Guarda: mesma resposta (texto normalizado) para o mesmo contato em <= 2min.
        try {
          const normReply = String(text || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\s+/g, ' ')
            .trim()
          const dedupeDigits = String(toPhone).replace(/\D/g, '')
          const lastOuts = $app.findRecordsByFilter(
            'whatsapp_messages',
            `(phone = '${dedupeDigits}' || phone ~ '${dedupeDigits.slice(-8)}') && direction = 'outbound'`,
            '-created',
            5,
            0,
          )
          const twoMinAgo = Date.now() - 2 * 60 * 1000
          for (let doi = 0; doi < lastOuts.length; doi++) {
            const dm = lastOuts[doi]
            const dmMs = new Date(
              dm.getString('message_time') || dm.getString('created') || 0,
            ).getTime()
            if (dmMs < twoMinAgo) continue
            const dmNorm = (dm.getString('content') || '')
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .replace(/\s+/g, ' ')
              .trim()
            if (normReply && dmNorm === normReply) {
              console.log(
                `[whatsapp_sync] DUPE OUTBOUND BLOQUEADO para ${toPhone}: resposta idêntica já gravada nos últimos 2min. Nada gravado/enviado.`,
              )
              return
            }
          }
        } catch (dupOutErr) {
          console.warn('[whatsapp_sync] Erro ao checar dedupe de outbound:', dupOutErr)
        }

        let content = String(text || '').slice(0, 5000)
        const outRecord = new Record(messagesCollection)
        outRecord.set('phone', toPhone)
        outRecord.set('contact_name', cName || 'Interlocutor WhatsApp')
        if (cId) outRecord.set('client_id', cId)
        outRecord.set('direction', 'outbound')
        outRecord.set('content', content)
        outRecord.set('classification', classif || 'desconhecido')
        outRecord.set('priority', prio || 'baixa')
        outRecord.set('status', 'pending')
        outRecord.set('read', true)
        outRecord.set('message_time', new Date().toISOString())
        const isClosingTextSync =
          (text || '').toLowerCase().includes('por nada! fico à disposição') ||
          (text || '').toLowerCase().includes('por nada! fico a disposicao') ||
          (text || '').toLowerCase().includes('disponha! qualquer dúvida') ||
          (text || '').toLowerCase().includes('disponha! qualquer duvida') ||
          (text || '').toLowerCase().includes('fico à disposição. um abraço')

        outRecord.set('meta', {
          origin: 'ai_agent',
          auto_reply: true,
          via: 'evolution_sync',
          agent: agentSlugUsed || 'agente-atendimento',
          sent_at: new Date().toISOString(),
          chat_intent: isClosingTextSync ? 'ENCERRADO' : 'EM_ANDAMENTO',
          conversation_closed: isClosingTextSync,
          closing_reason: isClosingTextSync ? 'satisfacao_agradecimento' : undefined,
        })
        $app.save(outRecord)

        const prov = (cfg && cfg.getString('provider')) || 'none'
        let sentSuccess = false

        if (prov === 'gateway') {
          const aUrl = cfg.getString('api_url')
          const inst = cfg.getString('instance_name')
          const tok = cfg.getString('api_token')
          if (aUrl && tok && inst) {
            try {
              const bUrl = aUrl.replace(/\/+$/, '')
              const sendUrl = bUrl + '/message/sendText/' + encodeURIComponent(inst)
              console.log(
                `[whatsapp_sync] Disparando resposta automática via gateway para ${toPhone}...`,
              )
              const gRes = $http.send({
                url: sendUrl,
                method: 'POST',
                headers: { 'Content-Type': 'application/json', apikey: tok },
                body: JSON.stringify({
                  number: toPhone,
                  text: content,
                  textMessage: { text: content },
                }),
                timeout: 20,
              })
              console.log('[whatsapp_sync] Resposta gateway envio HTTP:', gRes.statusCode)
              if (gRes.statusCode >= 200 && gRes.statusCode < 300) sentSuccess = true
            } catch (gErr) {
              console.warn('[whatsapp_sync] Erro ao enviar resposta via gateway:', gErr)
            }
          }
        }

        outRecord.set('status', sentSuccess ? 'sent' : 'failed')
        $app.save(outRecord)
      } catch (syncSendErr) {
        console.warn(
          `[whatsapp_sync] Erro ao gravar outbound/resposta para ${toPhone} (motivo=${(syncSendErr && syncSendErr.message) || String(syncSendErr)}):`,
          syncSendErr,
        )
      }
    }
  },
  $apis.requireAuth(),
)
