// Chat da área Atendimento (agente nativo 'agente-atendimento').
// Pacote P2.3: rota de stream alinhada ao padrão do Ô Vila
// (o_vila_chat_stream.js) — dreno SÍNCRONO do iterador, persistência das
// mensagens em ai_chat_messages e trilha de uso em ai_usage_logs com
// agent_slug 'atendimento' + action_type 'chat_direct'.
// REGRA CRÍTICA: os logs levam agent_slug 'atendimento' para que o
// "Conversas Anteriores" do Ô Vila (que filtra agent_slug = 'o-vila' no
// fallback listConversationsFromLogs) nunca misture as duas trilhas.
// Regra JSVM: toda lógica compartilhada fica INLINE no callback (declarações
// top-level não são acessíveis dentro de callbacks — deploy bloqueado 0.0.258).

routerAdd(
  'POST',
  '/backend/v1/atendimento-stream',
  (e) => {
    try {
      const body = e.requestInfo().body || {}
      const userId = e.auth?.id
      if (!userId) return e.unauthorizedError('auth required')
      const message = (body.message || '').trim()
      if (!message) return e.badRequestError('message is required')

      // Valida o agente ANTES de qualquer persistência (503 claro se indisponível)
      try {
        $ai.agent('agente-atendimento')
      } catch (agentErr) {
        console.error(
          '[atendimento-stream] Agente nativo agente-atendimento indisponível:',
          agentErr && agentErr.message,
        )
        return e.json(503, {
          error:
            'O agente do Atendimento não está inicializado no backend (' +
            String((agentErr && agentErr.message) || 'erro desconhecido') +
            ').',
        })
      }

      const conv = $ai.agent('agente-atendimento').getOrCreateConversation({
        user_id: userId,
        id: body.conversation_id || null,
      })

      // -------------------------------------------------------------
      // Persistência chunked INLINE (regra JSVM): texto ≤ 4800 → 1 registro;
      // maior → fatias de 4800; cap de 20 fatias com aviso. NUNCA lança.
      // -------------------------------------------------------------
      const persistChatMessageChunked = function (cid, uid, role, text) {
        const out = { ok: false, ids: [], truncated: false }
        try {
          const raw = String(text || '')
          if (raw.trim().length === 0) return out
          const msgCol = $app.findCollectionByNameOrId('ai_chat_messages')
          const savePiece = function (piece) {
            const rec = new Record(msgCol)
            rec.set('conversation_id', cid)
            rec.set('agent_slug', 'atendimento')
            rec.set('role', role)
            rec.set('content', piece)
            rec.set('user_id', uid)
            $app.save(rec)
            out.ids.push(rec.id)
          }
          if (raw.length <= 4800) {
            try {
              savePiece(raw)
              out.ok = true
              return out
            } catch (singleErr) {
              console.warn(
                '[atendimento-stream] gravação única falhou (' +
                  String((singleErr && singleErr.message) || singleErr) +
                  ') — usando chunks',
              )
            }
          }
          const CHUNK = 4800
          const MAX_PIECES = 20
          let pieces = []
          for (let i = 0; i < raw.length && pieces.length < MAX_PIECES; i += CHUNK) {
            pieces.push(raw.substring(i, i + CHUNK))
          }
          if (raw.length > pieces.length * CHUNK) {
            pieces[pieces.length - 1] =
              pieces[pieces.length - 1] +
              '\n\n(resposta truncada pelo sistema por limite de tamanho)'
            out.truncated = true
          }
          for (let p = 0; p < pieces.length; p++) savePiece(pieces[p])
          out.ok = true
          return out
        } catch (chunkErr) {
          console.error(
            '[atendimento-stream] falha na persistência chunked: ' +
              String((chunkErr && chunkErr.message) || chunkErr),
          )
          return out
        }
      }

      // ---- 1. Mensagem do usuário em ai_chat_messages
      try {
        const savedUser = persistChatMessageChunked(conv.id, userId, 'user', message)
        if (savedUser.ok) {
          try {
            console.log(
              '[atendimento-stream] user message saved ids=[' +
                savedUser.ids.join(',') +
                '] len=' +
                String(message.length),
            )
          } catch (_) {}
        } else {
          console.warn('[atendimento-stream] Falha ao gravar ai_chat_messages (user)')
        }
      } catch (persistErr) {
        console.warn(
          '[atendimento-stream] Falha ao gravar ai_chat_messages (user):',
          persistErr && persistErr.message,
        )
      }

      // ---- 2. Trilha de uso: ai_usage_logs (agent_slug 'atendimento')
      try {
        const usageCol = $app.findCollectionByNameOrId('ai_usage_logs')
        const usage = new Record(usageCol)
        usage.set('agent_slug', 'atendimento')
        usage.set('user_id', userId)
        usage.set('action_type', 'chat_direct')
        usage.set('input_summary', message.substring(0, 200))
        usage.set('output_summary', 'Conversa direta no chat da área Atendimento.')
        usage.set('status', 'success')
        usage.set('accessed_data', { conversation_id: conv.id })
        $app.save(usage)
      } catch (usageErr) {
        console.warn(
          '[atendimento-stream] Falha ao gravar ai_usage_logs (chat_direct):',
          usageErr && usageErr.message,
        )
      }

      // ---- 3. Stream com dreno SÍNCRONO (padrão Ô Vila seção 8.3): $response.stream
      // drena em paralelo e o acumulador ficava vazio; aqui a própria rota itera.
      const chatCall = () =>
        $ai.agent('agente-atendimento').chat({
          user_id: userId,
          conversation_id: conv.id,
          message: message,
          stream: true,
        })

      let iter = null
      try {
        iter = chatCall()
      } catch (chatErr1) {
        console.warn(
          '[atendimento-stream] Falha no 1o turno do agente, tentando retry único:',
          chatErr1 && chatErr1.message,
        )
        try {
          iter = chatCall()
        } catch (chatErr2) {
          console.error(
            '[atendimento-stream] Falha também no retry do turno do agente:',
            chatErr2 && chatErr2.message,
          )
        }
      }

      if (!iter) {
        e.response.header().set('Content-Type', 'text/event-stream')
        e.response.header().set('Cache-Control', 'no-cache')
        e.response.header().set('X-Conversation-Id', conv.id)
        const failMsg = {
          message:
            'O agente do Atendimento não conseguiu concluir a consulta agora. Tente novamente em instantes.',
        }
        e.response.write('event: error\ndata: ' + JSON.stringify(failMsg) + '\n\n')
        return
      }

      e.response.header().set('Content-Type', 'text/event-stream')
      e.response.header().set('Cache-Control', 'no-cache')
      e.response.header().set('X-Conversation-Id', conv.id)
      e.response.header().set('Access-Control-Expose-Headers', 'X-Conversation-Id')

      const sseWrite = function (eventName, dataObj) {
        try {
          e.response.write('event: ' + eventName + '\ndata: ' + JSON.stringify(dataObj) + '\n\n')
        } catch (_) {}
      }

      let streamReplyText = ''

      // PLANO B (iterador sem .next()): drena via $response.stream e grava a
      // resposta DENTRO do callback, no evento done (único lugar seguro).
      if (typeof iter.next !== 'function') {
        console.warn(
          '[atendimento-stream] iterador sem .next() — usando $response.stream com gravação no callback',
        )
        let cbText = ''
        $response.stream(e, iter, function (chunk) {
          try {
            let v = chunk
            if (v && typeof v === 'object' && v.value !== undefined && v.type === undefined) {
              v = v.value
            }
            if (!v) return
            let c = ''
            if (typeof v.content === 'string') c = v.content
            else if (v.data && typeof v.data.content === 'string') c = v.data.content
            if (c) cbText += c
            const ev =
              (typeof v.type === 'string' && v.type) ||
              (typeof v.event === 'string' && v.event) ||
              ''
            if ((ev === 'done' || ev === 'error') && cbText.trim().length > 0) {
              try {
                const saved = persistChatMessageChunked(conv.id, userId, 'assistant', cbText)
                if (saved.ok) {
                  console.log(
                    '[atendimento-stream] assistant saved (callback-drain) len=' +
                      String(cbText.length),
                  )
                } else {
                  console.error(
                    '[atendimento-stream] callback-drain: persistência falhou (texto segue entregue ao cliente)',
                  )
                }
              } catch (cbSaveErr) {
                console.error(
                  '[atendimento-stream] ERRO ao gravar resposta (callback-drain):',
                  cbSaveErr && cbSaveErr.message,
                )
              }
            }
          } catch (_) {}
        })
        return
      }

      try {
        for (let guard = 0; guard < 100000; guard++) {
          let step = null
          try {
            step = iter.next()
          } catch (nextErr) {
            console.error('[atendimento-stream] erro no iter.next():', nextErr && nextErr.message)
            break
          }
          if (!step) break
          let v = step
          if (v && typeof v === 'object' && v.done === true) {
            if (v.value === undefined || v.value === null) break
            v = v.value
          } else if (v && typeof v === 'object' && v.value !== undefined && v.type === undefined) {
            v = v.value
          }
          if (v === undefined || v === null) break
          if (typeof v === 'string') v = { type: 'chunk', content: v }

          let evType = ''
          let payload = v
          if (typeof v.type === 'string') {
            evType = v.type
          } else if (typeof v.event === 'string') {
            evType = v.event
            payload = v.data !== undefined ? v.data : v
          } else if (typeof v.content === 'string') {
            evType = 'chunk'
          } else {
            continue
          }

          if (evType === 'done') {
            // id definitivo é conv.id (mesma correção do Ô Vila 20/11)
            if (!payload || typeof payload !== 'object') payload = {}
            payload.conversation_id = conv.id
            if (typeof payload.message_id !== 'string') payload.message_id = ''
          }

          let c = ''
          if (payload && typeof payload.content === 'string') c = payload.content
          else if (payload && payload.data && typeof payload.data.content === 'string')
            c = payload.data.content
          if (c) streamReplyText += c

          sseWrite(evType, payload)
          if (evType === 'done' || evType === 'error') break
        }
      } catch (drainErr) {
        console.error('[atendimento-stream] erro no drain síncrono:', drainErr && drainErr.message)
      }

      // ---- 4. Fallback bloqueante quando o dreno não entrega texto (padrão Ô Vila 8.4)
      let replyText = streamReplyText
      if (!replyText || replyText.trim().length === 0) {
        let syncResult = null
        try {
          syncResult = $ai.agent('agente-atendimento').chat({
            user_id: userId,
            conversation_id: conv.id,
            message: message,
          })
        } catch (syncErr1) {
          console.warn(
            '[atendimento-stream] Fallback bloqueante (1a tentativa) falhou:',
            syncErr1 && syncErr1.message,
          )
          try {
            syncResult = $ai.agent('agente-atendimento').chat({
              user_id: userId,
              conversation_id: conv.id,
              message: message,
            })
          } catch (syncErr2) {
            console.error(
              '[atendimento-stream] Fallback bloqueante falhou no retry:',
              syncErr2 && syncErr2.message,
            )
          }
        }
        if (syncResult) {
          const syncText = String((syncResult && syncResult.content) || '')
          if (syncText.trim().length > 0) {
            replyText = syncText
            sseWrite('chunk', { content: syncText })
            sseWrite('done', { conversation_id: conv.id, message_id: '' })
          }
        }
      }

      // ---- 5. Persistência da resposta acumulada pelo dreno síncrono
      if (replyText && replyText.trim().length > 0) {
        try {
          const saved = persistChatMessageChunked(conv.id, userId, 'assistant', replyText)
          if (saved.ok) {
            console.log(
              '[atendimento-stream] assistant saved ids=[' +
                saved.ids.join(',') +
                '] len=' +
                String(replyText.length) +
                ' chunks=' +
                String(saved.ids.length),
            )
          } else {
            console.error(
              '[atendimento-stream] persistência da resposta falhou (texto segue entregue ao cliente)',
            )
          }
        } catch (saveErr) {
          console.error(
            '[atendimento-stream] ERRO ao gravar resposta (não bloqueando o turno):',
            saveErr && saveErr.message,
          )
        }
      }
      return
    } catch (err) {
      if (err instanceof SkipAiConfigError)
        return e.json(503, { error: 'AI temporarily unavailable' })
      if (err instanceof SkipAiAgentsError) {
        const status = err.status || 500
        return e.json(status, { error: status >= 500 ? 'agent request failed' : err.message })
      }
      if (err instanceof SkipAiError) {
        const status = err.status || 502
        return e.json(status, { error: status >= 500 ? 'AI temporarily unavailable' : err.message })
      }
      throw err
    }
  },
  $apis.requireAuth(),
)

// P2.3: persistência da RESPOSTA do atendimento pelo NAVEGADOR — o texto
// completo só existe no frontend (recebido via streamAgentChat). Espelho da
// rota /backend/v1/o-vila/assistant-message, com agent_slug 'atendimento',
// idempotente por conversa+conteúdo; falha NUNCA derruba o turno (200 sempre).
routerAdd(
  'POST',
  '/backend/v1/atendimento/assistant-message',
  (e) => {
    const userId = String(e.auth?.id || '')
    if (!userId) return e.json(401, { error: 'Autenticação obrigatória.' })

    const body = e.requestInfo().body || {}
    const conversationId = String(body.conversation_id || '').trim()
    const content = String(body.content || '')
    if (!conversationId) {
      return e.json(400, { error: 'conversation_id é obrigatório.' })
    }
    if (!content || !content.trim()) {
      return e.json(400, { error: 'content não pode ser vazio.' })
    }
    const MAX_INBOUND = 200000
    let trimmed = content.trim()
    if (trimmed.length > MAX_INBOUND) {
      trimmed = trimmed.substring(0, MAX_INBOUND)
    }

    const persistChatMessageChunked = function (cid, uid, text) {
      const out = { ok: false, ids: [], truncated: false }
      try {
        const raw = String(text || '')
        if (raw.trim().length === 0) return out
        const msgCol = $app.findCollectionByNameOrId('ai_chat_messages')
        const savePiece = function (piece) {
          const rec = new Record(msgCol)
          rec.set('conversation_id', cid)
          rec.set('agent_slug', 'atendimento')
          rec.set('role', 'assistant')
          rec.set('content', piece)
          rec.set('user_id', uid)
          $app.save(rec)
          out.ids.push(rec.id)
        }
        if (raw.length <= 4800) {
          try {
            savePiece(raw)
            out.ok = true
            return out
          } catch (singleErr) {
            console.warn(
              '[atendimento-persist] gravação única falhou (' +
                String((singleErr && singleErr.message) || singleErr) +
                ') — usando chunks',
            )
          }
        }
        const CHUNK = 4800
        const MAX_PIECES = 20
        let pieces = []
        for (let i = 0; i < raw.length && pieces.length < MAX_PIECES; i += CHUNK) {
          pieces.push(raw.substring(i, i + CHUNK))
        }
        if (raw.length > pieces.length * CHUNK) {
          pieces[pieces.length - 1] =
            pieces[pieces.length - 1] + '\n\n(resposta truncada pelo sistema por limite de tamanho)'
          out.truncated = true
        }
        for (let p = 0; p < pieces.length; p++) savePiece(pieces[p])
        out.ok = true
        return out
      } catch (chunkErr) {
        console.error(
          '[atendimento-persist] falha na persistência chunked: ' +
            String((chunkErr && chunkErr.message) || chunkErr),
        )
        return out
      }
    }

    // IDEMPOTÊNCIA: aspas simples e {:param} (aspas duplas falham em silêncio na JSVM)
    try {
      const recent = $app.findRecordsByFilter(
        'ai_chat_messages',
        "agent_slug = 'atendimento' && conversation_id = {:cid} && role = 'assistant'",
        '-created',
        25,
        0,
        { cid: conversationId },
      )
      for (let i = 0; i < recent.length; i++) {
        const prev = String(recent[i].getString('content') || '')
        if (prev && (prev === trimmed || trimmed.indexOf(prev) !== -1)) {
          return e.json(200, { ok: true, duplicated: true, id: recent[i].getString('id') })
        }
      }
    } catch (dupErr) {
      console.warn(
        '[atendimento-persist] checagem de duplicidade falhou (gravando mesmo assim):',
        dupErr && dupErr.message,
      )
    }

    try {
      const saved = persistChatMessageChunked(conversationId, userId, trimmed)
      if (saved.ok) {
        try {
          console.log(
            '[atendimento-persist] assistant saved ids=[' +
              saved.ids.join(',') +
              '] conversation=' +
              conversationId +
              ' len=' +
              String(trimmed.length),
          )
        } catch (_) {}
        return e.json(200, {
          ok: true,
          id: saved.ids[0] || '',
          ids: saved.ids,
          chunks: saved.ids.length,
          truncated: saved.truncated,
        })
      }
      console.error(
        '[atendimento-persist] persistência falhou por completo; 200 persisted=false conversation=' +
          conversationId,
      )
      return e.json(200, { ok: true, persisted: false })
    } catch (err) {
      console.error(
        '[atendimento-persist] falha inesperada (não bloqueando o turno):',
        err && err.message,
      )
      return e.json(200, { ok: true, persisted: false })
    }
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/atendimento-chats',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('auth required')
    const limit = parseInt(e.requestInfo().query?.limit || '30', 10) || 30
    return e.json(
      200,
      $ai.agent('agente-atendimento').listConversations({ user_id: userId, limit }),
    )
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/atendimento-chats/{conversationId}/messages',
  (e) => {
    try {
      const userId = e.auth?.id
      if (!userId) return e.unauthorizedError('auth required')
      return e.json(
        200,
        $ai.agent('agente-atendimento').listMessages({
          conversation_id: e.request.pathValue('conversationId'),
          user_id: userId,
        }),
      )
    } catch (err) {
      if (err instanceof SkipAiAgentsError) {
        const status = err.status || 500
        return e.json(status, { error: status >= 500 ? 'conversation lookup failed' : err.message })
      }
      return e.json(500, { error: 'conversation lookup failed' })
    }
  },
  $apis.requireAuth(),
)
