import pb from '@/lib/pocketbase/client'
import { withRetry } from '@/lib/pocketbase/retry'
import { auditService } from '@/services/audit'
import type { Transaction } from '@/services/transactions'

export type DuplicateAccountLabel = 'PJ' | 'Pessoal' | 'Misto' | 'Sem classificação'

export interface DuplicateGroup {
  key: string
  description: string
  amount: number
  type: 'entrada' | 'saida'
  /** Competência (mês de referência, YYYY-MM) — o grupo NUNCA mistura meses. */
  competency: string
  accountLabel: DuplicateAccountLabel
  records: Transaction[]
  totalAmount: number
  /** Registro mais antigo ATIVO (fallback: mais antigo geral) — sugerido para manter. */
  keepId: string
  /** Demais cópias — sugeridas como candidatas a descarte. */
  suggestedDiscardIds: string[]
}

/**
 * Competência (mês de referência) da transação: prefixo YYYY-MM do campo date
 * (vencimento). Registros sem data viram 'sem-competencia' e nunca se misturam
 * aos datados.
 */
export function getTransactionCompetency(t: Pick<Transaction, 'date'>): string {
  const raw = (t.date || '').trim()
  return raw.length >= 7 ? raw.slice(0, 7) : 'sem-competencia'
}

/** '2026-03' -> '03/2026'; 'sem-competencia' -> 'Sem competência'. */
export function formatCompetencyLabel(competency: string): string {
  if (competency === 'sem-competencia') return 'Sem competência'
  const [y, m] = competency.split('-')
  const mi = Number(m)
  if (!y || !Number.isFinite(mi) || mi < 1 || mi > 12) return competency
  return `${String(mi).padStart(2, '0')}/${y}`
}

/**
 * Normaliza a descrição para detecção de duplicatas:
 * trim, espaços colapsados, minúsculas e sem acentos.
 */
export function normalizeDuplicateDescription(description: string): string {
  return (description || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/**
 * Busca TODAS as transações pendentes (paid_date vazio), ativas e desativadas,
 * e agrupa as repetidas por conta + competência (mês de referência) +
 * descrição normalizada + valor + tipo. Assim, parcelas legítimas de meses
 * diferentes (ex.: "Aluguel" de jan/2026 x fev/2026) NUNCA caem no mesmo grupo.
 * Grupos só entram quando há mais de uma cópia.
 */
export async function getPendingDuplicateGroups(): Promise<DuplicateGroup[]> {
  const pending = await withRetry(() =>
    pb.collection('transactions').getFullList<Transaction>({
      filter: "paid_date = ''",
      sort: '-created',
      expand: 'created_by',
    }),
  )

  const map = new Map<string, Transaction[]>()
  for (const t of pending) {
    if (!t || typeof t !== 'object') continue
    const normDesc = normalizeDuplicateDescription(t.description)
    if (!normDesc) continue
    const amount = Math.abs(Number(t.amount) || 0).toFixed(2)
    const type = t.type || ''
    const account = t.account_type ? String(t.account_type) : ''
    const competency = getTransactionCompetency(t)
    const key = `${account}|${competency}|${normDesc}|${amount}|${type}`
    const list = map.get(key)
    if (list) {
      list.push(t)
    } else {
      map.set(key, [t])
    }
  }

  const groups: DuplicateGroup[] = []
  for (const [key, records] of map) {
    if (records.length < 2) continue

    // Mais antigo primeiro (created é o momento de criação do registro)
    const sorted = [...records].sort((a, b) => {
      const ca = a.created || ''
      const cb = b.created || ''
      if (ca === cb) return 0
      return ca < cb ? -1 : 1
    })

    const active = sorted.filter((r) => r.is_active !== false)
    const keep = active.length > 0 ? active[0] : sorted[0]

    const accountTypes = new Set(sorted.map((r) => (r.account_type ? String(r.account_type) : '')))
    let accountLabel: DuplicateAccountLabel = 'Sem classificação'
    if (accountTypes.size > 1) {
      accountLabel = 'Misto'
    } else {
      const only = Array.from(accountTypes)[0] || ''
      accountLabel = only === 'pj' ? 'PJ' : only === 'pessoal' ? 'Pessoal' : 'Sem classificação'
    }

    const first = sorted[0]
    groups.push({
      key,
      description: first.description,
      amount: Math.abs(Number(first.amount) || 0),
      type: first.type === 'entrada' ? 'entrada' : 'saida',
      competency: getTransactionCompetency(first),
      accountLabel,
      records: sorted,
      totalAmount: sorted.reduce((acc, r) => acc + (Math.abs(Number(r.amount)) || 0), 0),
      keepId: keep.id,
      suggestedDiscardIds: sorted.filter((r) => r.id !== keep.id).map((r) => r.id),
    })
  }

  // Maiores somas primeiro (impacto no quadro de pendências)
  groups.sort((a, b) => b.totalAmount - a.totalAmount)
  return groups
}

/**
 * Descarte seguro: NUNCA exclui o registro. Marca como inativo
 * (is_active = false) — o mesmo mecanismo que o Financeiro usa para
 * transação removida vinculada a fatura — e grava na trilha de auditoria
 * com o autor real (usuário autenticado no authStore).
 */
export async function discardDuplicateTransactions(
  ids: string[],
  reason: string,
): Promise<{ discarded: number; errors: Array<{ id: string; error: string }> }> {
  const errors: Array<{ id: string; error: string }> = []
  let discarded = 0

  for (const id of ids) {
    try {
      await pb.collection('transactions').update(id, { is_active: false })
      discarded++
    } catch (err) {
      errors.push({ id, error: String(err) })
    }
  }

  if (discarded > 0) {
    await auditService.logCustomAudit({
      collectionName: 'transactions',
      recordId: ids[0] || 'batch',
      action: 'update',
      origin: 'web',
      changes: {
        descartadas: ids,
        mecanismo: 'is_active=false (sem exclusão física)',
        motivo: reason,
      },
      details:
        `Descarte de transações pendentes duplicadas: ${discarded} registro(s) marcado(s) como inativo(s) ` +
        `(backup CSV baixado previamente). Motivo: ${reason}`,
    })
  }

  return { discarded, errors }
}
