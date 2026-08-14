import pb from '@/lib/pocketbase/client'

/**
 * UI visibility settings for the Financeiro module.
 *
 * Stored in localStorage so each admin's preference is remembered without
 * touching the database. These toggles only affect what is SHOWN in the UI —
 * no historical data is removed. Movimentações and the PJ context are OFF by
 * default (the business currently works PF-only); an admin can re-enable them
 * from the "Configurações Adicionais" panel.
 */
export interface FinanceVisibility {
  /** Show the "Movimentações" (banking) tab in the sidebar + allow banking transactions. */
  movimentacoes: boolean
  /** Show the PJ (Empresa) context toggle in the dashboard. */
  pj: boolean
}

const STORAGE_KEY = 'finance-visibility'

const DEFAULTS: FinanceVisibility = {
  movimentacoes: false,
  pj: false,
}

export function getVisibility(): FinanceVisibility {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULTS }
    const parsed = JSON.parse(raw) as Partial<FinanceVisibility>
    return {
      movimentacoes: parsed.movimentacoes ?? DEFAULTS.movimentacoes,
      pj: parsed.pj ?? DEFAULTS.pj,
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
