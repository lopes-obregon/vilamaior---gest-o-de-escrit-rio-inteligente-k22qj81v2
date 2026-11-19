// Pacote "histórico do Ô Vila" — ITEM 1a.
// Rota de PERSISTÊNCIA DA RESPOSTA do assistente pelo NAVEGADOR: o texto
// completo da resposta só existe no frontend (recebido via streamAgentChat) —
// o dreno síncrono do iterador no servidor não funciona (lazy stream,
// reply_len=0 provado em logs). Esta rota recebe o texto do navegador e grava
// em ai_chat_messages (role='assistant'), idempotente por conversa+conteúdo.
routerAdd(
  'POST',
  '/backend/v1/o-vila/assistant-message',
  (e) => {
    try {
      const body = e.requestInfo().body || {}
      const userId = String(e.auth?.id || '')
      if (!userId) return e.json(401, { error: 'Autenticação obrigatória.' })

      const conversationId = String(body.conversation_id || '').trim()
      const content = String(body.content || '')
      if (!conversationId) {
        return e.json(400, { error: 'conversation_id é obrigatório.' })
      }
      // Recusa content vazio/whitespace (fonte da bolha fantasma "Mensagem vazia").
      if (!content || !content.trim()) {
        return e.json(400, { error: 'content não pode ser vazio.' })
      }
      const trimmed = content.trim().substring(0, 20000)

      // -------------------------------------------------------------
      // IDEMPOTÊNCIA: se a conversa JÁ tem mensagem de assistente com o
      // mesmo conteúdo, não duplica. Filtro com ASPAS SIMPLES e {:param}
      // (aspas duplas em filtros JSVM falham em silêncio — gotcha conhecido).
      // -------------------------------------------------------------
      try {
        const recent = $app.findRecordsByFilter(
          'ai_chat_messages',
          "agent_slug = 'o-vila' && conversation_id = {:cid} && role = 'assistant'",
          '-created',
          5,
          0,
          { cid: conversationId },
        )
        for (let i = 0; i < recent.length; i++) {
          const prev = String(recent[i].getString('content') || '')
          if (prev && prev === trimmed) {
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

      const msgCol = $app.findCollectionByNameOrId('ai_chat_messages')
      const rec = new Record(msgCol)
      rec.set('conversation_id', conversationId)
      rec.set('agent_slug', 'o-vila')
      rec.set('role', 'assistant')
      rec.set('content', trimmed)
      rec.set('user_id', userId)
      $app.save(rec)

      try {
        console.log(
          '[o-vila-persist] assistant saved id=' +
            rec.id +
            ' conversation=' +
            conversationId +
            ' len=' +
            String(trimmed.length),
        )
      } catch (_) {}

      return e.json(200, { ok: true, id: rec.id })
    } catch (err) {
      console.error('[o-vila-persist] falha ao gravar resposta do assistente:', err && err.message)
      return e.json(500, { error: 'Falha ao persistir a resposta do assistente.' })
    }
  },
  $apis.requireAuth(),
)
