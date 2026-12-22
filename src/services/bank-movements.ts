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

/** Resolve o escritório: primeiro o vinculado ao usuário (auth.escritorio_id —
 * mesma fonte das regras create), depois o cadastro ativo. Sem fallback fixo:
 * um id errado aqui derruba TODA a importação com 400 (bug de 22/12). */
async function resolveEscritorioId(): Promise<string> {
  const authModel = pb.authStore.model as { escritorio_id?: string; id?: string } | null
  if (authModel?.escritorio_id) return authModel.escritorio_id
  const esc = await getMeuEscritorio()
  if (esc?.id) return esc.id
  throw new Error(
    'Escritório não vinculado ao seu usuário. Abra Dados do Escritório e salve o cadastro antes de importar o extrato.',
  )
}

/** Extrai erros de validação campo a campo da resposta 400 do PocketBase. */
function describeCreateError(err: unknown): string {
  const resp = (
    err as { response?: { message?: string; data?: Record<string, { message?: string }> } }
  )?.response
  const fieldErrors = Object.entries(resp?.data || {})
    .map(([field, v]) => `${field}: ${v?.message || 'inválido'}`)
    .join('; ')
  return (
    resp?.message ||
    fieldErrors ||
    String((err as { message?: string })?.message || 'erro desconhecido')
  )
}

/** Idempotente: tenta criar; rejeição pelo índice UNIQUE de source_hash é contada
 * como duplicata; qualquer outro 400 é lançado com o motivo (não disfarçar). */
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
          movement_date: `${mv.date} 00:00:00.000Z`,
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
      // UNIQUE de source_hash (escritorio_id + hash) = movimentação já importada — idempotente.
      if (/unique/i.test(msg) || /UNIQUE constraint failed/i.test(describeCreateError(err))) {
        duplicates++
        continue
      }
      // 400 por validação/regra (o bug de 22/12) NÃO é duplicata: lança com o motivo.
      if (status === 400) {
        throw new Error(
          `Falha ao gravar movimentação "${mv.description}": ${describeCreateError(err)}`,
        )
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
