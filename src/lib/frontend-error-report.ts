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
    const message = String(obj.message || obj.error || obj.reason || 'erro desconhecido')
    const stack = typeof obj.stack === 'string' ? obj.stack : ''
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
      ua: (() => {
        try {
          return navigator.userAgent
        } catch {
          return ''
        }
      })(),
    }

    // Base normalizada: se VITE_POCKETBASE_URL chegar vazia ao build, pb.baseUrl
    // é "/" e a interpolação produziria "//frontend-error-log" (protocol-relative,
    // host inválido) — o fetch falhava em silêncio e o crash nunca chegava ao
    // servidor (coleção frontend_errors vazia, sem POST nos logs). Aqui a barra
    // final é removida para garantir URL relativa correta em qualquer build.
    const base = String((pb as { baseUrl?: string })?.baseUrl || '/')
      .trim()
      .replace(/\/+$/, '')
    // fetch nativo: não depende do estado da sessão/auth e nunca rejeita para fora
    fetch(`${base}/frontend-error-log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {
      /* backend indisponível: o erro continua no console do navegador */
    })
  } catch {
    /* nunca propagar um erro do próprio relator */
  }
}

export default reportFrontendError
