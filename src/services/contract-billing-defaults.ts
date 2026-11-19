/**
 * Faturamento herda do contrato (Pilar 1 do plano escritorio-3x-v2).
 *
 * Fontes de verdade no contrato (decisão do usuário, migration 0106):
 * - valor: getContractFinalValue (value > 0, senão monthly_fee)
 * - vencimento: contracts.due_day (1-28), fallback dia 10
 * - multa: contracts.late_fee_percent
 *
 * Fuso: a competência é YYYY-MM; o vencimento usa o ÚLTIMO dia válido do
 * mês de referência via lastDayOfMonth (ex.: due_day 31 em fev. -> 28/29),
 * imune a fuso (cálculo civil, ver src/lib/timezone.ts).
 */
import type { Contract } from '@/services/contracts'
import { getContractFinalValue } from '@/lib/contract-value'
import { lastDayOfMonth, todayInOfficeTZ } from '@/lib/timezone'

export const DEFAULT_DUE_DAY = 10

export interface ContractBillingDefaults {
  amount: number
  /** YYYY-MM-DD dentro da competência (competência atual se nenhuma informada). */
  dueDate: string
  dueDay: number
  lateFeePercent: number
  /** Contrato ativo foi encontrado e usado para preencher os campos. */
  hasContract: boolean
}

/**
 * Encontra o contrato ATIVO do cliente a partir da lista de contratos
 * carregada (mais recente primeiro — getContracts já ordena por -created).
 */
export function findActiveContract(contracts: Contract[], clientId: string): Contract | null {
  const forClient = contracts.filter((c) => c.client_id === clientId)
  return (
    forClient.find((c) => c.status === 'ativo') ??
    forClient.find((c) => c.status === 'rascunho') ??
    null
  )
}

/** Dia de vencimento herdado do contrato (1-28), com fallback dia 10. */
export function getContractDueDay(contract: Contract | null | undefined): number {
  const d = Math.floor(Number(contract?.due_day))
  if (!isNaN(d) && d >= 1 && d <= 28) return d
  return DEFAULT_DUE_DAY
}

/** Percentual de multa do contrato (>= 0); 0 quando ausente/inválido. */
export function getContractLateFeePercent(contract: Contract | null | undefined): number {
  const p = Number(contract?.late_fee_percent)
  if (isNaN(p) || p < 0) return 0
  return p
}

/**
 * Monta os defaults de fatura a partir do contrato ativo.
 * Vencimento: dia due_day da COMPETÊNCIA informada (YYYY-MM); se o mês não
 * tem o dia (ex.: 31 em fevereiro), cai para o último dia do mês.
 * Competência futura: nunca devolve vencimento no passado — se a data cair
 * antes de hoje (fuso do escritório), usa a competência atual.
 */
export function buildInvoiceDefaultsFromContract(
  contract: Contract | null | undefined,
  competency?: string | null, // "YYYY-MM"
): ContractBillingDefaults {
  const amount = getContractFinalValue(contract)
  const dueDay = getContractDueDay(contract)
  const lateFeePercent = getContractLateFeePercent(contract)
  const hasContract = Boolean(contract?.id)

  const ym =
    competency && /^\d{4}-\d{2}$/.test(competency) ? competency : todayInOfficeTZ().slice(0, 7)

  const lastDay = lastDayOfMonth(ym)
  const day = Math.min(dueDay, Number(lastDay.slice(8, 10)) || dueDay)
  let dueDate = `${ym}-${String(day).padStart(2, '0')}`

  // Nunca devolve vencimento no passado (fuso do escritório).
  if (dueDate < todayInOfficeTZ()) {
    const curYm = todayInOfficeTZ().slice(0, 7)
    const curLast = lastDayOfMonth(curYm)
    const curDay = Math.min(dueDay, Number(curLast.slice(8, 10)) || dueDay)
    dueDate = `${curYm}-${String(curDay).padStart(2, '0')}`
  }

  return { amount, dueDate, dueDay, lateFeePercent, hasContract }
}
