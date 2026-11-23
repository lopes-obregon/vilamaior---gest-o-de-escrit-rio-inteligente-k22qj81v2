/// <reference path="../pb_data/types.d.ts" />
/**
 * Hook: POST /backend/v1/frontend-error-log
 *
 * Recebe erros capturados no NAVEGADOR (window.onerror, unhandledrejection e
 * componentDidCatch dos ErrorBoundary) e:
 *  1. grava um registro na coleção `frontend_errors` (criada pela migration 0114);
 *  2. imprime no stream de logs do backend (console.log) — diagnóstico imediato.
 *
 * Antes da 0114 a coleção não existia e o POST respondia 404 — os crashes da
 * rota "/" eram 100% invisíveis para o servidor.
 *
 * Endpoint deliberadamente público (sem auth): um crash pode acontecer antes
 * do login ou com a sessão corrompida — exigir token perderia justamente os
 * erros que precisamos ver. A coleção aceita create de autenticados (regra da
 * 0114); aqui a gravação é server-side com $app, best-effort: qualquer falha
 * não derruba o endpoint e o erro segue para o console.log.
 */
routerAdd(
  'POST',
  '/backend/v1/frontend-error-log',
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
        // Fila precoce do index.html envia page/href; módulo React envia path.
        path = String(body.path || body.href || body.page || '').slice(0, 200)
        // Fila precoce envia ua; fallback: header User-Agent do próprio request.
        ua = String(body.ua || '').slice(0, 300)
        if (!ua) {
          try {
            ua = String(e.request.header.get('User-Agent') || '').slice(0, 300)
          } catch (_) {}
        }
      } catch {
        /* body indisponível: segue com valores vazios */
      }

      // Última linha de defesa: nunca gravar url/ua vazios quando o request
      // tem a informação (crash de boot gravava url='' e user_agent='').
      try {
        if (!path) {
          path = String(e.request.url || '').slice(0, 200)
        }
        if (!ua) {
          ua = String(e.request.header.get('User-Agent') || '').slice(0, 300)
        }
      } catch (_) {}

      try {
        const auth = info.auth
        userId = auth && auth.id ? String(auth.id) : 'anônimo'
      } catch {
        userId = 'anônimo'
      }

      // Aceita payload vindo da fila precoce do index.html (campos extras)
      try {
        const body2 = info.body || {}
        const early = body2.source
        if (early && !kind.startsWith('early-')) {
          kind = String(early).slice(0, 60)
        }
      } catch {
        /* noop */
      }

      // Gravação na coleção frontend_errors (best-effort — nunca quebra o endpoint)
      try {
        const col = $app.findCollectionByNameOrId('frontend_errors')
        const rec = new Record(col)
        rec.set('level', 'error')
        rec.set('kind', kind)
        rec.set('message', message || '(sem mensagem)')
        rec.set('stack', stack)
        rec.set('url', path)
        rec.set('user_agent', ua)
        if (userId && userId !== 'anônimo') {
          rec.set('user_id', userId)
        }
        $app.save(rec)
      } catch (err) {
        console.warn('[FRONTEND ERROR] falha ao gravar em frontend_errors:', err)
      }

      console.log(
        `[FRONTEND ERROR][${kind}] path=${path} user=${userId} msg=${message}` +
          (stack ? ` | stack=${stack}` : '') +
          (ua ? ` | ua=${ua}` : ''),
      )
    } catch (err) {
      console.warn('[FRONTEND ERROR] falha ao processar relatório:', err)
    }

    // 204 com corpo é proibido pelo net/http ("jsontext: write error ... does
    // not allow body") e cada relatório virava um ERROR nos requests log.
    // 200 sem payload: o frontend só verifica res.ok, status algum é lido.
    return e.json(200, null)
  },
  /* sem middlewares de auth: endpoint de diagnóstico público */
)
