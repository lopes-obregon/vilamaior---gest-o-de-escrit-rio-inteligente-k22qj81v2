import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import type { FiscalDocument } from '@/services/fiscal'

export interface InvoiceItem {
  client_id: string
  name: string
  description: string
  amount: number
}

export interface Invoice {
  id: string
  invoice_number: string
  client_id: string
  group_id?: string
  contract_id?: string
  amount: number
  due_date: string
  status: 'pendente' | 'pago' | 'cancelado' | 'em_atraso' | 'parcial'
  items: string
  paid_date?: string
  transaction_id?: string
  created_by?: string
  created: string
  updated: string
  // Provedor de pagamento ativo ('asaas' | 'inter')
  payment_provider?: 'asaas' | 'inter' | string

  // Campos normalizados/unificados de cobrança (qualquer provedor)
  linha_digitavel?: string
  codigo_barras?: string
  pix_copia_cola?: string
  link_pagamento?: string
  link_pdf_boleto?: string

  // Campos da integração Asaas
  asaas_payment_id?: string
  asaas_payment_url?: string
  asaas_payment_status?: string
  asaas_billing_type?: string
  asaas_net_value?: number
  asaas_late_fee_value?: number
  asaas_identification_field?: string
  asaas_bank_slip_url?: string
  asaas_pix_payload?: string
  asaas_pix_qr_code?: string
  asaas_created_at?: string
  asaas_last_checked_at?: string
  asaas_send_history?:
    | Array<{
        id: string
        channel: string
        destination: string
        status: string
        sent_at: string
        sent_by_id?: string
        sent_by_name?: string
        error?: string | null
      }>
    | string
  asaas_last_sent_channel?: 'whatsapp' | 'email' | string
  asaas_last_sent_at?: string

  // Campos da integração Banco Inter
  inter_nosso_numero?: string
  inter_codigo_solicitacao?: string
  inter_status?: string
  inter_txid?: string
  inter_created_at?: string
  inter_last_checked_at?: string

  // Módulo fiscal (provedor NFS-e): id do documento fiscal (fiscal_documents)
  // vinculado a esta fatura pelo backend (rotas /backend/v1/fiscal/*) e, quando
  // a listagem vem com expand, o próprio documento — ver services/fiscal.ts.
  nfse_document_id?: string
  fiscal_document?: FiscalDocument | null

  // Campos de NFS-e (Nota Fiscal de Serviços Eletrônica)
  nfse_numero?: string
  nfse_serie?: string
  nfse_data_emissao?: string
  nfse_status?: 'emitida' | 'cancelada' | ''
  nfse_valor?: number
  nfse_observacoes?: string
  nfse_registrado_em?: string
  nfse_registrado_por?: string

  expand?: {
    client_id?: { id: string; name: string; email: string; phone?: string; tax_id?: string }
    group_id?: { id: string; name: string }
    contract_id?: {
      id: string
      title?: string
      value?: number
      monthly_fee?: number
      billing_period?: string
    }
  }
}

/**
 * C3: Helper para derivar o status da fatura a partir do vencimento e pagamento.
 * Garante que:
 * 1) Se tiver paid_date preenchido (ou status pago), é 'pago'.
 * 2) Se estiver cancelado, é 'cancelado'.
 * 3) 'parcial' (pagamento parcial) permanece 'parcial' — conta como em aberto (não é pago).
 * 4) Se não pago: se vencida (due_date < hoje), retorna 'em_atraso' mesmo sem ninguém ter gravado.
 * 5) Caso contrário, retorna 'pendente'.
 */
export function deriveInvoiceStatus(
  inv: Pick<Invoice, 'status' | 'due_date' | 'paid_date'>,
  todayStr?: string,
): Invoice['status'] {
  if (inv.paid_date && inv.paid_date.trim() !== '') {
    return 'pago'
  }
  if (inv.status === 'pago') {
    return 'pago'
  }
  if (inv.status === 'cancelado') {
    return 'cancelado'
  }
  if (inv.status === 'parcial') {
    return 'parcial'
  }

  const today = todayStr || new Date().toISOString().slice(0, 10)
  const rawDue = inv.due_date || ''
  const dueStr = rawDue.length >= 10 ? rawDue.slice(0, 10) : ''

  if (dueStr && dueStr < today) {
    return 'em_atraso'
  }

  return 'pendente'
}

export function normalizeInvoice<T extends Invoice>(inv: T): T {
  const derived = deriveInvoiceStatus(inv)
  if (inv.status !== derived) {
    return { ...inv, status: derived }
  }
  return inv
}

export const getInvoices = () =>
  dedupeRequest('invoices:fullList', () =>
    withRetry(async () => {
      try {
        const list = await pb.collection('invoices').getFullList<Invoice>({
          sort: '-created',
          expand: 'client_id,group_id,contract_id,transaction_id',
        })
        return list.map(normalizeInvoice)
      } catch (err) {
        // Se a expansão conjunta de 4 relações falhar ou estourar a resposta,
        // tenta um fallback sem expand de transaction_id ou expand mais leve
        if (typeof err === 'object' && err !== null) {
          try {
            const list = await pb.collection('invoices').getFullList<Invoice>({
              sort: '-created',
              expand: 'client_id,group_id,contract_id',
            })
            return list.map(normalizeInvoice)
          } catch {
            // Continua propagando o erro para acionar retry/estado de erro defensivo
          }
        }
        throw err
      }
    }),
  )

export const getInvoicesByContract = (contractId: string) =>
  dedupeRequest(`invoices:contract:${contractId}`, () =>
    withRetry(async () => {
      try {
        const list = await pb.collection('invoices').getFullList<Invoice>({
          filter: `contract_id = "${contractId}"`,
          sort: '-due_date',
          expand: 'client_id,group_id,contract_id,transaction_id',
        })
        return list.map(normalizeInvoice)
      } catch (err) {
        if (typeof err === 'object' && err !== null) {
          try {
            const list = await pb.collection('invoices').getFullList<Invoice>({
              filter: `contract_id = "${contractId}"`,
              sort: '-due_date',
              expand: 'client_id,group_id,contract_id',
            })
            return list.map(normalizeInvoice)
          } catch {
            // Continua propagando
          }
        }
        throw err
      }
    }),
  )

export const linkInvoiceToContract = async (
  invoiceId: string,
  contractId: string | null,
): Promise<Invoice> => {
  return pb.collection('invoices').update<Invoice>(invoiceId, {
    contract_id: contractId || '',
  })
}

export interface CreateInvoiceParams {
  client_id: string
  amount: number
  due_date: string
  invoice_number?: string
  group_id?: string
  contract_id?: string
  items?: InvoiceItem[] | string
  status?: 'pendente' | 'pago' | 'cancelado' | 'em_atraso' | 'parcial'
  paid_date?: string
  created_by?: string
}

export const createInvoice = async (params: CreateInvoiceParams): Promise<Invoice> => {
  const payload: Record<string, any> = {
    client_id: params.client_id,
    amount: params.amount,
    due_date: params.due_date,
    invoice_number:
      params.invoice_number ||
      `FAT-${new Date().toISOString().slice(0, 7).replace('-', '')}-${params.client_id.slice(0, 6)}`,
    status: params.status || 'pendente',
    items: typeof params.items === 'string' ? params.items : JSON.stringify(params.items || []),
  }
  if (params.group_id) payload.group_id = params.group_id
  if (params.contract_id) payload.contract_id = params.contract_id
  if (params.paid_date) payload.paid_date = params.paid_date
  if (params.created_by) payload.created_by = params.created_by

  try {
    return await pb.collection('invoices').create<Invoice>(payload)
  } catch (err) {
    // P10.2: mensagem real do servidor, nunca "Failed to create record"
    throw new Error(getErrorMessage(err))
  }
}

/**
 * Atualiza todas as faturas em aberto (pendente / em_atraso) de um cliente ou contrato
 * quando o valor do contrato é renegociado/alterado pelo gestor. Faturas pagas nunca são alteradas.
 */
export const updateOpenInvoicesAmountForContract = async (
  contractId: string,
  newAmount: number,
): Promise<{ updatedCount: number }> => {
  // Busca faturas em aberto vinculadas diretamente pelo contract_id
  const openInvoices = await pb.collection('invoices').getFullList<Invoice>({
    filter: `contract_id = "${contractId}" && (status = "pendente" || status = "em_atraso" || status = "parcial")`,
  })

  let count = 0
  for (const inv of openInvoices) {
    let items = parseItems(inv.items)
    if (items.length > 0) {
      items = items.map((it) => ({
        ...it,
        amount: newAmount,
        description: `${it.description || 'Honorários contratuais'} (Valor ajustado)`,
      }))
    } else {
      items = [
        {
          client_id: inv.client_id,
          name: 'Honorários Contratuais',
          description: 'Valor ajustado conforme contrato',
          amount: newAmount,
        },
      ]
    }

    await pb.collection('invoices').update(inv.id, {
      amount: newAmount,
      items: JSON.stringify(items),
    })
    count++
  }

  return { updatedCount: count }
}

/** Promotes overdue pending invoices (status "pendente" with due_date < today)
 * to "em_atraso" on the backend. Returns the number of invoices updated. */
export const markOverdueInvoices = () =>
  pb.send('/backend/v1/billing/mark-overdue', { method: 'POST' })

export interface PayInvoiceParams {
  paidDate?: string
  amount?: number
  paymentMethod?: 'Pix' | 'Boleto' | 'Transferência' | 'Dinheiro' | 'Cartão' | 'Outro'
}

export const payInvoice = (id: string, params?: PayInvoiceParams) =>
  pb.send(`/backend/v1/billing/invoices/${id}/pay`, {
    method: 'POST',
    body: JSON.stringify(params || {}),
    headers: { 'Content-Type': 'application/json' },
  })

export interface GenerateBillingParams {
  month?: number
  year?: number
  /** ISO date (YYYY-MM-DD). Defaults to today on the backend when omitted. */
  paidDate?: string
  /** When true, invoices are created as "pago" with a linked revenue
   * transaction and paid_date filled. When false (default), invoices are created as
   * "pendente" with no transaction and no paid_date. */
  markAsPaid?: boolean
}

export const generateBilling = (params: GenerateBillingParams = {}) =>
  pb.send('/backend/v1/billing/generate', {
    method: 'POST',
    body: JSON.stringify(params),
    headers: { 'Content-Type': 'application/json' },
  })

export const cancelInvoice = (id: string) =>
  pb.collection('invoices').update(id, { status: 'cancelado' })

export const updateInvoice = (id: string, data: Partial<Invoice>) =>
  pb.collection('invoices').update<Invoice>(id, data)

export const capitalTransfer = (
  amount: number,
  type: 'prolabore' | 'distribuicao_lucros',
  date: string,
) =>
  pb.send('/backend/v1/billing/transfer', {
    method: 'POST',
    body: JSON.stringify({ amount, type, date }),
    headers: { 'Content-Type': 'application/json' },
  })

export function parseItems(items: any): InvoiceItem[] {
  if (!items) return []
  if (Array.isArray(items)) return items
  if (typeof items === 'object') return [items]
  if (typeof items === 'string') {
    try {
      const parsed = JSON.parse(items)
      return Array.isArray(parsed) ? parsed : parsed ? [parsed] : []
    } catch {
      return []
    }
  }
  return []
}
