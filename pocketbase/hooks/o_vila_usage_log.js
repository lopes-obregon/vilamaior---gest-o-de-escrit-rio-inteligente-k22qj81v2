// FASE 1.3 — LOG DE USO DO Ô VILA NO CHAT DIRETO
// Grava um registro em ai_usage_logs (action_type = chat_direct) para toda
// consulta respondida pelo chat do Assistente. O caminho de WhatsApp já grava
// seus próprios logs e NÃO é alterado por este hook.
//
// POST /backend/v1/o-vila/usage-log
//  body: { conversation_id, user_message, agent_response, status, model }
//
// IMPORTANTE (JSVM do PocketBase): toda a lógica fica DENTRO do callback da
// rota — nada no nível de topo do arquivo ("Hook scoping error").

routerAdd(
  'POST',
  '/backend/v1/o-vila/usage-log',
  (e) => {
    try {
      const userId = e.auth?.id
      if (!userId) return e.unauthorizedError('auth required')

      const body = e.requestInfo().body || {}
      const userMessage = String(body.user_message || '').slice(0, 1000)
      const agentResponse = String(body.agent_response || '').slice(0, 2000)
      const status = ['success', 'error', 'refused_lgpd'].includes(String(body.status))
        ? String(body.status)
        : 'success'
      const conversationId = String(body.conversation_id || '').slice(0, 100)

      const usageCol = $app.findCollectionByNameOrId('ai_usage_logs')
      const usage = new Record(usageCol)
      usage.set('agent_slug', 'o-vila')
      usage.set('user_id', userId)
      usage.set('action_type', 'chat_direct')
      usage.set('input_summary', userMessage || '(sem texto)')
      usage.set('output_summary', agentResponse || '(sem resposta)')
      usage.set('status', status)
      usage.set('accessed_data', {
        origin: 'chat_direct',
        conversation_id: conversationId,
      })
      $app.save(usage)

      return e.json(200, { success: true, log_id: usage.id })
    } catch (err) {
      $app.logger().error('[o-vila-usage] Erro ao gravar ai_usage_logs:', err.message)
      return e.json(500, { error: 'Falha ao gravar o log de uso.' })
    }
  },
  $apis.requireAuth(),
)
