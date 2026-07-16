import pb from '@/lib/pocketbase/client'

export interface Transaction {
  id: string
  description: string
  amount: number
  type: 'entrada' | 'saida'
  date: string
  category: string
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
  category: string
  created_by?: string
}

export const getTransactions = () =>
  pb.collection('transactions').getFullList<Transaction>({
    sort: '-date',
    expand: 'created_by',
  })

export const createTransaction = (data: TransactionFormData) =>
  pb.collection('transactions').create<Transaction>(data)

export const updateTransaction = (id: string, data: Partial<TransactionFormData>) =>
  pb.collection('transactions').update<Transaction>(id, data)

export const deleteTransaction = (id: string) => pb.collection('transactions').delete(id)
