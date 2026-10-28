import { describe, it, expect } from 'vitest'
import { deriveInvoiceStatus, normalizeInvoice, Invoice } from './invoices'

describe('Pacote C1 -> C2 -> C3 Financeiro', () => {
  it('C1: Fatura sem pagamento e não vencida deve derivar pendente e ter paid_date vazio', () => {
    const inv: Pick<Invoice, 'status' | 'due_date' | 'paid_date'> = {
      status: 'pendente',
      due_date: '2026-11-10T00:00:00.000Z',
      paid_date: '',
    }
    expect(deriveInvoiceStatus(inv, '2026-10-28')).toBe('pendente')
  })

  it('C2: Registro de pagamento (com paid_date ou status pago) deve recalcular status para pago mesmo se vencimento estiver no passado', () => {
    // Caso JAKSON: vencimento 10/09, paid_date 10/09, hoje 28/10
    const jaksonInv: Pick<Invoice, 'status' | 'due_date' | 'paid_date'> = {
      status: 'em_atraso',
      due_date: '2026-09-10T00:00:00.000Z',
      paid_date: '2026-09-10T00:00:00.000Z',
    }
    expect(deriveInvoiceStatus(jaksonInv, '2026-10-28')).toBe('pago')
  })

  it('C3: Fatura vencida e não paga deve derivar em_atraso mesmo sem ninguém ter gravado esse status', () => {
    const overdueInv: Pick<Invoice, 'status' | 'due_date' | 'paid_date'> = {
      status: 'pendente', // no banco ainda diz pendente
      due_date: '2026-10-10T00:00:00.000Z',
      paid_date: '',
    }
    expect(deriveInvoiceStatus(overdueInv, '2026-10-28')).toBe('em_atraso')
  })

  it('C3: normalizeInvoice ajusta o objeto sem mutar faturas pagas ou canceladas', () => {
    const paidInv: any = {
      id: '1',
      status: 'pago',
      due_date: '2026-08-10',
      paid_date: '2026-08-10',
    }
    expect(normalizeInvoice(paidInv).status).toBe('pago')

    const canceledInv: any = {
      id: '2',
      status: 'cancelado',
      due_date: '2026-08-10',
      paid_date: '',
    }
    expect(normalizeInvoice(canceledInv).status).toBe('cancelado')

    const pendingOverdue: any = {
      id: '3',
      status: 'pendente',
      due_date: '2026-01-10',
      paid_date: '',
    }
    expect(normalizeInvoice(pendingOverdue).status).toBe('em_atraso')
  })

  it('Dados FAT-202610 e FAT-202608: Valida comportamento esperado pós-correção', () => {
    // 12 faturas de 10/2026 (vencimento 10/11/2026) voltando a pendente sem paid_date
    const fat202610: Pick<Invoice, 'status' | 'due_date' | 'paid_date'> = {
      status: 'pendente',
      due_date: '2026-11-10T00:00:00.000Z',
      paid_date: '',
    }
    expect(deriveInvoiceStatus(fat202610, '2026-10-28')).toBe('pendente')

    // FAT-202608 com baixa efetuada em 10/09
    const fat202608: Pick<Invoice, 'status' | 'due_date' | 'paid_date'> = {
      status: 'pago',
      due_date: '2026-09-10T00:00:00.000Z',
      paid_date: '2026-09-10T00:00:00.000Z',
    }
    expect(deriveInvoiceStatus(fat202608, '2026-10-28')).toBe('pago')
  })
})
