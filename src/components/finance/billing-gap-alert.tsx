import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { getContracts, type Contract } from '@/services/contracts'
import { getInvoices } from '@/services/invoices'
import { todayInOfficeTZ } from '@/lib/timezone'
import { shortMonthLabel } from '@/lib/date-utils'

interface MissingInvoice {
  contract: Contract
  dueDay: number
}

/**
 * U7 — Alerta do painel de faturamento: contratos ATIVOS sem fatura no mês
 * corrente. Consulta leve (só campos usados, expand só do cliente). NÃO gera
 * fatura retroativa — só avisa; a decisão é do usuário.
 */
export function BillingGapAlert() {
  const [missing, setMissing] = useState<MissingInvoice[]>([])
  const [loading, setLoading] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const ym = todayInOfficeTZ().slice(0, 7) // 'YYYY-MM' do mês corrente (também usado no JSX)

  useEffect(() => {
    let cancelled = false

    setLoading(true)
    Promise.all([getContracts(), getInvoices()])
      .then(([contracts, invoices]) => {
        if (cancelled) return
        const invoicedContractIds = new Set(
          (Array.isArray(invoices) ? invoices : [])
            .filter(Boolean)
            .filter((inv) => {
              // competência da fatura: dia 1 do mês de referência (due_date)
              const d = String(inv.due_date || '')
              return d.slice(0, 7) === ym
            })
            .map((inv) => String(inv.contract_id || '')),
        )
        const gaps: MissingInvoice[] = (Array.isArray(contracts) ? contracts : [])
          .filter((c) => c && c.status === 'ativo')
          .filter((c) => !invoicedContractIds.has(c.id))
          .map((c) => ({
            contract: c,
            dueDay: Number(c.due_day) || 10,
          }))
        setMissing(gaps)
      })
      .catch(() => {
        if (!cancelled) setMissing([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  if (loading || dismissed || missing.length === 0) return null

  return (
    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0 text-xs text-amber-900 leading-relaxed">
        <p className="font-semibold">
          {missing.length} contrato(s) ativo(s) sem fatura em {shortMonthLabel(ym)} — verifique se o
          faturamento do mês foi gerado.
        </p>
        <p className="mt-1">
          {missing
            .slice(0, 6)
            .map(
              (m) =>
                `${m.contract.title || m.contract.expand?.client_id?.name || m.contract.id} (venc. dia ${m.dueDay})`,
            )
            .join(', ')}
          {missing.length > 6 ? ` e mais ${missing.length - 6}` : ''}.
        </p>
        <p className="mt-1 text-amber-700">
          O sistema não gera fatura retroativa automaticamente — use "Gerar Faturamento" com fatura
          retroativa se for o caso.
        </p>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="text-amber-700 hover:text-amber-900 shrink-0 text-xs font-semibold"
        aria-label="Dispensar alerta"
      >
        Dispensar
      </button>
    </div>
  )
}
