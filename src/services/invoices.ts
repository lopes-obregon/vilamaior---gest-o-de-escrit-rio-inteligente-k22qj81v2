import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'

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
  amount: number
  due_date: string
  status: 'pendente' | 'pago' | 'cancelado' | 'em_atraso'
  items: string
  paid_date?: string
  transaction_id?: string
  created_by?: string
  created: string
  updated: string
  expand?: {
    client_id?: { id: string; name: string; email: string; tax_id?: string }
    group_id?: { id: string; name: string }
  }
}

export const getInvoices = () =>
  dedupeRequest('invoices:fullList', () =>
    withRetry(() =>
      pb.collection('invoices').getFullList<Invoice>({
        sort: '-created',
        expand: 'client_id,group_id,transaction_id',
      }),
    ),
  )

/** Promotes overdue pending invoices (status "pendente" with due_date < today)
 * to "em_atraso" on the backend. Returns the number of invoices updated. */
export const markOverdueInvoices = () =>
  pb.send('/backend/v1/billing/mark-overdue', { method: 'POST' })

export const payInvoice = (id: string) =>
  pb.send(`/backend/v1/billing/invoices/${id}/pay`, { method: 'POST' })

export interface GenerateBillingParams {
  month?: number
  year?: number
  /** ISO date (YYYY-MM-DD). Defaults to today on the backend when omitted. */
  paidDate?: string
  /** When true (default), invoices are created as "pago" with a linked revenue
   * transaction and paid_date filled. When false, invoices are created as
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
