import { Link } from 'react-router-dom'
import { Clock, ArrowDownLeft, ArrowUpRight, AlertCircle } from 'lucide-react'
import { formatBRDate } from '@/lib/date-utils'

interface PendingTransactionsListProps {
  pendingTransactions: any[]
  formatCurrency: (val: unknown) => string
  loading?: boolean
  hasError?: boolean
}

export function PendingTransactionsDetailedList({
  pendingTransactions = [],
  formatCurrency,
  loading = false,
  hasError = false,
}: PendingTransactionsListProps) {
  if (hasError) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-2">
        <div className="flex items-center gap-2 text-emerald-700 text-xs font-semibold">
          <AlertCircle className="w-4 h-4" />
          <span>Últimas Transações Vencidas (Indisponível)</span>
        </div>
        <p className="text-xs text-slate-400">
          Ocorreu uma falha ao listar as movimentações vencidas.
        </p>
      </div>
    )
  }

  const safeList = Array.isArray(pendingTransactions) ? pendingTransactions.filter(Boolean) : []

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-emerald-600" />
          <div>
            <h2 className="text-base font-semibold text-slate-800">Últimas Transações Vencidas</h2>
            <p className="text-[11px] text-slate-400">
              Vencimento anterior à data atual aguardando liquidação
            </p>
          </div>
        </div>
        <Link to="/financeiro" className="text-xs text-blue-700 hover:text-blue-900 font-medium">
          Ver conciliação
        </Link>
      </div>

      <div className="space-y-2.5">
        {loading ? (
          <p className="text-xs text-slate-400 py-6 text-center animate-pulse">
            Carregando transações vencidas…
          </p>
        ) : safeList.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            Nenhuma transação vencida no momento. Tudo em dia!
          </p>
        ) : (
          safeList.map((tx) => {
            const isEntrada = tx?.type === 'entrada'
            const rawAmt = tx?.amount
            const parsedAmt = typeof rawAmt === 'number' ? rawAmt : Number(rawAmt)
            const amtNum = !isNaN(parsedAmt) && isFinite(parsedAmt) ? parsedAmt : 0
            const desc = tx?.description || 'Sem descrição'
            const dateFormatted = tx?.date ? formatBRDate(tx.date) : '-'
            const category = tx?.category || 'Geral'

            return (
              <div
                key={tx?.id || Math.random().toString()}
                className="flex items-center justify-between p-3 rounded-lg border border-slate-100 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0 pr-2">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      isEntrada ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                    }`}
                  >
                    {isEntrada ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate" title={desc}>
                      {desc}
                    </p>
                    <p className="text-xs text-slate-400">
                      {dateFormatted} &bull; {category}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-sm font-bold shrink-0 ${
                    isEntrada ? 'text-emerald-700' : 'text-slate-800'
                  }`}
                >
                  {formatCurrency(amtNum)}
                </span>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
