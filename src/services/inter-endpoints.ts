// Endpoints oficiais da API de Cobrança e Pix do Banco Inter (referência: docs do Banco Inter/Inter API).
// URLs confirmadas pelo usuário nesta tarefa:
// - Produção: https://cdpj.partners.bancointer.com.br
// - Sandbox:  https://cdpj-sandbox.partners.uatinter.co
export const INTER_PRODUCTION_BASE_URL = 'https://cdpj.partners.bancointer.com.br'
export const INTER_SANDBOX_BASE_URL = 'https://cdpj-sandbox.partners.uatinter.co'

// Caminho de exemplo de endpoint do Inter com parâmetro na URL (webhooks de boleto).
export const INTER_DEFAULT_ENDPOINT_PATH = '/banking/v2/webhooks/{tipoWebhook}'

// Remove a URL base (produção ou sandbox) do início do caminho, se o usuário tiver colado a URL inteira.
export function stripInterBaseUrl(url: string): string {
  const trimmed = (url || '').trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    const candidate = `${parsed.pathname}${parsed.search || ''}`
    return candidate.startsWith('/') ? candidate : `/${candidate}`
  } catch (_) {
    // Valor digitado sem protocolo (ex.: 'cdpj.partners.../webhooks'): mantém como está.
    return trimmed
  }
}

// Normaliza o caminho do endpoint, mantendo placeholders como {tipoWebhook} para o usuário preencher.
// Preserva o path (inclusive placeholders), remove duplicidade de '/' apenas na junção com a base.
export function resolveInterEndpointPath(path: string): string {
  const raw = (path || '').trim()
  if (!raw) return ''
  const withoutBase = stripInterBaseUrl(raw)
  return withoutBase.startsWith('/') ? withoutBase : `/${withoutBase}`
}
