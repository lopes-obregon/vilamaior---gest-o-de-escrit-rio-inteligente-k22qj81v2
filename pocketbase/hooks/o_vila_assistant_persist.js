// Pacote "histórico do Ô Vila" — ITEM 1a/1c (pacote 0.0.258).
// Rota de PERSISTÊNCIA DA RESPOSTA do assistente pelo NAVEGADOR: o texto
// completo da resposta só existe no frontend (recebido via streamAgentChat) —
// o dreno síncrono do iterador no servidor não funciona (lazy stream,
// reply_len=0 provado em logs). Esta rota recebe o texto do navegador e grava
// em ai_chat_messages (role='assistant'), idempotente por conversa+conteúdo.
//
// ITEM 1 (pacote 0.0.258): respostas > max do campo content quebravam a
// gravação com HTTP 500 (prova em logs: "Must be no more than 5000
// character(s)"). Correção em camadas:
//  (a) migration 0120 eleva o max para 100000;
//  (b) persistência chunked INLINE no corpo do callback (regra da JSVM:
//      nenhum require de lib local e nenhuma função top-level referenciada
//      em callbacks — callbacks rodam em pool separado);
//  (c) falha de persistência NUNCA derruba o turno: responde 200 com
//      persisted=false — o usuário já recebeu o texto pelo stream, silenciá-lo
//      era o bug (o 500 fazia o frontend descartar a resposta exibida).

routerAdd(
  'POST',
  '/backend/v1/o-vila/assistant-message',
  (e) => {
    const userId = String(e.auth?.id || '')
    if (!userId) return e.json(401, { error: 'Autenticação obrigatória.' })

    const body = e.requestInfo().body || {}
    const conversationId = String(body.conversation_id || '').trim()
    const content = String(body.content || '')
    if (!conversationId) {
      return e.json(400, { error: 'conversation_id é obrigatório.' })
    }
    // Recusa content vazio/whitespace (fonte da bolha fantasma "Mensagem vazia").
    if (!content || !content.trim()) {
      return e.json(400, { error: 'content não pode ser vazio.' })
    }
    // (b) Truncamento seguro da mensagem do usuário (usuário não envia 1 MB
    // de texto para o log; o texto de resposta vem do stream do agente).
    const MAX_INBOUND = 200000
    let trimmed = content.trim()
    let inTruncated = false
    if (trimmed.length > MAX_INBOUND) {
      trimmed = trimmed.substring(0, MAX_INBOUND)
      inTruncated = true
    }

    // -------------------------------------------------------------
    // PERSISTÊNCIA CHUNKED INLINE — função local do CORPO deste callback
    // (regra da JSVM do PocketBase: callbacks executam em pool separado;
    // nada de escopo top-level). Estratégia: texto ≤ 4800 → 1 registro;
    // maior → fatias de 4800 (cabe no max antigo de 5000 e no novo de
    // 100000 da migration 0120); cap de 20 fatias com aviso de truncamento.
    // NUNCA lança.
    // -------------------------------------------------------------
    const persistChatMessageChunked = function (cid, uid, text) {
      const out = { ok: false, ids: [], truncated: false }
      try {
        const raw = String(text || '')
        if (raw.trim().length === 0) return out
        const msgCol = $app.findCollectionByNameOrId('ai_chat_messages')
        const savePiece = function (piece) {
          const rec = new Record(msgCol)
          rec.set('conversation_id', cid)
          rec.set('agent_slug', 'o-vila')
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
            // Base ainda com max antigo menor que o texto: cai no chunking.
            console.warn(
              '[o-vila-persist] gravação única falhou (' +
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
        for (let p = 0; p < pieces.length; p++) {
          savePiece(pieces[p])
        }
        out.ok = true
        return out
      } catch (chunkErr) {
        console.error(
          '[o-vila-persist] falha na persistência chunked: ' +
            String((chunkErr && chunkErr.message) || chunkErr),
        )
        return out
      }
    }

    // -------------------------------------------------------------
    // IDEMPOTÊNCIA: se a conversa JÁ tem mensagem de assistente com o
    // mesmo conteúdo, não duplica. Filtro com ASPAS SIMPLES e {:param}
    // (aspas duplas em filtros JSVM falham em silêncio — gotcha conhecido).
    // Com chunks, compara cada chunk gravado contra a fatia correspondente
    // do texto recebido (a resposta completa nunca cabe num campo).
    // -------------------------------------------------------------
    try {
      const recent = $app.findRecordsByFilter(
        'ai_chat_messages',
        "agent_slug = 'o-vila' && conversation_id = {:cid} && role = 'assistant'",
        '-created',
        25,
        0,
        { cid: conversationId },
      )
      for (let i = 0; i < recent.length; i++) {
        const prev = String(recent[i].getString('content') || '')
        if (prev && (prev === trimmed || trimmed.indexOf(prev) !== -1)) {
          return e.json(200, {
            ok: true,
            duplicated: true,
            id: recent[i].getString('id'),
          })
        }
      }
    } catch (dupErr) {
      // Falha na checagem: segue com a gravação (melhor duplicar raro do
      // que perder a resposta).
      console.warn(
        '[o-vila-persist] checagem de duplicidade falhou (gravando mesmo assim):',
        dupErr && dupErr.message,
      )
    }

    try {
      // (b) chunks defensivos INLINE: gravação única → chunks ordenados →
      // truncado com "(resposta truncada)". Nunca perde o texto, nunca lança.
      const saved = persistChatMessageChunked(conversationId, userId, trimmed)

      if (saved.ok) {
        try {
          console.log(
            '[o-vila-persist] assistant saved ids=[' +
              saved.ids.join(',') +
              '] conversation=' +
              conversationId +
              ' len=' +
              String(trimmed.length) +
              ' chunks=' +
              String(saved.ids.length) +
              ' truncated=' +
              String(saved.truncated || inTruncated),
          )
        } catch (_) {}
        // (c) 200 mesmo truncado: o usuário JÁ recebeu o texto pelo stream.
        return e.json(200, {
          ok: true,
          id: saved.ids[0] || '',
          ids: saved.ids,
          chunks: saved.ids.length,
          truncated: saved.truncated || inTruncated,
        })
      }

      // Persistência falhou de verdade: ainda 200 — a resposta já chegou ao
      // usuário pelo stream; um 500 fazia o frontend descartá-la.
      console.error(
        '[o-vila-persist] persistência falhou por completo; respondendo 200 persisted=false ' +
          '(usuário já recebeu o texto pelo stream) conversation=' +
          conversationId,
      )
      return e.json(200, { ok: true, persisted: false })
    } catch (err) {
      // Defesa em última camada (o helper não lança, mas por segurança):
      // NUNCA 500 — o turno do usuário não pode ser descartado por falha de log.
      console.error(
        '[o-vila-persist] falha inesperada ao gravar resposta (não bloqueando o turno):',
        err && err.message,
      )
      return e.json(200, { ok: true, persisted: false })
    }
  },
  $apis.requireAuth(),
)
