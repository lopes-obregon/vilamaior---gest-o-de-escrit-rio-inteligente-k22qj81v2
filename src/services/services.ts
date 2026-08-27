import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'

export interface ServiceItem {
  id: string
  name: string
  description?: string
  default_price?: number
  created: string
  updated: string
}

export interface ServiceFormData {
  name: string
  description?: string
  default_price?: number
}

export const getServices = () =>
  dedupeRequest('services:fullList', () =>
    withRetry(() =>
      pb.collection('services').getFullList<ServiceItem>({
        sort: 'name',
      }),
    ),
  )

export const createService = (data: ServiceFormData) =>
  pb.collection('services').create<ServiceItem>(data)

export const updateService = (id: string, data: Partial<ServiceFormData>) =>
  pb.collection('services').update<ServiceItem>(id, data)

export const deleteService = (id: string) => pb.collection('services').delete(id)
