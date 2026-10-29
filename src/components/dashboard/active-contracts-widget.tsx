import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { FileCheck2, ChevronRight, AlertCircle } from 'lucide-react'

interface ActiveContractsWidgetProps {
  loading: boolean
  count: number
  totalMonthly: number
  formatCurrency: (val: unknown) => string
  hasError?: boolean
}

export function ActiveContractsWidget({
  loading,
  count,
  totalMonthly,
  formatCurrency,
  hasError = false,
}: ActiveContractsWidgetProps) {
  if (hasError) {
    return (
      <Card className="border-l-4 border-l-blue-400 bg-white shadow-xs p-4 flex flex-col justify-between">
        <div className="flex items-center gap-2 text-blue-700 text-xs font-semibold">
          <AlertCircle className="w-4 h-4" />
          <span>Contratos Ativos (Indisponível temporariamente)</span>
        </div>
        <p className="text-[11px] text-slate-500 mt-2">
          Não foi possível calcular o valor consolidado da carteira no momento.
        </p>
        <div className="pt-3 mt-2 border-t border-slate-100">
          <Link to="/contratos" className="text-xs text-blue-700 hover:text-blue-900 font-medium">
            Acessar módulo Contratos &rarr;
          </Link>
        </div>
      </Card>
    )
  }

  const safeCount = typeof count === 'number' && !isNaN(count) ? Math.max(0, count) : 0
  const safeTotal =
    typeof totalMonthly === 'number' && !isNaN(totalMonthly) && isFinite(totalMonthly)
      ? totalMonthly
      : 0

  return (
    <Card className="border-l-4 border-l-blue-600 shadow-sm hover:shadow-md transition-shadow bg-white flex flex-col justify-between h-full">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
            <FileCheck2 className="w-4 h-4 text-blue-600" />
            Contratos Ativos
          </CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">Receita mensal equivalente calculada</p>
        </div>
        <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
          <FileCheck2 className="w-5 h-5" />
        </div>
      </CardHeader>
      <CardContent className="pt-1 space-y-3">
        <div>
          <div className="text-2xl font-black text-blue-950 tracking-tight">
            {loading ? '...' : `${safeCount} contratos`}
          </div>
          <p className="text-xs font-semibold text-blue-800 mt-0.5">
            {loading ? '...' : `${formatCurrency(safeTotal)} / mês`}
          </p>
        </div>

        <div className="p-2.5 rounded-lg bg-blue-50/60 border border-blue-100 text-xs text-slate-600 space-y-1">
          <div className="flex justify-between">
            <span>Receita mensal normalizada:</span>
            <strong className="text-blue-900">{formatCurrency(safeTotal)}</strong>
          </div>
          <p className="text-[11px] text-slate-500">
            Ponderada por planos mensais, trimestrais e anuais.
          </p>
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-500">Carteira de clientes</span>
          <Link
            to="/contratos"
            className="font-medium text-blue-700 hover:text-blue-900 flex items-center gap-0.5"
          >
            Gerenciar contratos <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}
