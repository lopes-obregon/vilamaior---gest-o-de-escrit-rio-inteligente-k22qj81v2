/// <reference path="../pb_data/types.d.ts" />
/**
 * Hook: POST /frontend-error-log
 *
 * Recebe erros capturados no NAVEGADOR (window.onerror, unhandledrejection e
 * componentDidCatch dos ErrorBoundary) e os registra no stream de logs do
 * backend. Motivo: até a 0.0.237 o crash da rota "/" era 100% invisível para
 * o servidor — o stack só existia no console do dispositivo do usuário.
 *
 * Endpoint deliberadamente público (sem auth): um crash pode acontecer antes
 * do login ou com a sessão corrompida — exigir token perderia justamente os
 * erros que precisamos ver. Não grava nada no banco, só console.log.
 */
routerAdd(
  'POST',
  '/frontend-error-log',
  (e) => {
    try {
      const info = e.requestInfo()

      let kind = 'frontend'
      let message = ''
      let stack = ''
      let path = ''
      let ua = ''
      let userId = ''

      try {
        const body = info.body || {}
        kind = String(body.kind || 'frontend').slice(0, 60)
        message = String(body.message || '').slice(0, 1200)
        stack = String(body.stack || '').slice(0, 4000)
        path = String(body.path || '').slice(0, 200)
        ua = String(body.ua || '').slice(0, 300)
      } catch {
        /* body indisponível: segue com valores vazios */
      }

      try {
        const auth = info.auth
        userId = auth && auth.id ? String(auth.id) : 'anônimo'
      } catch {
        userId = 'anônimo'
      }

      console.log(
        `[FRONTEND ERROR][${kind}] path=${path} user=${userId} msg=${message}` +
          (stack ? ` | stack=${stack}` : '') +
          (ua ? ` | ua=${ua}` : ''),
      )
    } catch (err) {
      console.warn('[FRONTEND ERROR] falha ao processar relatório:', err)
    }

    return e.json(204, null)
  },
  /* sem middlewares de auth: endpoint de diagnóstico público */
)
