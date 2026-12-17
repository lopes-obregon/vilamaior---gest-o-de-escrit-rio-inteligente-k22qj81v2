/**
 * FASE 2 — Extrato bancário real. Coleção bank_movements (migration 0132).
 * Importação dedupe por source_hash (UNIQUE escritorio_id + source_hash):
 * reimportar o mesmo OFX não cria duplicatas.
 * Conciliação: movement.status 'pendente' -> 'conciliada' com transaction_id.
 */
import pb from '@/lib/pocketbase/client'
import { getMeuEscritorio } from '@/services/escritorios'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'
import type { ParsedBankMovement } from '@/lib/ofx-parser'

export type BankMovementStatus = 'pendente' | 'conciliada' | 'descartada'

export interface BankMovement {
  id: string
  movement_date: string
  description: string
  amount: number
  direction: 'entrada' | 'saida' | string
  status: BankMovementStatus | string
  source_hash: string
  transaction_id?: string
  bank_name?: string
  file_name?: string
  imported_by?: string
  created: string
  expand?: {
    transaction_id?: {
      id: string
      description: string
      amount: number
      type: string
      date: string
    }
  }
}

export interface ImportSummary {
  imported: number
  duplicates: number
  total: number
}

const ESCRITORIO_FALLBACK = '9vhts9eic1xrjjv'

async function resolveEscritorioId(): Promise<string> {
  const esc = await getMeuEscritorio()
  return esc?.id || ESCRITORIO_FALLBACK
}

/** Idempotente: tenta criar; 400 por hash duplicado é contado, não lançado. */
export async function importBankMovements(
  movements: ParsedBankMovement[],
  opts: { bankName?: string; fileName?: string; userId?: string } = {},
): Promise<ImportSummary> {
  const escritorioId = await resolveEscritorioId()
  let imported = 0
  let duplicates = 0

  for (const mv of movements) {
    try {
      await withRetry(() =>
        pb.collection('bank_movements').create({
          escritorio_id: escritorioId,
          movement_date: `${mv.date} 00:00:00`,
          description: mv.description,
          amount: mv.amount,
          direction: mv.direction,
          status: 'pendente',
          source_hash: mv.sourceHash,
          bank_name: opts.bankName || '',
          file_name: opts.fileName || '',
          imported_by: opts.userId || undefined,
        }),
      )
      imported++
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status
      const msg = String((err as { message?: string })?.message || '')
      // 400 = violação do índice UNIQUE (já importada) — idempotente.
      if (status === 400 || /unique/i.test(msg)) {
        duplicates++
        continue
      }
      throw err
    }
  }

  return { imported, duplicates, total: movements.length }
}

export async function getBankMovements(status?: BankMovementStatus): Promise<BankMovement[]> {
  const escritorioId = await resolveEscritorioId()
  const filter = [`escritorio_id = '${escritorioId}'`]
  if (status) filter.push(`status = '${status}'`)
  return dedupeRequest(`bank_movements:${escritorioId}:${status || 'all'}`, () =>
    withRetry(async () => {
      const res = await pb.collection('bank_movements').getList<BankMovement>(1, 500, {
        filter: filter.join(' && '),
        sort: '-movement_date',
        expand: 'transaction_id',
        requestKey: null,
      })
      return res.items
    }),
  )
}

/** Concilia uma movimentação com uma transação existente (entrada/saída). */
export async function reconcileBankMovement(
  movementId: string,
  transactionId: string,
): Promise<void> {
  await withRetry(() =>
    pb.collection('bank_movements').update(movementId, {
      status: 'conciliada',
      transaction_id: transactionId,
    }),
  )
}

export async function discardBankMovement(movementId: string): Promise<void> {
  await withRetry(() =>
    pb.collection('bank_movements').update(movementId, {
      status: 'descartada',
      transaction_id: '',
    }),
  )
}

export async function reopenBankMovement(movementId: string): Promise<void> {
  await withRetry(() =>
    pb.collection('bank_movements').update(movementId, {
      status: 'pendente',
      transaction_id: '',
    }),
  )
}

/** Candidatas à conciliação: mesma direção, valor dentro de 1 centavo, data ±7 dias. */
export async function findTransactionCandidates(
  mv: BankMovement,
): Promise<Array<{ id: string; description: string; amount: number; type: string; date: string }>> {
  const res = await pb.collection('transactions').getList(1, 200, {
    filter: `type = '${mv.direction}'`,
    sort: '-date',
    requestKey: null,
  })
  const toISO = (d: string) => d.slice(0, 10)
  const mvDay = new Date(toISO(mv.movement_date)).getTime()
  const DAY = 86_400_000
  return res.items
    .filter((t) => {
      const diff = Math.abs(Number(t.amount) - mv.amount)
      if (diff > 0.01) return false
      const dayDiff = Math.abs(new Date(toISO(t.date)).getTime() - mvDay) / DAY
      return dayDiff <= 7
    })
    .map((t) => ({
      id: t.id,
      description: t.description,
      amount: Number(t.amount),
      type: t.type,
      date: toISO(t.date),
    }))
}
