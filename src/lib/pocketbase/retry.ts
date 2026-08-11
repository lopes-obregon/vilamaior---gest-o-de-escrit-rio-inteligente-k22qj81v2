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
  maxRetries = 3,
  baseDelay = 800,
): Promise<T> {
  let lastError: unknown
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error
      const shouldRetry = isRateLimited(error) || isNetworkError(error)
      if (!shouldRetry || attempt === maxRetries) throw error
      const delay = baseDelay * Math.pow(2, attempt) + Math.random() * 300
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
