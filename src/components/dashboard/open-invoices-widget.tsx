import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Receipt, ChevronRight, AlertCircle } from 'lucide-react'
import { formatBRDate } from '@/lib/date-utils'

interface OpenInvoicesWidgetProps {
  loading: boolean
  count: number
  total: number
  upcomingInvoices: any[]
  formatCurrency: (val: unknown) => string
  hasError?: boolean
}

export function OpenInvoicesWidget({
  loading,
  count,
  total,
  upcomingInvoices = [],
  formatCurrency,
  hasError = false,
}: OpenInvoicesWidgetProps) {
  if (hasError) {
    return (
      <Card className="border-l-4 border-l-rose-400 bg-white shadow-xs p-4 flex flex-col justify-between">
        <div className="flex items-center gap-2 text-rose-700 text-xs font-semibold">
          <AlertCircle className="w-4 h-4" />
          <span>Faturas em Aberto (Indisponível temporariamente)</span>
        </div>
        <p className="text-[11px] text-slate-500 mt-2">
          Não foi possível carregar os dados de faturas no momento. As demais seções continuam
          operacionais.
        </p>
        <div className="pt-3 mt-2 border-t border-slate-100">
          <Link to="/financeiro" className="text-xs text-rose-700 hover:text-rose-900 font-medium">
            Acessar módulo Financeiro &rarr;
          </Link>
        </div>
      </Card>
    )
  }

  const safeInvoices = Array.isArray(upcomingInvoices) ? upcomingInvoices.filter(Boolean) : []
  const safeCount = typeof count === 'number' && !isNaN(count) ? Math.max(0, count) : 0
  const safeTotal = typeof total === 'number' && !isNaN(total) && isFinite(total) ? total : 0

  return (
    <Card className="border-l-4 border-l-rose-600 shadow-sm hover:shadow-md transition-shadow bg-white flex flex-col justify-between h-full">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
            <Receipt className="w-4 h-4 text-rose-600" />
            Faturas em Aberto (pendente + em atraso)
          </CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">
            {safeCount} {safeCount === 1 ? 'fatura em aberto' : 'faturas em aberto'} — mesma base do
            Checklist do Gestor
          </p>
        </div>
        <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
          <Receipt className="w-5 h-5" />
        </div>
      </CardHeader>
      <CardContent className="pt-1 space-y-2">
        <div className="text-2xl font-black text-rose-950 tracking-tight">
          {loading ? '...' : formatCurrency(safeTotal)}
        </div>

        {/* Lista das mais próximas do vencimento */}
        <div className="space-y-1.5 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
            Mais próximas do vencimento:
          </span>
          {safeInvoices.length === 0 ? (
            <p className="text-xs text-slate-400">Nenhuma fatura em aberto.</p>
          ) : (
            safeInvoices.map((inv) => {
              const rawAmount = inv?.amount
              const parsedAmt = typeof rawAmount === 'number' ? rawAmount : Number(rawAmount)
              const amtNum = !isNaN(parsedAmt) && isFinite(parsedAmt) ? parsedAmt : 0
              const clientTitle =
                inv?.expand?.client_id?.name ||
                inv?.client_name ||
                inv?.invoice_number ||
                (inv?.id ? `#${String(inv.id).slice(0, 8)}` : 'Fatura')

              return (
                <div
                  key={inv?.id || Math.random().toString()}
                  className="flex items-center justify-between text-xs py-1 px-1.5 rounded bg-slate-50 border border-slate-100"
                >
                  <span
                    className="truncate max-w-[150px] font-medium text-slate-700"
                    title={clientTitle}
                  >
                    {clientTitle}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-slate-500 text-[11px]">
                      {inv?.due_date ? formatBRDate(inv.due_date) : '-'}
                    </span>
                    <span className="font-bold text-rose-700">{formatCurrency(amtNum)}</span>
                  </div>
                </div>
              )
            })
          )}
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-500">Gestão de cobrança</span>
          <Link
            to="/financeiro"
            className="font-medium text-rose-700 hover:text-rose-900 flex items-center gap-0.5"
          >
            Ver faturas <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}
