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

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'An unexpected error occurred.'
}

/** Erro de unicidade (índice UNIQUE do PocketBase) → mensagem PT-BR amigável. */
export function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof ClientResponseError)) return false
  if (error.status !== 400) return false
  const fieldErrors = extractFieldErrors(error)
  const fieldMsgs = Object.values(fieldErrors)
  const temUniqueEmCampo = fieldMsgs.length > 0 && fieldMsgs.every((m) => /unique/i.test(m))
  const uniqueNoCorpo = /unique/i.test(error.response?.message || '')
  return temUniqueEmCampo || (!fieldMsgs.length && uniqueNoCorpo)
}
