import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'
import type { ServiceItem } from './services'

export interface ContractServiceItem {
  id: string
  contract_id: string
  service_id: string
  custom_price?: number
  custom_name?: string
  created: string
  updated: string
  expand?: {
    service_id?: ServiceItem
    contract_id?: any
  }
}

export interface ContractServiceFormData {
  contract_id: string
  service_id: string
  custom_price?: number
  custom_name?: string
}

export const getContractServices = (contractId: string) =>
  dedupeRequest(`contract_services:${contractId}`, () =>
    withRetry(() =>
      pb.collection('contract_services').getFullList<ContractServiceItem>({
        filter: `contract_id = "${contractId}"`,
        sort: 'created',
        expand: 'service_id',
      }),
    ),
  )

export const createContractService = (data: ContractServiceFormData) =>
  pb.collection('contract_services').create<ContractServiceItem>(data, {
    expand: 'service_id',
  })

export const updateContractService = (id: string, data: Partial<ContractServiceFormData>) =>
  pb.collection('contract_services').update<ContractServiceItem>(id, data, {
    expand: 'service_id',
  })

export const deleteContractService = (id: string) => pb.collection('contract_services').delete(id)
