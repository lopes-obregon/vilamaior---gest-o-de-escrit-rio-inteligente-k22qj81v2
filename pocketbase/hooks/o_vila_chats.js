routerAdd(
  'GET',
  '/backend/v1/o-vila-chats',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('auth required')
    const limit = parseInt(e.requestInfo().query?.limit || '30', 10) || 30

    const byId = {}
    const out = []

    // ---------------------------------------------------------------
    // FONTE A — Conversas do agente nativo ($ai.agent)
    // ---------------------------------------------------------------
    try {
      const nativeList = $ai.agent('o-vila').listConversations({ user_id: userId, limit })
      if (Array.isArray(nativeList)) {
        for (let i = 0; i < nativeList.length; i++) {
          const c = nativeList[i]
          if (!c || !c.id) continue
          if (byId[c.id]) continue
          byId[c.id] = true
          out.push({
            id: c.id,
            title: c.title || c.first_message || 'Conversa sem título',
            lastMessage: c.last_message || c.preview || '',
            created: c.created || null,
            updated: c.updated || c.created || null,
            source: 'native',
          })
        }
      }
    } catch (nativeErr) {
      $app.logger().warn('[o-vila-chats] listConversations falhou:', nativeErr.message)
    }

    // ---------------------------------------------------------------
    // FONTE B — Agrupamento distinto de conversation_id de ai_chat_messages
    // (mensagens gravadas pelo hook do stream a partir da versão 0.0.213)
    // ---------------------------------------------------------------
    try {
      // Atenção: a gramática de filtro do PocketBase só aceita strings com aspas
      // SIMPLES — valores com aspas duplas falham o parse e eram engolidos pelo
      // try/catch abaixo, deixando a listagem vazia (bug da lista de conversas).
      const msgs = $app.findRecordsByFilter(
        'ai_chat_messages',
        "agent_slug = 'o-vila' && user_id = {:userId}",
        '-created',
        500,
        0,
        { userId: userId },
      )
      const convFirst = {}
      const convLast = {}
      const convCreated = {}
      for (let i = 0; i < msgs.length; i++) {
        const m = msgs[i]
        const convId = m.getString('conversation_id')
        if (!convId) continue
        const content = m.getString('content') || ''
        const mCreated = m.getString('created') || ''
        if (!convFirst[convId]) convFirst[convId] = content
        if (!convLast[convId] || mCreated > convLast[convId].created) {
          convLast[convId] = { created: mCreated, content: content }
        }
        if (!convCreated[convId] || mCreated < convCreated[convId]) {
          convCreated[convId] = mCreated
        }
      }
      for (const cid in convLast) {
        if (byId[cid]) {
          // Complementa a conversa nativa com a atividade mais recente
          for (let j = 0; j < out.length; j++) {
            if (out[j].id === cid && convLast[cid].created > (out[j].updated || '')) {
              out[j].updated = convLast[cid].created
              if (!out[j].lastMessage) out[j].lastMessage = convLast[cid].content
            }
          }
          continue
        }
        byId[cid] = true
        out.push({
          id: cid,
          title: convFirst[cid] || 'Conversa sem título',
          lastMessage: convLast[cid].content || '',
          created: convCreated[cid] || convLast[cid].created,
          updated: convLast[cid].created,
          source: 'ai_chat_messages',
        })
      }
    } catch (msgsErr) {
      $app.logger().warn('[o-vila-chats] ai_chat_messages falhou:', msgsErr.message)
    }

    // ---------------------------------------------------------------
    // FONTE C — Fallback: ai_usage_logs (action_type='chat_direct').
    // As conversas antigas da usuária só existem aqui, como
    // input_summary + accessed_data.conversation_id.
    // ---------------------------------------------------------------
    try {
      const logs = $app.findRecordsByFilter(
        'ai_usage_logs',
        "action_type = 'chat_direct' && agent_slug = 'o-vila' && user_id = {:userId}",
        '-created',
        500,
        0,
        { userId: userId },
      )
      for (let i = 0; i < logs.length; i++) {
        const log = logs[i]
        let convId = ''
        try {
          const ad = log.get('accessed_data')
          if (ad && typeof ad === 'object' && ad.conversation_id) {
            convId = ad.conversation_id
          } else if (typeof ad === 'string' && ad) {
            const parsed = JSON.parse(ad)
            convId = parsed?.conversation_id || ''
          }
        } catch (_) {}
        if (!convId || byId[convId]) continue
        byId[convId] = true
        const summary = log.getString('input_summary') || ''
        out.push({
          id: convId,
          title: summary || 'Conversa sem título',
          lastMessage: summary,
          created: log.getString('created'),
          updated: log.getString('updated') || log.getString('created'),
          source: 'ai_usage_logs',
          reconstructed: true,
        })
      }
    } catch (logsErr) {
      $app.logger().warn('[o-vila-chats] ai_usage_logs falhou:', logsErr.message)
    }

    // Ordena por data da última mensagem (decrescente) e limita
    out.sort((a, b) =>
      (a.updated || '') > (b.updated || '') ? -1 : (a.updated || '') < (b.updated || '') ? 1 : 0,
    )
    return e.json(200, out.slice(0, limit))
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/o-vila-chats/{conversationId}/messages',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('auth required')
    const convId = e.request.pathValue('conversationId')
    if (!convId) return e.badRequestError('conversationId é obrigatório')

    // ---------------------------------------------------------------
    // 1) Tentativa padrão: mensagens do agente nativo
    // ---------------------------------------------------------------
    let nativeErrStatus = 0
    let nativeErrMsg = ''
    let nativeList = null
    try {
      nativeList = $ai.agent('o-vila').listMessages({ conversation_id: convId, user_id: userId })
    } catch (err) {
      if (err instanceof SkipAiAgentsError) {
        nativeErrStatus = err.status || 500
        nativeErrMsg = err.message || ''
      } else {
        nativeErrStatus = 500
      }
    }
    // Se o agente nativo tem mensagens, respondemos com elas; senão seguimos
    // para os fallbacks (conversas antigas só existem nos logs de uso).
    if (Array.isArray(nativeList) && nativeList.length > 0) {
      return e.json(200, nativeList)
    }

    // ---------------------------------------------------------------
    // 2) Fallback: reconstrói a conversa a partir de ai_chat_messages
    // ---------------------------------------------------------------
    try {
      const msgs = $app.findRecordsByFilter(
        'ai_chat_messages',
        "agent_slug = 'o-vila' && user_id = {:userId} && conversation_id = {:convId}",
        'created',
        500,
        0,
        { userId: userId, convId: convId },
      )
      if (msgs && msgs.length > 0) {
        const mapped = []
        for (let i = 0; i < msgs.length; i++) {
          const m = msgs[i]
          mapped.push({
            id: m.id,
            role: m.getString('role') === 'user' ? 'user' : 'assistant',
            content: m.getString('content') || '',
            created: m.getString('created'),
          })
        }
        return e.json(200, mapped)
      }
    } catch (msgsErr) {
      $app.logger().warn('[o-vila-chats] fallback ai_chat_messages falhou:', msgsErr.message)
    }

    // ---------------------------------------------------------------
    // 3) Último fallback: reconstrói a partir de ai_usage_logs
    //    (input_summary vira mensagem do usuário — melhor esforço)
    // ---------------------------------------------------------------
    try {
      const logs = $app.findRecordsByFilter(
        'ai_usage_logs',
        "action_type = 'chat_direct' && agent_slug = 'o-vila' && user_id = {:userId}",
        'created',
        500,
        0,
        { userId: userId },
      )
      const mapped = []
      for (let i = 0; i < logs.length; i++) {
        const log = logs[i]
        let logConvId = ''
        try {
          const ad = log.get('accessed_data')
          if (ad && typeof ad === 'object' && ad.conversation_id) {
            logConvId = ad.conversation_id
          } else if (typeof ad === 'string' && ad) {
            const parsed = JSON.parse(ad)
            logConvId = parsed?.conversation_id || ''
          }
        } catch (_) {}
        if (logConvId !== convId) continue
        mapped.push({
          id: log.id,
          role: 'user',
          content: log.getString('input_summary') || '',
          created: log.getString('created'),
          reconstructed: true,
        })
      }
      if (mapped.length > 0) return e.json(200, mapped)
    } catch (logsErr) {
      $app.logger().warn('[o-vila-chats] fallback ai_usage_logs falhou:', logsErr.message)
    }

    const status = nativeErrStatus >= 500 ? 500 : nativeErrStatus || 404
    return e.json(status, { error: nativeErrMsg || 'conversation lookup failed' })
  },
  $apis.requireAuth(),
)
