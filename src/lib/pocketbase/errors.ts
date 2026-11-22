import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

export function extractFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ClientResponseError)) return {}
  const data = error.response?.data
  if (!data || typeof data !== 'object') return {}
  const errors: FieldErrors = {}
  for (const [field, detail] of Object.entries(data)) {
    if (
      detail &&
      typeof detail === 'object' &&
      'message' in detail &&
      typeof (detail as { message: unknown }).message === 'string'
    ) {
      errors[field] = (detail as { message: string }).message
    }
  }
  return errors
}

/**
 * P10.2 (D27): a mensagem REAL do servidor em português — nada de
 * "Failed to create record" cru. Une field-errors (400), mensagem do corpo
 * (rotas /backend/v1, campo `error`) e o texto do ClientResponseError.
 */
export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error
      ? error.message
      : 'Não foi possível concluir a operação. Tente novamente.'
  }

  // 1) Corpo com `error` (rotas próprias /backend/v1/*)
  const body = error.response as { error?: unknown; message?: unknown } | undefined
  const bodyError = body?.error
  const bodyMessage = body?.message
  if (typeof bodyError === 'string' && bodyError.trim()) return bodyError
  if (typeof bodyMessage === 'string' && bodyMessage.trim()) return bodyMessage

  // 2) Erros por campo do PocketBase (400): junta as mensagens reais
  const fieldMsgs = Object.values(extractFieldErrors(error))
  if (fieldMsgs.length > 0) return fieldMsgs.join(' ')

  // 3) Fallback por status HTTP, sempre em português
  const status = error.status
  if (status === 400) return 'Dados inválidos: confira os campos obrigatórios e tente novamente.'
  if (status === 403) return 'Você não tem permissão para esta operação.'
  if (status === 404) return 'Registro não encontrado — ele pode ter sido excluído.'
  if (status === 429)
    return 'Muitas requisições em sequência. Aguarde alguns segundos e tente de novo.'
  if (status && status >= 500) return 'Erro interno do servidor. Tente novamente em instantes.'

  return error.message || 'Não foi possível concluir a operação. Tente novamente.'
}

/** Extrai a mensagem de qualquer rota /backend/v1 própria (campo `error`). */
export function getRouteErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ClientResponseError) {
    const body = error.response as { error?: unknown; message?: unknown } | undefined
    if (typeof body?.error === 'string' && body.error.trim()) return body.error
    if (typeof body?.message === 'string' && body.message.trim()) return body.message
    return getErrorMessage(error)
  }
  return error instanceof Error && error.message ? error.message : fallback
}
