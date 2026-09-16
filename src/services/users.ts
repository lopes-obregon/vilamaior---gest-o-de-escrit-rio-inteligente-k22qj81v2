import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'

export interface GetUsersOptions {
  expand?: string
  sort?: string
  filter?: string
  role?: string
  forceRefresh?: boolean
}

const CACHE_TTL = 5000
const cache = new Map<string, { data: any[]; timestamp: number }>()

export function getUsers(options?: GetUsersOptions): Promise<any[]> {
  const expand = options?.expand
  const sort = options?.sort || 'name'
  const filter = options?.filter || (options?.role ? `role = '${options.role}'` : undefined)
  const key = `users:${sort}:${expand || ''}:${filter || ''}`

  if (!options?.forceRefresh) {
    const cached = cache.get(key)
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return Promise.resolve(cached.data)
    }
  }

  return dedupeRequest(key, async () => {
    const result = await withRetry(() =>
      pb.collection('users').getList(1, 500, { expand, sort, filter }),
    )
    const data = result.items
    cache.set(key, { data, timestamp: Date.now() })
    return data
  })
}

export function invalidateUsersCache() {
  cache.clear()
}
