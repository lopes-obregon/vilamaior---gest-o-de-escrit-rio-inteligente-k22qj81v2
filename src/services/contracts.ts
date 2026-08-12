import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'

export interface Contract {
  id: string
  client_id: string
  group_id: string
  start_date: string
  end_date: string
  value: number
  is_global: boolean
  status: 'ativo' | 'inativo' | 'suspenso'
  parent_contract_id?: string
  created: string
  updated: string
  expand?: {
    client_id?: { id: string; name: string }
    group_id?: { id: string; name: string }
  }
}

export interface ContractFormData {
  client_id?: string
  group_id?: string
  start_date: string
  end_date: string
  value: number
  is_global: boolean
  status: 'ativo' | 'inativo' | 'suspenso'
}

export const getContracts = () =>
  dedupeRequest('contracts:fullList', () =>
    withRetry(() =>
      pb.collection('contracts').getFullList<Contract>({
        sort: '-created',
        expand: 'client_id,group_id',
      }),
    ),
  )

export const getContractByClient = (clientId: string) =>
  pb.collection('contracts').getFullList<Contract>({
    filter: `client_id = "${clientId}"`,
    expand: 'client_id,group_id',
    sort: '-created',
  })

export const createContract = (data: ContractFormData) =>
  pb.collection('contracts').create<Contract>(data)

export const updateContract = (id: string, data: Partial<ContractFormData>) =>
  pb.collection('contracts').update<Contract>(id, data)

export const deleteContract = (id: string) => pb.collection('contracts').delete(id)
