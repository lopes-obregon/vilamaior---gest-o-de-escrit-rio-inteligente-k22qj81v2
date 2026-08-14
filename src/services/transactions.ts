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
  is_active?: boolean
  source_hash?: string
  paid_date?: string
  parent_transaction_id?: string
  comprovante?: string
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
  is_active?: boolean
  source_hash?: string
  paid_date?: string
  parent_transaction_id?: string
  created_by?: string
}

export const markTransactionAsPaid = (id: string, paidDate: string) =>
  pb.collection('transactions').update<Transaction>(id, { paid_date: paidDate })

export const getTransactions = () =>
  dedupeRequest('transactions:fullList', () =>
    withRetry(() =>
      pb.collection('transactions').getFullList<Transaction>({
        sort: '-date',
        expand: 'created_by',
        filter: 'is_active = true || is_active = null',
      }),
    ),
  )

export const createTransaction = (data: TransactionFormData) =>
  pb.collection('transactions').create<Transaction>({ ...data, is_active: data.is_active ?? true })

export const updateTransaction = (id: string, data: Partial<TransactionFormData>) =>
  pb.collection('transactions').update<Transaction>(id, data)

export async function deleteTransaction(id: string): Promise<void> {
  let hasInvoiceReference = false
  try {
    const linkedInvoices = await pb.collection('invoices').getFullList({
      filter: `transaction_id = "${id}"`,
    })
    hasInvoiceReference = linkedInvoices.length > 0
  } catch {
    hasInvoiceReference = true
  }

  if (hasInvoiceReference) {
    await pb.collection('transactions').update(id, { is_active: false })
  } else {
    await pb.collection('transactions').delete(id)
  }
}

export async function bulkDeleteTransactions(ids: string[]): Promise<void> {
  await Promise.all(ids.map((id) => deleteTransaction(id)))
}

export async function bulkUpdateAccountType(
  ids: string[],
  accountType: 'pessoal' | 'pj',
): Promise<{ updated: number; errors: Array<{ id: string; error: string }> }> {
  return pb.send('/backend/v1/transactions/bulk-account-type', {
    method: 'POST',
    body: JSON.stringify({ ids, account_type: accountType }),
    headers: { 'Content-Type': 'application/json' },
  })
}

export async function upsertTransaction(data: TransactionFormData): Promise<Transaction> {
  const hash = generateSourceHash(data.date, data.amount, data.description)
  const payload = { ...data, is_active: data.is_active ?? true, source_hash: hash }
  try {
    const existing = await pb
      .collection('transactions')
      .getFirstListItem<Transaction>(`source_hash = "${hash}"`)
    return await pb.collection('transactions').update<Transaction>(existing.id, payload)
  } catch {
    return await pb.collection('transactions').create<Transaction>(payload)
  }
}
