import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { TrendingUp, ChevronRight, AlertCircle } from 'lucide-react'

interface MrrWidgetProps {
  loading: boolean
  mrr: number
  activeContractsCount: number
  formatCurrency: (val: unknown) => string
  hasError?: boolean
}

export function MrrWidget({
  loading,
  mrr,
  activeContractsCount,
  formatCurrency,
  hasError = false,
}: MrrWidgetProps) {
  if (hasError) {
    return (
      <Card className="border-l-4 border-l-blue-400 bg-white shadow-xs p-4 flex flex-col justify-between h-full">
        <div className="flex items-center gap-2 text-blue-700 text-xs font-semibold">
          <AlertCircle className="w-4 h-4" />
          <span>Receita Recorrente (Indisponível temporariamente)</span>
        </div>
        <p className="text-[11px] text-slate-500 mt-2">
          Não foi possível calcular o MRR no momento.
        </p>
      </Card>
    )
  }

  const safeMrr = typeof mrr === 'number' && !isNaN(mrr) && isFinite(mrr) ? mrr : 0
  const safeCount =
    typeof activeContractsCount === 'number' && !isNaN(activeContractsCount)
      ? Math.max(0, activeContractsCount)
      : 0

  return (
    <Card className="border-l-4 border-l-blue-900 shadow-sm hover:shadow-md transition-shadow bg-white h-full">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle className="text-sm font-semibold text-slate-700">
            Receita Recorrente (MRR)
          </CardTitle>
          <p className="text-xs text-slate-400 mt-0.5">
            Calculada por periodicidade (mês / tri / ano)
          </p>
        </div>
        <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
          <TrendingUp className="w-5 h-5" />
        </div>
      </CardHeader>
      <CardContent className="pt-2">
        <div className="text-3xl font-extrabold text-blue-950 tracking-tight">
          {loading ? '...' : formatCurrency(safeMrr)}
        </div>
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
          <span>{safeCount} contratos ativos</span>
          <Link
            to="/contratos"
            className="font-medium text-blue-800 hover:text-blue-950 flex items-center gap-0.5"
          >
            Ver contratos <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}
