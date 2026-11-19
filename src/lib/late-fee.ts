/**
 * Cálculo de multa/valor total por atraso de fatura — FONTE ÚNICA.
 * Usado pelo frontend (invoices-section, asaas-payment-dialog) e pelo backend (JSVM):
 * no backend, copie a lógica inline (JSVM: funções de nível de topo não são visíveis
 * dentro de callbacks) — mantenha os dois em sincronia.
 *
 * FUSO: "hoje" é o dia no fuso America/Campo_Grande (fuso do escritório), NUNCA
 * new Date().toISOString() (UTC) — uma fatura vencida em 30/11 às 23h só vira
 * "atrasada" quando virar o dia 01/12 no fuso local.
 */
import { todayInOfficeTZ, diffDaysISO } from '@/lib/timezone'

export interface LateFeeCalculationResult {
  isOverdue: boolean
  daysOverdue: number
  percent: number
  feeAmount: number
  originalAmount: number
  totalWithFee: number
}

export interface InvoiceLike {
  amount?: number | null
  due_date?: string | null
  status?: string | null
  contract_id?: string | null
}

export interface ContractLike {
  id?: string | null
  late_fee_percent?: number | null
}

/**
 * Calcula a multa por atraso de uma fatura vinculada a um contrato.
 *
 * Regras:
 * - Vencida: due_date < hoje NO FUSO America/Campo_Grande (YYYY-MM-DD vs YYYY-MM-DD)
 *   e status não é pago/paga/cancelado.
 * - Dias de atraso: diferença em dias inteiros (mínimo 1).
 * - Multa só é calculada se a fatura estiver vencida, tiver contract_id, o contrato existir
 *   e contract.late_fee_percent > 0.
 * - feeAmount = round(amount * percent / 100, 2)
 * - totalWithFee = originalAmount + feeAmount
 *
 * Blindado contra due_date nula/malformada e valores NaN.
 */
export function calculateInvoiceLateFee(
  invoice?: InvoiceLike | null,
  contract?: ContractLike | null,
): LateFeeCalculationResult {
  const originalAmount = Math.max(0, Number(invoice?.amount) || 0)

  const emptyResult: LateFeeCalculationResult = {
    isOverdue: false,
    daysOverdue: 0,
    percent: 0,
    feeAmount: 0,
    originalAmount,
    totalWithFee: originalAmount,
  }

  if (!invoice) return emptyResult

  const status = (invoice.status || '').toLowerCase().trim()
  if (['pago', 'paga', 'cancelado', 'cancelada'].includes(status)) {
    return emptyResult
  }

  const rawDueDate = invoice.due_date ? String(invoice.due_date).slice(0, 10) : ''
  if (!rawDueDate || !/^\d{4}-\d{2}-\d{2}$/.test(rawDueDate)) {
    return emptyResult
  }

  // "Hoje" no fuso do escritório (America/Campo_Grande) — nunca UTC
  const todayStr = todayInOfficeTZ()
  if (rawDueDate >= todayStr) {
    return emptyResult
  }

  // Cálculo de dias de atraso (dias civis, via Date.UTC dos dois lados — sem fuso envolvido)
  const daysOverdue = Math.max(1, diffDaysISO(todayStr, rawDueDate))

  const isOverdue = true

  // Verifica se há contrato e percentual configurado
  const hasContract = Boolean(invoice.contract_id && contract && contract.id)
  const percentNum = Number(contract?.late_fee_percent)
  const percent = hasContract && !isNaN(percentNum) && percentNum > 0 ? percentNum : 0

  if (percent <= 0 || originalAmount <= 0) {
    return {
      isOverdue,
      daysOverdue,
      percent: 0,
      feeAmount: 0,
      originalAmount,
      totalWithFee: originalAmount,
    }
  }

  const rawFee = (originalAmount * percent) / 100
  const feeAmount = Math.round(rawFee * 100) / 100
  const totalWithFee = Math.round((originalAmount + feeAmount) * 100) / 100

  return {
    isOverdue,
    daysOverdue,
    percent,
    feeAmount,
    originalAmount,
    totalWithFee,
  }
}
