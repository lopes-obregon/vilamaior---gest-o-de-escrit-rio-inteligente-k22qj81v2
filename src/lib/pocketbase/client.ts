import PocketBase from 'pocketbase'

const pb = new PocketBase(import.meta.env.VITE_POCKETBASE_URL)
pb.autoCancellation(false)

// Limpeza e redefinição segura do SSE de realtime em trocas de autenticação.
// O PocketBase retorna 403 ("The current and the previous request authorization don't match.")
// quando uma subscrição realtime ativa é reenviada com um token de autorização diferente da anterior.
// Ao detectar mudança de token ou logout, cancelamos todas as inscrições ativas no serviço realtime
// e desconectamos a conexão SSE anterior para permitir que novas conexões se autentiquem do zero.
let lastAuthToken: string = pb.authStore.token || ''

pb.authStore.onChange((newToken) => {
  const tokenChanged = newToken !== lastAuthToken
  lastAuthToken = newToken || ''

  if (tokenChanged) {
    try {
      // pb.realtime.unsubscribe() remove todas as inscrições e fecha o EventSource
      pb.realtime.unsubscribe().catch((err) => {
        // Ignora silenciosamente erros de desinscrição/abort
        if (!err?.isAbort) {
          console.debug(
            '[pocketbase:realtime] erro silencioso ao limpar realtime na mudança de auth:',
            err?.message || err,
          )
        }
      })
    } catch {
      // Ignorar falhas de desconexão
    }
  }
})

// Tratamento global para erros unhandled de realtime / 403 para que NUNCA quebrem a aplicação ou exibam ErrorBoundary
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason
    const msg = String(reason?.message || reason || '')
    const isRealtimeAuthMismatch =
      msg.includes("The current and the previous request authorization don't match") ||
      (reason?.status === 403 &&
        (reason?.url?.includes('/api/realtime') || msg.includes('/api/realtime')))

    if (isRealtimeAuthMismatch) {
      // Impedir que o erro estoure na tela (ErrorBoundary/overlay)
      event.preventDefault()
      console.warn('[pocketbase:realtime] Conflito de autorização em tempo real suprimido:', msg)

      // Limpar o realtime para recomeçar limpo
      try {
        pb.realtime.unsubscribe().catch(() => {})
      } catch {
        // noop
      }
    }
  })
}

export default pb
