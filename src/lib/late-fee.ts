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
 * - Vencida: due_date < hoje (formato YYYY-MM-DD para evitar problemas de fuso horário)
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

  // Compara datas no formato YYYY-MM-DD em UTC
  const todayStr = new Date().toISOString().slice(0, 10)
  if (rawDueDate >= todayStr) {
    return emptyResult
  }

  // Cálculo de dias de atraso
  const [dYear, dMonth, dDay] = rawDueDate.split('-').map(Number)
  const [tYear, tMonth, tDay] = todayStr.split('-').map(Number)

  const dueUtc = Date.UTC(dYear, dMonth - 1, dDay)
  const todayUtc = Date.UTC(tYear, tMonth - 1, tDay)
  const diffMs = todayUtc - dueUtc
  const daysOverdue = Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)))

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
