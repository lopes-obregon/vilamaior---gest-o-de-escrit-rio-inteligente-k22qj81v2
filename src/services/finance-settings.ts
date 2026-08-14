import pb from '@/lib/pocketbase/client'

/**
 * UI visibility settings for the Financeiro module.
 *
 * Stored in localStorage so each admin's preference is remembered without
 * touching the database. These toggles only affect what is SHOWN in the UI —
 * no historical data is removed. The PJ (Empresa) context is the default and
 * is always available; the PF (Pessoal) context is hidden by default and an
 * admin can re-enable it from the "Configurações Adicionais" panel.
 */
export interface FinanceVisibility {
  /** Show the "Movimentações" (banking) tab in the sidebar + allow banking transactions. */
  movimentacoes: boolean
  /** Show the PF (Pessoal) context toggle in the dashboard. PJ is always visible. */
  pf: boolean
}

const STORAGE_KEY = 'finance-visibility'

const DEFAULTS: FinanceVisibility = {
  movimentacoes: false,
  pf: false,
}

export function getVisibility(): FinanceVisibility {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULTS }
    const parsed = JSON.parse(raw) as Partial<FinanceVisibility>
    return {
      movimentacoes: parsed.movimentacoes ?? DEFAULTS.movimentacoes,
      pf: parsed.pf ?? DEFAULTS.pf,
    }
  } catch {
    return { ...DEFAULTS }
  }
}

export function saveVisibility(v: FinanceVisibility): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(v))
  } catch {
    /* ignore */
  }
}

export function getTransactionFileUrl(transactionId: string, filename: string): string {
  const base = import.meta.env.VITE_POCKETBASE_URL
  return `${base}/api/files/transactions/${transactionId}/${filename}`
}

/** Upload a comprovante file to an existing transaction record. */
export async function uploadComprovante(transactionId: string, file: File): Promise<void> {
  const fd = new FormData()
  fd.append('comprovante', file)
  await pb.collection('transactions').update(transactionId, fd)
}

/** Remove the comprovante file from a transaction record. */
export async function clearComprovante(transactionId: string): Promise<void> {
  await pb.collection('transactions').update(transactionId, { comprovante: null })
}
