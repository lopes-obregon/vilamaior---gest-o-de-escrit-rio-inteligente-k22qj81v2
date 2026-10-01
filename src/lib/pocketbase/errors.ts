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
  // Se a resposta retornou um campo "error" customizado no JSON da requisição (ex: endpoint /backend/v1/whatsapp/send)
  const rawData = error.response?.data || error.response
  if (rawData && typeof rawData === 'object') {
    if (
      'error' in rawData &&
      typeof (rawData as any).error === 'string' &&
      (rawData as any).error.trim()
    ) {
      return (rawData as any).error
    }
    if (
      'message' in rawData &&
      typeof (rawData as any).message === 'string' &&
      (rawData as any).message.trim()
    ) {
      return (rawData as any).message
    }
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'An unexpected error occurred.'
}
