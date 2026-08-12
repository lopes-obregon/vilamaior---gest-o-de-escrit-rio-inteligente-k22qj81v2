import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'

export type CategoryType = 'entrada' | 'saida'
export type CategoryGroupType = 'banking' | 'fixed_expense' | 'contract_revenue'

export interface Category {
  id: string
  name: string
  type: CategoryType
  category_group: CategoryGroupType
  is_active: boolean
  created: string
  updated: string
}

export interface CategoryFormData {
  name: string
  type: CategoryType
  category_group: CategoryGroupType
  is_active?: boolean
}

export const getCategories = () =>
  dedupeRequest('categories:fullList', () =>
    withRetry(() => pb.collection('categories').getFullList<Category>({ sort: 'name' })),
  )

export const getActiveCategories = () =>
  pb.collection('categories').getFullList<Category>({
    filter: 'is_active = true',
    sort: 'name',
  })

export const createCategory = (data: CategoryFormData) =>
  pb.collection('categories').create<Category>({ ...data, is_active: data.is_active ?? true })

export const updateCategory = (id: string, data: Partial<CategoryFormData>) =>
  pb.collection('categories').update<Category>(id, data)

export const deleteCategory = (id: string) => pb.collection('categories').delete(id)
