import pb from '@/lib/pocketbase/client'

export interface SavedFilter {
  id: string
  user_id: string
  page: string // e.g. 'contratos', 'faturas', 'clientes'
  name: string
  filters: Record<string, any>
  created?: string
  updated?: string
}

export async function getSavedFilters(page: string): Promise<SavedFilter[]> {
  try {
    const userId = pb.authStore.record?.id
    if (!userId) return []

    const records = await pb.collection('saved_filters').getFullList<SavedFilter>({
      filter: `user_id = "${userId}" && page = "${page}"`,
      sort: '-created',
    })
    return records
  } catch (err) {
    console.warn(`Error fetching saved filters for ${page}:`, err)
    return []
  }
}

export async function createSavedFilter(data: {
  page: string
  name: string
  filters: Record<string, any>
}): Promise<SavedFilter> {
  const userId = pb.authStore.record?.id
  if (!userId) throw new Error('Usuário não autenticado')

  return pb.collection('saved_filters').create<SavedFilter>({
    user_id: userId,
    page: data.page,
    name: data.name,
    filters: data.filters,
  })
}

export async function updateSavedFilter(
  id: string,
  data: { name?: string; filters?: Record<string, any> },
): Promise<SavedFilter> {
  return pb.collection('saved_filters').update<SavedFilter>(id, data)
}

export async function deleteSavedFilter(id: string): Promise<boolean> {
  return pb.collection('saved_filters').delete(id)
}
