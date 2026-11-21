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

    // Mesma mecânica dos clientes que funcionam: VITE_POCKETBASE_URL do
    // import.meta.env + prefixo OBRIGATÓRIO /backend/v1 (hosts *.goskip.app
    // servem apenas o frontend estático — rotas de hook sem esse prefixo caem
    // no SPA e o POST falhava em silêncio). Barra final removida para URL
    // correta em qualquer build.
    const base = String(import.meta.env.VITE_POCKETBASE_URL || '')
      .trim()
      .replace(/\/+$/, '')
    // fetch nativo: não depende do estado da sessão/auth e nunca rejeita para fora
    fetch(`${base}/backend/v1/frontend-error-log`, {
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
