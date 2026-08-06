import pb from '@/lib/pocketbase/client'
import { generateSourceHash } from '@/lib/source-hash'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'

export type CategoryGroup = 'banking' | 'fixed_expense' | 'contract_revenue'
export type AccountType = 'pessoal' | 'pj'
export type Frequency = 'mensal' | 'trimestral' | 'semestral' | 'anual'

export interface Transaction {
  id: string
  description: string
  amount: number
  type: 'entrada' | 'saida'
  date: string
  category: string
  category_group?: string
  account_type?: string
  frequency?: string
  source_hash?: string
  created_by: string
  created: string
  updated: string
  expand?: { created_by?: { id: string; name: string; email: string } }
}

export interface TransactionFormData {
  description: string
  amount: number
  type: 'entrada' | 'saida'
  date: string
  category?: string
  category_group?: string
  account_type?: string
  frequency?: string
  source_hash?: string
  created_by?: string
}

export const getTransactions = () =>
  dedupeRequest('transactions:fullList', () =>
    withRetry(() =>
      pb.collection('transactions').getFullList<Transaction>({
        sort: '-date',
        expand: 'created_by',
      }),
    ),
  )

export const createTransaction = (data: TransactionFormData) =>
  pb.collection('transactions').create<Transaction>(data)

export const updateTransaction = (id: string, data: Partial<TransactionFormData>) =>
  pb.collection('transactions').update<Transaction>(id, data)

export const deleteTransaction = (id: string) => pb.collection('transactions').delete(id)

export async function bulkDeleteTransactions(ids: string[]): Promise<void> {
  await Promise.all(ids.map((id) => pb.collection('transactions').delete(id)))
}

export async function upsertTransaction(data: TransactionFormData): Promise<Transaction> {
  const hash = generateSourceHash(data.date, data.amount, data.description)
  const payload = { ...data, source_hash: hash }
  try {
    const existing = await pb
      .collection('transactions')
      .getFirstListItem<Transaction>(`source_hash = "${hash}"`)
    return await pb.collection('transactions').update<Transaction>(existing.id, payload)
  } catch {
    return await pb.collection('transactions').create<Transaction>(payload)
  }
}
