routerAdd(
  'GET',
  '/backend/v1/o-vila-chats',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('auth required')
    const limit = parseInt(e.requestInfo().query?.limit || '30', 10) || 30
    return e.json(200, $ai.agent('o-vila').listConversations({ user_id: userId, limit }))
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/o-vila-chats/{conversationId}/messages',
  (e) => {
    try {
      const userId = e.auth?.id
      if (!userId) return e.unauthorizedError('auth required')
      return e.json(
        200,
        $ai.agent('o-vila').listMessages({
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
