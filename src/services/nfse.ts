/**
 * Módulo de Integração e Registro de NFS-e (Nota Fiscal de Serviços Eletrônica)
 *
 * Arquitetura preparada para o futuro:
 * - Atualmente, o escritório não possui provedor de emissão contratado via API.
 * - As notas fiscais são emitidas externamente (no portal da prefeitura ou emissor municipal)
 *   e registradas manualmente na fatura correspondente.
 * - Quando o escritório contratar um provedor (ex: Focus NFe, PlugNotas, eNotas, Webiss, etc.),
 *   a chamada de emissão automática (POST na API) será adicionada nesta camada sem necessidade
 *   de reescrever os componentes de UI.
 */

import pb from '@/lib/pocketbase/client'
import { auditService } from '@/services/audit'
import type { Invoice } from '@/services/invoices'

export type NfseStatus = 'emitida' | 'cancelada'

export interface NfseFormData {
  nfse_numero: string
  nfse_serie?: string
  nfse_data_emissao: string // YYYY-MM-DD
  nfse_status: NfseStatus
  nfse_valor?: number
  nfse_observacoes?: string
}

export interface NfseValidationResult {
  isValid: boolean
  errors: Record<string, string>
}

/**
 * Validação dos dados informados para o registro manual de NFS-e
 */
export function validateNfseData(data: Partial<NfseFormData>): NfseValidationResult {
  const errors: Record<string, string> = {}

  if (!data.nfse_numero || !data.nfse_numero.trim()) {
    errors.nfse_numero = 'O número da NFS-e é obrigatório.'
  }

  if (!data.nfse_data_emissao || !data.nfse_data_emissao.trim()) {
    errors.nfse_data_emissao = 'A data de emissão é obrigatória.'
  } else {
    // Validação básica do formato YYYY-MM-DD
    const parsed = new Date(data.nfse_data_emissao)
    if (isNaN(parsed.getTime())) {
      errors.nfse_data_emissao = 'Data de emissão inválida.'
    }
  }

  if (data.nfse_valor !== undefined && data.nfse_valor !== null) {
    if (isNaN(Number(data.nfse_valor)) || Number(data.nfse_valor) <= 0) {
      errors.nfse_valor = 'O valor da NFS-e deve ser maior que zero.'
    }
  }

  if (!data.nfse_status || !['emitida', 'cancelada'].includes(data.nfse_status)) {
    errors.nfse_status = 'Selecione um status válido (emitida ou cancelada).'
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  }
}

/**
 * Registra ou atualiza os dados da NFS-e emitida externamente em uma fatura.
 * Executa a gravação dos dados na fatura e gera log de auditoria no sistema.
 */
export async function registerInvoiceNfse(
  invoiceId: string,
  data: NfseFormData,
  previousInvoice?: Invoice | null,
): Promise<Invoice> {
  const validation = validateNfseData(data)
  if (!validation.isValid) {
    const firstErr = Object.values(validation.errors)[0]
    throw new Error(firstErr || 'Dados inválidos para registro da NFS-e.')
  }

  const currentUser = pb.authStore.model
  const registeredBy = currentUser?.name || currentUser?.email || 'Usuário do Sistema'
  const registeredAt = new Date().toISOString()

  // Se o valor não for fornecido explicitamente, fallback para o valor da fatura
  const valorFinal =
    data.nfse_valor && Number(data.nfse_valor) > 0
      ? Number(data.nfse_valor)
      : previousInvoice?.amount || 0

  const payload: Partial<Invoice> = {
    nfse_numero: data.nfse_numero.trim(),
    nfse_serie: data.nfse_serie ? data.nfse_serie.trim() : '',
    nfse_data_emissao: data.nfse_data_emissao,
    nfse_status: data.nfse_status,
    nfse_valor: valorFinal,
    nfse_observacoes: data.nfse_observacoes ? data.nfse_observacoes.trim() : '',
    nfse_registrado_em: registeredAt,
    nfse_registrado_por: registeredBy,
  }

  const updated = await pb.collection('invoices').update<Invoice>(invoiceId, payload)

  // Auditoria existente
  try {
    const isEdit = Boolean(previousInvoice?.nfse_numero)
    const actionLabel = isEdit ? 'Atualização de NFS-e' : 'Registro de NFS-e'
    const invoiceNum = previousInvoice?.invoice_number || invoiceId.slice(0, 8)

    await auditService.logCustomAudit({
      collectionName: 'invoices',
      recordId: invoiceId,
      action: 'update',
      origin: 'web',
      changes: {
        antes: {
          nfse_numero: previousInvoice?.nfse_numero || null,
          nfse_status: previousInvoice?.nfse_status || null,
          nfse_valor: previousInvoice?.nfse_valor || null,
        },
        depois: {
          nfse_numero: data.nfse_numero,
          nfse_status: data.nfse_status,
          nfse_valor: valorFinal,
        },
      },
      details: `${actionLabel} manual da fatura ${invoiceNum}: NFS-e nº ${data.nfse_numero} (${data.nfse_status.toUpperCase()}) valor R$ ${valorFinal.toFixed(2)} por ${registeredBy}.`,
    })
  } catch (auditErr) {
    console.warn('[nfseService] Falha não fatal ao gravar auditoria:', auditErr)
  }

  return updated
}

/**
 * Remove/cancela o vínculo da NFS-e da fatura (opcional para o gestor)
 */
export async function clearInvoiceNfse(
  invoiceId: string,
  previousInvoice?: Invoice | null,
): Promise<Invoice> {
  const currentUser = pb.authStore.model
  const registeredBy = currentUser?.name || currentUser?.email || 'Usuário do Sistema'

  const payload: Partial<Invoice> = {
    nfse_numero: '',
    nfse_serie: '',
    nfse_data_emissao: '',
    nfse_status: '',
    nfse_valor: 0,
    nfse_observacoes: '',
    nfse_registrado_em: '',
    nfse_registrado_por: '',
  }

  const updated = await pb.collection('invoices').update<Invoice>(invoiceId, payload)

  try {
    const invoiceNum = previousInvoice?.invoice_number || invoiceId.slice(0, 8)
    await auditService.logCustomAudit({
      collectionName: 'invoices',
      recordId: invoiceId,
      action: 'update',
      origin: 'web',
      changes: {
        antes: {
          nfse_numero: previousInvoice?.nfse_numero,
          nfse_status: previousInvoice?.nfse_status,
        },
        depois: {
          nfse_numero: null,
          nfse_status: null,
        },
      },
      details: `Vínculo de NFS-e desfeito na fatura ${invoiceNum} por ${registeredBy}.`,
    })
  } catch (auditErr) {
    console.warn('[nfseService] Falha não fatal ao gravar auditoria:', auditErr)
  }

  return updated
}

/**
 * Ponto de extensão para futura emissão direta via API de provedor externo
 * Quando contratado, basta implementar o envio HTTP aqui e retornar os dados da nota.
 */
export async function emitNfseViaProvider(_params: {
  invoice: Invoice
  providerConfig?: Record<string, any>
}): Promise<{ success: boolean; message: string; nfseData?: NfseFormData }> {
  // O escritório ainda não possui provedor de emissão contratado.
  // Esta função está reservada para quando a API oficial for integrada.
  throw new Error(
    'Emissão direta via API não configurada. Utilize o registro manual da NFS-e emitida externamente.',
  )
}

/**
 * Formata o número da NFS-e para exibição
 */
export function formatNfseNumber(numero?: string, serie?: string): string {
  if (!numero) return '—'
  if (serie && serie.trim()) {
    return `NFS-e Nº ${numero} (Série ${serie})`
  }
  return `NFS-e Nº ${numero}`
}

/**
 * Retorna dados estatísticos de NFS-e no mês corrente a partir da lista de faturas
 */
export function calculateMonthNfseStats(
  invoices: Invoice[],
  targetYearMonth?: string,
): {
  countEmitidas: number
  totalEmitidas: number
  countCanceladas: number
} {
  const ym = targetYearMonth || new Date().toISOString().slice(0, 7)
  let countEmitidas = 0
  let totalEmitidas = 0
  let countCanceladas = 0

  for (const inv of invoices || []) {
    if (!inv || !inv.nfse_numero) continue
    const emissaoYm = inv.nfse_data_emissao ? inv.nfse_data_emissao.slice(0, 7) : ''
    const registroYm = inv.nfse_registrado_em ? inv.nfse_registrado_em.slice(0, 7) : ''
    const dueYm = inv.due_date ? inv.due_date.slice(0, 7) : ''

    // Considera o mês de emissão da NFS-e; se ausente, fallback para mês de registro ou vencimento
    const effectiveYm = emissaoYm || registroYm || dueYm

    if (effectiveYm === ym) {
      if (inv.nfse_status === 'emitida') {
        countEmitidas++
        const val =
          inv.nfse_valor && Number(inv.nfse_valor) > 0 ? Number(inv.nfse_valor) : inv.amount || 0
        totalEmitidas += val
      } else if (inv.nfse_status === 'cancelada') {
        countCanceladas++
      }
    }
  }

  return {
    countEmitidas,
    totalEmitidas,
    countCanceladas,
  }
}

/**
 * Interface dos indicadores consolidados para relatórios NFS-e em um período
 */
export interface NfseReportSummary {
  countEmitidas: number
  countCanceladas: number
  totalEmitidas: number
  totalCanceladas: number
  ticketMedio: number
  totalNotas: number
}

/**
 * Interface do agrupamento por cliente para relatórios NFS-e
 */
export interface NfseClientGroup {
  clientId: string
  clientName: string
  countEmitidas: number
  countCanceladas: number
  totalEmitidas: number
  totalCanceladas: number
}

/**
 * Ponto de dados para a evolução mensal de NFS-e
 */
export interface NfseMonthlyTrend {
  yearMonth: string
  label: string
  totalEmitidas: number
  countEmitidas: number
  totalCanceladas: number
  countCanceladas: number
}

/**
 * Obtém a data de referência segura da NFS-e para filtros e relatórios (YYYY-MM-DD)
 */
export function getNfseEffectiveDate(inv?: Invoice | null): string {
  if (!inv) return ''
  if (inv.nfse_data_emissao && typeof inv.nfse_data_emissao === 'string') {
    const d = inv.nfse_data_emissao.trim().slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d
  }
  if (inv.nfse_registrado_em && typeof inv.nfse_registrado_em === 'string') {
    const d = inv.nfse_registrado_em.trim().slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d
  }
  if (inv.due_date && typeof inv.due_date === 'string') {
    const d = inv.due_date.trim().slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d
  }
  return ''
}

/**
 * Retorna o valor numérico seguro da NFS-e (com fallback para o valor da fatura)
 */
export function getNfseEffectiveValue(inv?: Invoice | null): number {
  if (!inv) return 0
  if (inv.nfse_valor !== undefined && inv.nfse_valor !== null) {
    const n = Number(inv.nfse_valor)
    if (!isNaN(n) && n > 0) return n
  }
  const amt = Number(inv.amount)
  return !isNaN(amt) && amt > 0 ? amt : 0
}

/**
 * Obtém o nome legível do cliente/beneficiário associado à fatura com tratamento defensivo
 */
export function getNfseClientName(inv?: Invoice | null): string {
  if (!inv) return 'Cliente Geral'
  return (
    inv.expand?.client_id?.name ||
    inv.expand?.group_id?.name ||
    (inv.client_id ? `Cliente #${inv.client_id.slice(0, 6)}` : 'Cliente Geral')
  )
}

/**
 * Calcula os indicadores-resumo do período para notas com NFS-e registrada
 */
export function calculateNfseReportSummary(invoices: Invoice[]): NfseReportSummary {
  let countEmitidas = 0
  let countCanceladas = 0
  let totalEmitidas = 0
  let totalCanceladas = 0

  for (const inv of invoices || []) {
    if (!inv || !inv.nfse_numero) continue
    const val = getNfseEffectiveValue(inv)
    const status = inv.nfse_status === 'cancelada' ? 'cancelada' : 'emitida'

    if (status === 'emitida') {
      countEmitidas++
      totalEmitidas += val
    } else {
      countCanceladas++
      totalCanceladas += val
    }
  }

  const ticketMedio = countEmitidas > 0 ? totalEmitidas / countEmitidas : 0

  return {
    countEmitidas,
    countCanceladas,
    totalEmitidas,
    totalCanceladas,
    ticketMedio,
    totalNotas: countEmitidas + countCanceladas,
  }
}

/**
 * Agrupa notas fiscais por cliente com totais emitidos e cancelados
 */
export function aggregateNfseByClient(invoices: Invoice[]): NfseClientGroup[] {
  const map = new Map<string, NfseClientGroup>()

  for (const inv of invoices || []) {
    if (!inv || !inv.nfse_numero) continue
    const clientId = inv.client_id || inv.group_id || 'sem_cliente'
    const clientName = getNfseClientName(inv)
    const val = getNfseEffectiveValue(inv)
    const isCancelada = inv.nfse_status === 'cancelada'

    const current = map.get(clientId) || {
      clientId,
      clientName,
      countEmitidas: 0,
      countCanceladas: 0,
      totalEmitidas: 0,
      totalCanceladas: 0,
    }

    if (isCancelada) {
      current.countCanceladas++
      current.totalCanceladas += val
    } else {
      current.countEmitidas++
      current.totalEmitidas += val
    }

    map.set(clientId, current)
  }

  return Array.from(map.values()).sort((a, b) => b.totalEmitidas - a.totalEmitidas)
}

/**
 * Calcula a evolução mensal (totais por YYYY-MM) das NFS-e no período
 */
export function aggregateNfseMonthlyTrend(invoices: Invoice[]): NfseMonthlyTrend[] {
  const map = new Map<
    string,
    {
      totalEmitidas: number
      countEmitidas: number
      totalCanceladas: number
      countCanceladas: number
    }
  >()

  const monthNames = [
    'Jan',
    'Fev',
    'Mar',
    'Abr',
    'Mai',
    'Jun',
    'Jul',
    'Ago',
    'Set',
    'Out',
    'Nov',
    'Dez',
  ]

  for (const inv of invoices || []) {
    if (!inv || !inv.nfse_numero) continue
    const effDate = getNfseEffectiveDate(inv)
    if (!effDate || effDate.length < 7) continue
    const ym = effDate.slice(0, 7)
    if (!/^\d{4}-\d{2}$/.test(ym)) continue

    const val = getNfseEffectiveValue(inv)
    const isCancelada = inv.nfse_status === 'cancelada'

    const current = map.get(ym) || {
      totalEmitidas: 0,
      countEmitidas: 0,
      totalCanceladas: 0,
      countCanceladas: 0,
    }

    if (isCancelada) {
      current.countCanceladas++
      current.totalCanceladas += val
    } else {
      current.countEmitidas++
      current.totalEmitidas += val
    }

    map.set(ym, current)
  }

  const sortedKeys = Array.from(map.keys()).sort()

  return sortedKeys.map((ym) => {
    const data = map.get(ym)!
    const [y, m] = ym.split('-')
    const mIdx = parseInt(m, 10) - 1
    const shortYear = y ? y.slice(2) : ''
    const label = `${monthNames[mIdx] || m}/${shortYear}`

    return {
      yearMonth: ym,
      label,
      totalEmitidas: data.totalEmitidas,
      countEmitidas: data.countEmitidas,
      totalCanceladas: data.totalCanceladas,
      countCanceladas: data.countCanceladas,
    }
  })
}
