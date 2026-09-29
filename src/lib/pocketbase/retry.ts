import { ClientResponseError } from 'pocketbase'

export function isRateLimited(error: unknown): boolean {
  return error instanceof ClientResponseError && error.status === 429
}

export function isNetworkError(error: unknown): boolean {
  if (error instanceof ClientResponseError) return error.status === 0
  if (error instanceof TypeError) return true
  return false
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 2,
  baseDelay = 400,
): Promise<T> {
  let lastError: unknown
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error
      // Para 429 (Rate Limited), falha imediatamente para não sobrecarregar
      // o servidor com cascata de retries e evitar loops infinitos.
      if (isRateLimited(error)) {
        throw error
      }
      const shouldRetry = isNetworkError(error)
      if (!shouldRetry || attempt === maxRetries) throw error
      const delay = Math.min(baseDelay * Math.pow(1.5, attempt) + Math.random() * 150, 1500)
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }
  throw lastError
}

const inflight = new Map<string, Promise<unknown>>()

export function dedupeRequest<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key)
  if (existing) return existing as Promise<T>
  const promise = fn().finally(() => inflight.delete(key))
  inflight.set(key, promise)
  return promise
}
