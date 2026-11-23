/**
 * reportFrontendError — envia erros capturados no NAVEGADOR para o backend.
 *
 * O window.onerror / unhandledrejection do main.tsx e o componentDidCatch dos
 * ErrorBoundary só apareciam no console do dispositivo do usuário — nunca no
 * servidor —, o que tornava o crash da rota "/"undiagnosticável em produção.
 * Aqui o erro (kind, mensagem, stack limitada, rota) é enviado via POST para o
 * hook /frontend-error-log, que o imprime no stream de logs do PocketBase.
 *
 * Regras: nunca lança, nunca bloqueia (fire-and-forget), deduplica por
 * kind+mensagem para não gerar tempestade de requisições em loops de erro.
 *
 * A URL base é SEMPRE `import.meta.env.VITE_POCKETBASE_URL` — exatamente o
 * mesmo mecanismo dos clientes que funcionam (agent.ts, client-chat.tsx,
 * ovila-gate.ts). pb.baseUrl não é confiável aqui (o SDK não reflete a env
 * corretamente neste contexto e o POST morria em silêncio).
 */
import pb from '@/lib/pocketbase/client'

let recentKeys: string[] = []

function safePreview(detail: unknown): { message: string; stack: string } {
  if (typeof detail === 'string') return { message: detail, stack: '' }
  if (detail instanceof Error) {
    return { message: detail.message || 'Error', stack: detail.stack || '' }
  }
  if (detail && typeof detail === 'object') {
    const obj = detail as Record<string, unknown>

    // Eventos crus (ErrorEvent sem .error, erro de resource, Event genérico):
    // serializar o objeto produzia "[object Event]" sem stack — exatamente o
    // registro k0hs6y13ldnhhs4 da coleção frontend_errors. Extrai tipo, alvo
    // e posição do script em vez do String() cego.
    if (typeof Event !== 'undefined' && detail instanceof Event) {
      const ev = detail as Event & {
        error?: unknown
        filename?: string
        lineno?: number
        colno?: number
      }
      if (ev.error instanceof Error) {
        return { message: ev.error.message || 'Error', stack: ev.error.stack || '' }
      }
      const parts: string[] = [`type=${ev.type}`]
      const target = ev.target as { tagName?: string; src?: string; href?: string } | null
      if (target?.tagName) parts.push(`target=${target.tagName}`)
      const resource = target?.src || target?.href
      if (resource) parts.push(`src=${String(resource).slice(0, 300)}`)
      if (ev.filename) parts.push(`file=${ev.filename}`)
      if (ev.lineno) parts.push(`line=${ev.lineno}:${ev.colno || 0}`)
      const targetMessage = (target as { message?: string } | null)?.message
      if (targetMessage) parts.push(`msg=${String(targetMessage).slice(0, 200)}`)
      return { message: parts.join(' '), stack: '' }
    }

    // Objetos com shape de erro conhecido: prioriza message/stack reais.
    const nested = (obj.error || obj.reason) as unknown
    if (nested instanceof Error) {
      return { message: nested.message || 'Error', stack: nested.stack || '' }
    }

    let message = 'erro desconhecido'
    if (typeof obj.message === 'string' && obj.message) message = obj.message
    else if (typeof nested === 'string' && nested) message = nested
    else if (obj.error != null || obj.reason != null) {
      const n = (nested || obj.reason || obj.error) as Record<string, unknown> | null
      if (n && typeof n === 'object' && typeof n.message === 'string' && n.message) {
        message = n.message
      }
    }

    let stack = ''
    if (typeof obj.stack === 'string' && obj.stack) stack = obj.stack
    else if (nested && typeof nested === 'object' && typeof (nested as Error).stack === 'string') {
      stack = (nested as Error).stack
    }

    if (message === 'erro desconhecido') {
      try {
        const json = JSON.stringify(obj)
        if (json && json !== '{}') message = json.slice(0, 400)
      } catch {
        /* objeto não serializável — mantém o fallback */
      }
    }
    return { message, stack }
  }
  return { message: 'erro desconhecido', stack: '' }
}

export function reportFrontendError(kind: string, detail: unknown) {
  try {
    const { message, stack } = safePreview(detail)
    const key = `${kind}:${message.slice(0, 120)}`
    if (recentKeys.includes(key)) return
    if (recentKeys.length > 30) recentKeys = []
    recentKeys.push(key)

    // user: melhor esforço — o crash pode ocorrer com a sessão já corrompida.
    let user = ''
    try {
      user = pb.authStore.record?.id || ''
    } catch {
      user = ''
    }

    const payload = {
      kind: String(kind).slice(0, 60),
      message: String(message).slice(0, 1200),
      stack: String(stack).slice(0, 4000),
      user,
      path: (() => {
        try {
          return window.location.pathname
        } catch {
          return ''
        }
      })(),
      // href completo + user_agent sempre preenchidos: o critério de aceitação
      // 3 exige registro legível com URL e user_agent (antes gravavam vazios
      // quando o crash acontecia num estágio inicial).
      href: (() => {
        try {
          return String(window.location.href).slice(0, 300)
        } catch {
          return ''
        }
      })(),
      ua: (() => {
        try {
          return String(navigator.userAgent).slice(0, 300)
        } catch {
          return ''
        }
      })(),
    }

    // Mesma mecânica dos clientes que funcionam: VITE_POCKETBASE_URL do
    // import.meta.env + prefixo OBRIGATÓRIO /backend/v1 (hosts *.goskip.app
    // servem apenas o frontend estático — rotas de hook sem esse prefixo caem
    // no SPA e o POST morria em silêncio). Barra final removida para URL
    // correta em qualquer build.
    let base = String(import.meta.env.VITE_POCKETBASE_URL || '')
      .trim()
      .replace(/\/+$/, '')
    // Defesa extra: se o placeholder do env não foi substituído no build
    // (ex.: literal "%VITE_POCKETBASE_URL%" vazando), cai no global do
    // index.html — e se este também estiver com placeholder, aborta.
    if (!base || base.includes('%') || /shrd\d+\.internal\.goskip\.dev/.test(base) === false) {
      const globalUrl = (window as any).__VILAMAIOR_PB_URL__
      if (
        typeof globalUrl === 'string' &&
        globalUrl.startsWith('https://') &&
        !globalUrl.includes('%')
      ) {
        base = globalUrl.replace(/\/+$/, '')
      } else {
        return
      }
    }
    const url = `${base}/backend/v1/frontend-error-log`

    // keepalive: sobrevive ao descarregamento da página (crash → reload);
    // sendBeacon como fallback quando o fetch lança (janela morrendo).
    try {
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {})
    } catch {
      try {
        navigator.sendBeacon?.(url, JSON.stringify(payload))
      } catch {
        /* nada mais a fazer — o erro continua no console do navegador */
      }
    }
  } catch {
    /* nunca propagar um erro do próprio relator */
  }
}

// Descarrega a fila precoce de crashes (index.html) através do emissor
// completo (com kind, ua, path e dedupe). Roda uma única vez, 1s após o
// módulo carregar — dá tempo do main.tsx montar o auth store.
try {
  const queue = (window as any).__VILAMAIOR_ERROR_QUEUE__ as
    | Array<{ source: string; message: string; stack: string }>
    | undefined
  if (Array.isArray(queue) && queue.length > 0) {
    setTimeout(() => {
      try {
        const items = queue.splice(0, queue.length)
        for (const item of items) {
          reportFrontendError(item.source || 'early-error', {
            message: item.message,
            stack: item.stack,
          })
        }
        ;(window as any).__VILAMAIOR_FLUSH_ERRORS__?.()
      } catch {
        /* noop */
      }
    }, 1000)
  }
} catch {
  /* noop */
}

export default reportFrontendError
