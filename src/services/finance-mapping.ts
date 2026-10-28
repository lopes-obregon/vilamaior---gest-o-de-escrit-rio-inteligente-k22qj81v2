import { type Transaction, markTransactionAsPaid, updateTransaction } from '@/services/transactions'
import { toISODate, toYearMonth } from '@/lib/date-utils'
import { auditService } from '@/services/audit'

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
    if (!item || typeof item !== 'object') return false
    const isoDate = toISODate(item.date) || ''
    const normDesc = (item.description || '').trim().replace(/\s+/g, ' ').toLowerCase()
    const normAmount = Math.abs(Number(item.amount) || 0).toFixed(2)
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
 * Minimum similarity score (0..1) required to accept a fuzzy match between a
 * banking movement description and a fixed-expense description. Below this
 * threshold the movement is left untouched (better no match than a wrong one).
 */
export const FUZZY_MATCH_THRESHOLD = 0.6

export interface ProposedLiquidationMatch {
  fixedExpense: Transaction
  bankingMovement: Transaction
  matchedByFuzzy: boolean
  ruleKey: string | null
  suggestedPaidDate: string
}

/**
 * Mapeia e identifica todos os pares de conciliação entre movimentações bancárias e
 * despesas fixas pendentes SEM gravar nada no banco. Permite inspeção humana antes da baixa.
 */
export function previewLiquidationMatches(transactions: Transaction[]): ProposedLiquidationMatch[] {
  if (!transactions || transactions.length === 0) return []

  const pjBankingMovements = transactions.filter(
    (t) =>
      t.is_active !== false &&
      t.category_group === 'banking' &&
      (t.account_type === 'pj' || !t.account_type) &&
      t.type === 'saida',
  )

  const pendingFixedExpenses = transactions.filter(
    (t) =>
      t.is_active !== false &&
      t.category_group === 'fixed_expense' &&
      (t.account_type === 'pj' || !t.account_type) &&
      !t.paid_date,
  )

  if (pjBankingMovements.length === 0 || pendingFixedExpenses.length === 0) {
    return []
  }

  const matches: ProposedLiquidationMatch[] = []
  const usedFixedIds = new Set<string>()

  for (const bTx of pjBankingMovements) {
    const bYearMonth = toYearMonth(bTx.date)
    const bDate = toISODate(bTx.date) || bTx.date

    const ruleKey = getRuleKey(bTx.description)
    let matchingFixed: Transaction | undefined
    let matchedByFuzzy = false

    if (ruleKey) {
      matchingFixed = pendingFixedExpenses.find((fTx) => {
        if (usedFixedIds.has(fTx.id)) return false
        const fYearMonth = toYearMonth(fTx.date)
        if (fYearMonth !== bYearMonth) return false
        return getRuleKey(fTx.description) === ruleKey
      })
    }

    if (!matchingFixed) {
      const rawBankDesc = bTx.description
      if (rawBankDesc && rawBankDesc.trim().length >= 3) {
        let bestScore = 0
        let bestFixed: Transaction | undefined

        for (const fTx of pendingFixedExpenses) {
          if (usedFixedIds.has(fTx.id)) continue
          if (toYearMonth(fTx.date) !== bYearMonth) continue
          if (isCoveredByFixedRule(fTx.description)) continue

          const score = fuzzySimilarity(rawBankDesc, fTx.description)
          if (score > bestScore) {
            bestScore = score
            bestFixed = fTx
          }
        }

        if (bestFixed && bestScore >= FUZZY_MATCH_THRESHOLD) {
          matchingFixed = bestFixed
          matchedByFuzzy = true
        }
      }
    }

    if (matchingFixed) {
      usedFixedIds.add(matchingFixed.id)
      matches.push({
        fixedExpense: matchingFixed,
        bankingMovement: bTx,
        matchedByFuzzy,
        ruleKey,
        suggestedPaidDate: bDate,
      })
    }
  }

  return matches
}

/**
 * Normalizes a description for fuzzy comparison:
 *  - uppercases, removes diacritics
 *  - strips punctuation and non-alphanumerics
 *  - collapses whitespace
 *  - keeps tokens separated by single spaces
 */
function normalizeForFuzzy(text: string): string {
  if (!text) return ''
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip accents
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ') // punctuation -> spaces
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Tokenizes a normalized string into an ordered list of word tokens.
 */
function tokenize(text: string): string[] {
  return normalizeForFuzzy(text)
    .split(' ')
    .filter((t) => t.length > 0)
}

/**
 * Jaro similarity (0..1) between two strings.
 */
function jaroSimilarity(s1: string, s2: string): number {
  if (s1 === s2) return 1
  if (!s1.length || !s2.length) return 0

  const matchDistance = Math.max(0, Math.floor(Math.max(s1.length, s2.length) / 2) - 1)
  const s1Matches = new Array<boolean>(s1.length).fill(false)
  const s2Matches = new Array<boolean>(s2.length).fill(false)
  let matches = 0

  for (let i = 0; i < s1.length; i++) {
    const start = Math.max(0, i - matchDistance)
    const end = Math.min(i + matchDistance + 1, s2.length)
    for (let j = start; j < end; j++) {
      if (s2Matches[j]) continue
      if (s1[i] !== s2[j]) continue
      s1Matches[i] = true
      s2Matches[j] = true
      matches++
      break
    }
  }

  if (matches === 0) return 0

  let transpositions = 0
  let k = 0
  for (let i = 0; i < s1.length; i++) {
    if (!s1Matches[i]) continue
    while (!s2Matches[k]) k++
    if (s1[i] !== s2[k]) transpositions++
    k++
  }
  transpositions /= 2

  return (matches / s1.length + matches / s2.length + (matches - transpositions) / matches) / 3
}

/**
 * Jaro-Winkler similarity (0..1) — boosts strings that share a common prefix,
 * which is exactly what we want when comparing bank statement descriptions
 * such as "VIVO MS" against a fixed expense "VIVO FIBRA - PJ".
 */
function jaroWinklerSimilarity(s1: string, s2: string): number {
  const jaro = jaroSimilarity(s1, s2)
  const prefixLen = s1.split('').reduce((acc, ch, i) => (i < 4 && ch === s2[i] ? acc + 1 : acc), 0)
  return jaro + prefixLen * 0.1 * (1 - jaro)
}

/**
 * Sørensen-Dice coefficient over token sets (0..1). Captures token overlap
 * even when word order differs — e.g. "BRASIL VIVO" vs "VIVO FIBRA".
 */
function diceCoefficient(tokens1: string[], tokens2: string[]): number {
  if (!tokens1.length && !tokens2.length) return 0
  if (!tokens1.length || !tokens2.length) return 0

  const set1 = new Set(tokens1)
  const set2 = new Set(tokens2)
  let intersection = 0
  set1.forEach((t) => {
    if (set2.has(t)) intersection++
  })
  return (2 * intersection) / (set1.size + set2.size)
}

export interface FuzzyMatchResult {
  score: number
  matched: boolean
}

/**
 * Composite fuzzy similarity between two free-text descriptions.
 *
 * Combines:
 *  - Jaro-Winkler on the normalized full strings (strong on prefix overlap)
 *  - Sørensen-Dice on token sets (strong on shared keywords regardless of order)
 *  - a bonus when every token of the shorter side is present in the longer side
 *    (covers the "VIVO MS" ⊂ "VIVO FIBRA PJ" case where MS is a regional tag)
 *
 * Returns a value in [0, 1].
 */
export function fuzzySimilarity(a: string, b: string): number {
  const na = normalizeForFuzzy(a)
  const nb = normalizeForFuzzy(b)
  if (!na || !nb) return 0
  if (na === nb) return 1

  const jw = jaroWinklerSimilarity(na, nb)
  const dice = diceCoefficient(tokenize(na), tokenize(nb))

  // Containment bonus: do all tokens of the shorter description appear in the
  // longer one? Common for bank movement descriptions that are an abbreviated
  // form of the fixed-expense name (e.g. "VIVO MS" inside "VIVO FIBRA PJ").
  const ta = tokenize(na)
  const tb = tokenize(nb)
  const [shorter, longer] = ta.length <= tb.length ? [ta, tb] : [tb, ta]
  const longerSet = new Set(longer)
  const containedCount = shorter.filter((t) => longerSet.has(t)).length
  const containment = shorter.length ? containedCount / shorter.length : 0

  // Weighted blend. Jaro-Winkler and Dice each carry the bulk of the signal;
  // containment nudges borderline cases over the line when the bank description
  // is a genuine subset of the fixed-expense name.
  return jw * 0.45 + dice * 0.4 + containment * 0.15
}

/**
 * Returns whether a description would be captured by the existing fixed rules
 * (SANESUL/ENERGISA/VERI). Fuzzy matching only runs for movements that do NOT
 * match these, so the fixed rules keep priority.
 */
export function isCoveredByFixedRule(description: string): boolean {
  return getRuleKey(description) !== null
}

/**
 * Runs automatic liquidation for mapped PJ banking movements matching pending PJ fixed expenses.
 * Updates both PocketBase database records and returns the updated in-memory transaction list.
 */
let isAutoLiquidating = false

/**
 * Trava de reentrância para garantir que execuções de conciliação simultâneas
 * não colidam nem disparem loops em cascata.
 */
export function isReconciliationInProgress(): boolean {
  return isAutoLiquidating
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

  if (isAutoLiquidating) {
    console.warn(
      '[autoLiquidateMatchingExpenses] Conciliação já em andamento. Ignorando chamada concorrente.',
    )
    return { transactions, liquidatedCount: 0 }
  }

  isAutoLiquidating = true
  try {
    // 1. Identify all mapped PJ banking movements
    const pjBankingMovements = transactions.filter(
      (t) =>
        t.is_active !== false &&
        t.category_group === 'banking' &&
        (t.account_type === 'pj' || !t.account_type) &&
        t.type === 'saida',
    )

    // 2. Identify all pending fixed expenses in PJ — NUNCA reprocessar quem já tem paid_date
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
    // fixedExpenseId -> { category, description } used to enrich the matched
    // banking movement so the user can audit fuzzy matches in the UI.
    const fuzzyCategoryMap = new Map<string, { category?: string; description: string }>()

    for (const bTx of pjBankingMovements) {
      const bYearMonth = toYearMonth(bTx.date)
      const bDate = toISODate(bTx.date)

      // --- 1. Fixed (priority) rules: SANESUL, ENERGISA, VERI ---
      const ruleKey = getRuleKey(bTx.description)

      let matchingFixed: Transaction | undefined
      let matchedByFuzzy = false

      if (ruleKey) {
        matchingFixed = pendingFixedExpenses.find((fTx) => {
          if (updatedFixedMap.has(fTx.id)) return false // already liquidated in this run
          const fYearMonth = toYearMonth(fTx.date)
          if (fYearMonth !== bYearMonth) return false
          return getRuleKey(fTx.description) === ruleKey
        })
      }

      // --- 2. Fuzzy fallback: only when no fixed rule captured the movement ---
      // (Movements caught by the fixed rules keep priority; the description here
      // is still the original raw bank text because applySmartMappingToTransactions
      // only rewrites SANESUL/ENERGISA/VERI descriptions.)
      if (!matchingFixed) {
        const rawBankDesc = bTx.description
        if (rawBankDesc && rawBankDesc.trim().length >= 3) {
          let bestScore = 0
          let bestFixed: Transaction | undefined

          for (const fTx of pendingFixedExpenses) {
            if (updatedFixedMap.has(fTx.id)) continue
            if (toYearMonth(fTx.date) !== bYearMonth) continue
            // Skip fixed expenses that are themselves covered by a fixed rule —
            // those belong to the priority path and shouldn't be matched fuzzily
            // (otherwise a "SANESUL" movement could match a generic "Água" fixed
            // expense through the fuzzy path and double-count).
            if (isCoveredByFixedRule(fTx.description)) continue

            const score = fuzzySimilarity(rawBankDesc, fTx.description)
            if (score > bestScore) {
              bestScore = score
              bestFixed = fTx
            }
          }

          if (bestFixed && bestScore >= FUZZY_MATCH_THRESHOLD) {
            matchingFixed = bestFixed
            matchedByFuzzy = true
            fuzzyCategoryMap.set(bTx.id, {
              category: bestFixed.category || undefined,
              description: bestFixed.description,
            })
          }
        }
      }

      if (matchingFixed) {
        updatedFixedMap.set(matchingFixed.id, bDate)
        liquidatedCount++

        // Update PocketBase DB
        try {
          await markTransactionAsPaid(matchingFixed.id, bDate)
        } catch (err) {
          console.error(`Failed to auto-liquidate fixed expense ${matchingFixed.id}:`, err)
        }

        // Transparency: when the match was fuzzy, annotate the banking movement
        // with the matched fixed-expense's category so the user can audit it.
        if (matchedByFuzzy && fuzzyCategoryMap.has(bTx.id)) {
          const meta = fuzzyCategoryMap.get(bTx.id)!
          try {
            await updateTransaction(bTx.id, {
              category: meta.category || bTx.category || 'Custo',
            })
          } catch (err) {
            // Non-fatal: the liquidation already succeeded; the category update
            // is only for transparency/auditing in the UI.
            console.error(`Failed to annotate fuzzy-matched movement ${bTx.id}:`, err)
          }
        }
      }
    }

    if (liquidatedCount === 0) {
      return { transactions, liquidatedCount: 0 }
    }

    // Registrar evento consolidado de auditoria para a conciliação em lote
    try {
      const totalAmount = Array.from(updatedFixedMap.keys()).reduce((acc, fId) => {
        const item = transactions.find((t) => t.id === fId)
        return acc + (Number(item?.amount) || 0)
      }, 0)

      await auditService.logCustomAudit({
        collectionName: 'transactions',
        recordId: 'batch_' + Date.now(),
        action: 'liquidate' as any,
        changes: {
          liquidated_count: liquidatedCount,
          total_amount: totalAmount,
          action_identifier: 'auto_liquidate_matching_expenses',
          liquidated_ids: Array.from(updatedFixedMap.keys()),
        },
        details: `Conciliação em lote concluída: ${liquidatedCount} despesa(s) liquidada(s) totalizando R$ ${totalAmount.toFixed(2)} (Ação: auto_liquidate_matching_expenses)`,
      })
    } catch (auditErr) {
      console.warn(
        '[autoLiquidateMatchingExpenses] Erro ao gravar log de auditoria em lote:',
        auditErr,
      )
    }

    // Return transactions with updated paid_date in memory
    const updatedTransactions = transactions.map((t) => {
      if (updatedFixedMap.has(t.id)) {
        return {
          ...t,
          paid_date: updatedFixedMap.get(t.id),
        }
      }
      // Reflect the fuzzy-matched category annotation in memory too, so the UI
      // shows it immediately without waiting for a refetch.
      if (fuzzyCategoryMap.has(t.id)) {
        const meta = fuzzyCategoryMap.get(t.id)!
        return {
          ...t,
          category: meta.category || t.category || 'Custo',
        }
      }
      return t
    })

    return { transactions: updatedTransactions, liquidatedCount }
  } finally {
    isAutoLiquidating = false
  }
}
