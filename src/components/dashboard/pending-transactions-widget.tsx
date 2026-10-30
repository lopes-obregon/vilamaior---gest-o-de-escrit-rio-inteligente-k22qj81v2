import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ShieldAlert, Clock, ArrowDownLeft, ArrowUpRight, AlertCircle } from 'lucide-react'
import { formatBRDate } from '@/lib/date-utils'

interface PendingTransactionsWidgetProps {
  loading: boolean
  count: number
  total: number
  futureCount?: number
  futureTotal?: number
  pendingTransactions: any[]
  formatCurrency: (val: unknown) => string
  hasError?: boolean
}

export function PendingTransactionsSummaryCard({
  loading,
  count,
  total,
  futureCount = 0,
  futureTotal = 0,
  formatCurrency,
  hasError = false,
}: Pick<
  PendingTransactionsWidgetProps,
  'loading' | 'count' | 'total' | 'futureCount' | 'futureTotal' | 'formatCurrency' | 'hasError'
>) {
  if (hasError) {
    return (
      <Card className="border-l-4 border-l-emerald-400 bg-white shadow-xs p-4 flex flex-col justify-between h-full">
        <div className="flex items-center gap-2 text-emerald-700 text-xs font-semibold">
          <AlertCircle className="w-4 h-4" />
          <span>Transações Pendentes (Indisponível)</span>
        </div>
        <p className="text-[11px] text-slate-500 mt-2">
          Não foi possível calcular o saldo pendente.
        </p>
      </Card>
    )
  }

  const safeCount = typeof count === 'number' && !isNaN(count) ? Math.max(0, count) : 0
  const safeTotal = typeof total === 'number' && !isNaN(total) && isFinite(total) ? total : 0

  return (
    <Card className="border-l-4 border-l-emerald-600 shadow-sm hover:shadow-md transition-shadow bg-white h-full flex flex-col justify-between">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle className="text-sm font-semibold text-slate-700">
            Transações Pendentes
          </CardTitle>
          <p
            className="text-xs text-slate-400 mt-0.5"
            title="Transações ativas não pagas com vencimento no passado"
          >
            Contas vencidas e recebimentos em atraso
          </p>
        </div>
        <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
          <ShieldAlert className="w-5 h-5" />
        </div>
      </CardHeader>
      <CardContent className="pt-2">
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-3xl font-extrabold text-emerald-950 tracking-tight">
            {loading ? '...' : safeCount}
          </div>
          {safeTotal > 0 && (
            <span className="text-xs font-semibold text-emerald-800">
              {loading ? '' : formatCurrency(safeTotal)}
            </span>
          )}
        </div>
        {/* Linha discreta para parcelas futuras agendadas */}
        {futureCount > 0 && (
          <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between font-normal">
            <span>Parcelas futuras agendadas:</span>
            <span className="text-slate-500 font-medium">
              {futureCount} ({formatCurrency(futureTotal)})
            </span>
          </div>
        )}

        <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
          <span>Vencidas aguardando pagamento</span>
          <Link
            to="/financeiro"
            className="font-medium text-emerald-800 hover:text-emerald-950 flex items-center gap-0.5"
          >
            Ir para financeiro <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}

function ChevronRight(props: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={props.className || 'w-4 h-4'}
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  )
}

export function PendingTransactionsDetailedList({
  pendingTransactions = [],
  formatCurrency,
  hasError = false,
}: Pick<PendingTransactionsWidgetProps, 'pendingTransactions' | 'formatCurrency' | 'hasError'>) {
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
        {safeList.length === 0 ? (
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
