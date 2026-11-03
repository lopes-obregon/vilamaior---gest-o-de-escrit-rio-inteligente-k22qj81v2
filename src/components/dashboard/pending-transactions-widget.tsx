import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  ShieldAlert,
  Clock,
  ArrowDownLeft,
  ArrowUpRight,
  AlertCircle,
  ChevronRight as LucideChevronRight,
} from 'lucide-react'
import { formatBRDate } from '@/lib/date-utils'
import { PendingTransactionsModal, type PendingModalMode } from './pending-transactions-modal'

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
  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<PendingModalMode>('overdue')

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
  const safeFutureCount =
    typeof futureCount === 'number' && !isNaN(futureCount) ? Math.max(0, futureCount) : 0
  const safeFutureTotal =
    typeof futureTotal === 'number' && !isNaN(futureTotal) && isFinite(futureTotal)
      ? futureTotal
      : 0

  const handleOpenOverdue = () => {
    setModalMode('overdue')
    setModalOpen(true)
  }

  const handleOpenFuture = () => {
    setModalMode('future')
    setModalOpen(true)
  }

  return (
    <>
      <Card className="border-l-4 border-l-emerald-600 shadow-sm hover:shadow-md transition-shadow bg-white h-full flex flex-col justify-between">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div>
            <CardTitle className="text-sm font-semibold text-slate-700">Contas Pendentes</CardTitle>
            <p className="text-xs text-slate-400 mt-0.5">
              Vencidas e parcelas futuras — contagem do momento
            </p>
          </div>
          <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </CardHeader>
        <CardContent className="pt-2">
          <div className="space-y-2">
            {/* Bloco 1: Contas Vencidas (clicável) */}
            <div
              role="button"
              tabIndex={0}
              onClick={handleOpenOverdue}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  handleOpenOverdue()
                }
              }}
              title="Clique para conferir a listagem de contas vencidas"
              className="group relative rounded-lg border border-rose-100 bg-rose-50/50 hover:bg-rose-100/60 hover:border-rose-300 px-3 py-2 cursor-pointer transition-all focus:outline-none focus:ring-2 focus:ring-rose-400"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-rose-800 leading-tight flex items-center gap-1">
                  Qtd. Contas Vencidas
                  <LucideChevronRight className="w-3 h-3 text-rose-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                </span>
                <span className="text-lg font-extrabold text-rose-900 shrink-0 leading-none">
                  {loading ? '…' : safeCount}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="text-[11px] font-medium text-rose-700 leading-tight">
                  Valor Total Vencido
                </span>
                <span className="text-sm font-bold text-rose-900 shrink-0 leading-none">
                  {loading ? '…' : formatCurrency(safeTotal)}
                </span>
              </div>
            </div>

            {/* Bloco 2: Parcelas Futuras (clicável) */}
            <div
              role="button"
              tabIndex={0}
              onClick={handleOpenFuture}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  handleOpenFuture()
                }
              }}
              title="Clique para conferir a listagem de parcelas futuras"
              className="group relative rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100/80 hover:border-slate-300 px-3 py-2 cursor-pointer transition-all focus:outline-none focus:ring-2 focus:ring-slate-400"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-600 leading-tight flex items-center gap-1">
                  Qtd. Parcelas Futuras
                  <LucideChevronRight className="w-3 h-3 text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                </span>
                <span className="text-lg font-extrabold text-slate-800 shrink-0 leading-none">
                  {loading ? '…' : safeFutureCount}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="text-[11px] font-medium text-slate-500 leading-tight">
                  Valor Total Futuro
                </span>
                <span className="text-sm font-bold text-slate-800 shrink-0 leading-none">
                  {loading ? '…' : formatCurrency(safeFutureTotal)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
            <span>Clique nos blocos para conferir</span>
            <Link
              to="/financeiro?tab=movimentacoes&status=pendente&tipo=saida&conta=pj"
              className="font-medium text-emerald-800 hover:text-emerald-950 flex items-center gap-0.5"
            >
              Ir para financeiro <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </CardContent>
      </Card>

      <PendingTransactionsModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        mode={modalMode}
        initialCount={modalMode === 'overdue' ? safeCount : safeFutureCount}
        initialTotal={modalMode === 'overdue' ? safeTotal : safeFutureTotal}
        formatCurrency={formatCurrency}
      />
    </>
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
