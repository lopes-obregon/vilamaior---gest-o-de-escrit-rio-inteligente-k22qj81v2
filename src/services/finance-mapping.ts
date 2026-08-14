import { type Transaction, markTransactionAsPaid } from '@/services/transactions'
import { toISODate, toYearMonth } from '@/lib/date-utils'

export interface MappedDescriptionResult {
  description: string
  category?: string
}

/**
 * Smart mapping rules for transaction descriptions:
 * - SANESUL -> "Água"
 * - ENERGISA -> "Energia"
 * - VERI SOLUCOES / VERI SOLUCOES TECNOLOGICA -> "Veri - sistema"
 */
export function getMappedDescription(rawDescription: string): MappedDescriptionResult | null {
  if (!rawDescription) return null
  const upper = rawDescription.toUpperCase()

  if (upper.includes('SANESUL')) {
    return { description: 'Água', category: 'Custo' }
  }
  if (upper.includes('ENERGISA')) {
    return { description: 'Energia', category: 'Custo' }
  }
  if (
    upper.includes('VERI SOLUCOES') ||
    upper.includes('VERI SOLUÇÕES') ||
    upper.includes('VERI SOLUCOES TECNOLOGICA') ||
    upper.includes('VERI SOLUÇÕES TECNOLÓGICA') ||
    upper.includes('VERI SOLUCOES TECNOLOGICAS') ||
    upper.includes('VERI SOLUÇÕES TECNOLÓGICAS')
  ) {
    return { description: 'Veri - sistema', category: 'Custo' }
  }
  return null
}

/**
 * Applies smart mapping retroactively to a list of transactions in memory.
 */
export function applySmartMappingToTransactions(transactions: Transaction[]): Transaction[] {
  return transactions.map((t) => {
    const mapped = getMappedDescription(t.description)
    if (mapped) {
      return {
        ...t,
        description: mapped.description,
        category: !t.category || t.category === '-' ? mapped.category || 'Custo' : t.category,
      }
    }
    return t
  })
}

/**
 * Deduplicates transactions based on:
 * - Same Date (YYYY-MM-DD)
 * - Same Description (case/space-normalized)
 * - Same Amount (Math.abs(amount) to 2 decimals)
 * - Same Type (entrada / saida, if present)
 *
 * If the amount is different, both are kept.
 */
export function deduplicateTransactions<
  T extends { date: string; description: string; amount: number; type?: string },
>(items: T[]): T[] {
  if (!items || items.length === 0) return []
  const seen = new Set<string>()

  return items.filter((item) => {
    const isoDate = toISODate(item.date)
    const normDesc = (item.description || '').trim().replace(/\s+/g, ' ').toLowerCase()
    const normAmount = Math.abs(item.amount || 0).toFixed(2)
    const normType = item.type || ''

    const key = `${isoDate}|${normDesc}|${normAmount}|${normType}`
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
}

/**
 * Rule key generator for matching mapped banking movements to fixed expenses.
 */
function getRuleKey(description: string): 'agua' | 'energia' | 'veri' | null {
  if (!description) return null
  const upper = description.toUpperCase()
  if (upper.includes('SANESUL') || upper.includes('ÁGUA') || upper.includes('AGUA')) {
    return 'agua'
  }
  if (upper.includes('ENERGISA') || upper.includes('ENERGIA')) {
    return 'energia'
  }
  if (
    upper.includes('VERI') ||
    upper.includes('VERI SOLUCOES') ||
    upper.includes('VERI SOLUÇÕES')
  ) {
    return 'veri'
  }
  return null
}

/**
 * Runs automatic liquidation for mapped PJ banking movements matching pending PJ fixed expenses.
 * Updates both PocketBase database records and returns the updated in-memory transaction list.
 */
export async function autoLiquidateMatchingExpenses(
  transactions: Transaction[],
): Promise<{ transactions: Transaction[]; liquidatedCount: number }> {
  if (!transactions || transactions.length === 0) {
    return { transactions: [], liquidatedCount: 0 }
  }

  // 1. Identify all mapped PJ banking movements
  const pjBankingMovements = transactions.filter(
    (t) =>
      t.is_active !== false &&
      t.category_group === 'banking' &&
      (t.account_type === 'pj' || !t.account_type) &&
      t.type === 'saida',
  )

  // 2. Identify all pending fixed expenses in PJ
  const pendingFixedExpenses = transactions.filter(
    (t) =>
      t.is_active !== false &&
      t.category_group === 'fixed_expense' &&
      (t.account_type === 'pj' || !t.account_type) &&
      !t.paid_date,
  )

  if (pjBankingMovements.length === 0 || pendingFixedExpenses.length === 0) {
    return { transactions, liquidatedCount: 0 }
  }

  let liquidatedCount = 0
  const updatedFixedMap = new Map<string, string>() // fixedExpenseId -> paidDate

  for (const bTx of pjBankingMovements) {
    const ruleKey = getRuleKey(bTx.description)
    if (!ruleKey) continue

    const bYearMonth = toYearMonth(bTx.date)
    const bDate = toISODate(bTx.date)

    // Find matching pending fixed expense for the same month
    const matchingFixed = pendingFixedExpenses.find((fTx) => {
      if (updatedFixedMap.has(fTx.id)) return false // already liquidated in this run
      const fYearMonth = toYearMonth(fTx.date)
      if (fYearMonth !== bYearMonth) return false

      const fRuleKey = getRuleKey(fTx.description)
      return fRuleKey === ruleKey
    })

    if (matchingFixed) {
      updatedFixedMap.set(matchingFixed.id, bDate)
      liquidatedCount++

      // Update PocketBase DB
      try {
        await markTransactionAsPaid(matchingFixed.id, bDate)
      } catch (err) {
        console.error(`Failed to auto-liquidate fixed expense ${matchingFixed.id}:`, err)
      }
    }
  }

  if (liquidatedCount === 0) {
    return { transactions, liquidatedCount: 0 }
  }

  // Return transactions with updated paid_date in memory
  const updatedTransactions = transactions.map((t) => {
    if (updatedFixedMap.has(t.id)) {
      return {
        ...t,
        paid_date: updatedFixedMap.get(t.id),
      }
    }
    return t
  })

  return { transactions: updatedTransactions, liquidatedCount }
}
