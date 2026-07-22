import pb from '@/lib/pocketbase/client'

export async function deleteAllTransactions(): Promise<{ deleted: number }> {
  const records = await pb.collection('transactions').getFullList({ fields: 'id' })
  const results = await Promise.allSettled(
    records.map((r) => pb.collection('transactions').delete(r.id)),
  )
  const deleted = results.filter((r) => r.status === 'fulfilled').length
  return { deleted }
}

export async function deleteAllDocuments(): Promise<{ deleted: number }> {
  const records = await pb.collection('documents').getFullList({ fields: 'id' })
  const results = await Promise.allSettled(
    records.map((r) => pb.collection('documents').delete(r.id)),
  )
  const deleted = results.filter((r) => r.status === 'fulfilled').length
  return { deleted }
}

export async function resetAllFinancialData(): Promise<{
  transactions: number
  documents: number
}> {
  const txResult = await deleteAllTransactions()
  const docResult = await deleteAllDocuments()
  return { transactions: txResult.deleted, documents: docResult.deleted }
}
