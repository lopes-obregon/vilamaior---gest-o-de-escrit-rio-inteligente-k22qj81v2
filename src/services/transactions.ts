import pb from '@/lib/pocketbase/client'
import { generateSourceHash } from '@/lib/source-hash'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'
import { getErrorMessage } from '@/lib/pocketbase/errors'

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
    withRetry(async () => {
      // A coleção de transações é grande (milhares de lançamentos) e o join
      // expand=created_by estourava o timeout de 30s do backend (HTTP 400),
      // o que deixava Fluxo de Caixa e Resumo zerados: a busca falhava e a
      // tela engolia o erro silenciosamente. Busca sem expand resolve.
      try {
        return await pb.collection('transactions').getFullList<Transaction>({
          sort: '-date',
          filter: 'is_active = true || is_active = null',
        })
      } catch (err) {
        // Fallback: janela relevante (120 dias para trás + futuros) para que o
        // Fluxo de Caixa (90 dias) e a previsão de 7 dias sigam funcionando
        // mesmo quando a lista completa não couber no timeout.
        const start = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
        return await pb.collection('transactions').getFullList<Transaction>({
          sort: '-date',
          filter: `(is_active = true || is_active = null) && date >= '${start}'`,
        })
      }
    }),
  )

export const createTransaction = async (data: TransactionFormData): Promise<Transaction> => {
  try {
    return await pb.collection('transactions').create<Transaction>({
      ...data,
      is_active: data.is_active ?? true,
    })
  } catch (err) {
    // P10.2: mensagem real do servidor na tela, nunca "Failed to create record"
    throw new Error(getErrorMessage(err))
  }
}

export const updateTransaction = async (
  id: string,
  data: Partial<TransactionFormData>,
): Promise<Transaction> => {
  try {
    return await pb.collection('transactions').update<Transaction>(id, data)
  } catch (err) {
    throw new Error(getErrorMessage(err))
  }
}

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
