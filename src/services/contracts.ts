import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'

export type ContractStatus = 'ativo' | 'inativo' | 'suspenso' | 'rascunho' | 'encerrado'
export type BillingPeriod = 'mensal' | 'trimestral' | 'anual'
export type ContractorType = 'office' | 'user' | 'custom'

export interface Contract {
  id: string
  client_id: string
  group_id?: string
  title?: string
  monthly_fee?: number
  billing_period?: BillingPeriod
  clauses?: string
  start_date?: string
  end_date?: string
  value?: number
  is_global?: boolean
  status: ContractStatus
  parent_contract_id?: string
  contractor_type?: ContractorType
  contractor_name?: string
  contractor_doc_type?: 'CNPJ' | 'CPF'
  contractor_tax_id?: string
  late_fee_percent?: number
  /** Dia de vencimento herdado pelas faturas (1-28) — Pilar 1, migration 0106 */
  due_day?: number
  created: string
  updated: string
  expand?: {
    client_id?: {
      id: string
      name: string
      tax_id?: string
      email?: string
      billing_period?: BillingPeriod
    }
    group_id?: { id: string; name: string }
  }
}

export interface ContractFormData {
  client_id: string
  group_id?: string
  title?: string
  monthly_fee?: number
  billing_period?: BillingPeriod
  clauses?: string
  start_date?: string
  end_date?: string
  value?: number
  is_global?: boolean
  status: ContractStatus
  contractor_type?: ContractorType
  contractor_name?: string
  contractor_doc_type?: 'CNPJ' | 'CPF'
  contractor_tax_id?: string
  late_fee_percent?: number
  due_day?: number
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

export const getContractById = (id: string) =>
  dedupeRequest(`contracts:${id}`, () =>
    withRetry(() =>
      pb.collection('contracts').getOne<Contract>(id, {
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

export const createContract = (data: Partial<ContractFormData>) =>
  pb.collection('contracts').create<Contract>(data)

export const updateContract = (id: string, data: Partial<ContractFormData>) =>
  pb.collection('contracts').update<Contract>(id, data)

export const deleteContract = (id: string) => pb.collection('contracts').delete(id)
