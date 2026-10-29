import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertCircle, ChevronRight } from 'lucide-react'

interface OverdueTasksWidgetProps {
  loading: boolean
  count: number
  hasError?: boolean
}

export function OverdueTasksWidget({ loading, count, hasError = false }: OverdueTasksWidgetProps) {
  if (hasError) {
    return (
      <Card className="border-l-4 border-l-amber-400 bg-white shadow-xs p-4 flex flex-col justify-between">
        <div className="flex items-center gap-2 text-amber-700 text-xs font-semibold">
          <AlertCircle className="w-4 h-4" />
          <span>Tarefas Vencidas (Indisponível temporariamente)</span>
        </div>
        <p className="text-[11px] text-slate-500 mt-2">
          Não foi possível verificar as tarefas pendentes no momento.
        </p>
        <div className="pt-3 mt-2 border-t border-slate-100">
          <Link to="/tarefas" className="text-xs text-amber-700 hover:text-amber-900 font-medium">
            Abrir Kanban de Tarefas &rarr;
          </Link>
        </div>
      </Card>
    )
  }

  const safeCount = typeof count === 'number' && !isNaN(count) ? Math.max(0, count) : 0

  return (
    <Card className="border-l-4 border-l-amber-600 shadow-sm hover:shadow-md transition-shadow bg-white flex flex-col justify-between h-full">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-amber-600" />
            Tarefas Vencidas
          </CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">Prazo expirado e pendentes</p>
        </div>
        <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
          <AlertCircle className="w-5 h-5" />
        </div>
      </CardHeader>
      <CardContent className="pt-1 space-y-3">
        <div>
          <div className="text-2xl font-black text-amber-950 tracking-tight">
            {loading ? '...' : safeCount}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {safeCount === 0
              ? 'Nenhuma tarefa em atraso. Tudo em dia!'
              : 'Requer atenção imediata da equipe.'}
          </p>
        </div>

        <div className="p-2.5 rounded-lg bg-amber-50/60 border border-amber-100 text-xs text-amber-900">
          {safeCount > 0 ? (
            <span>⚠️ Existem obrigações contábeis com prazo expirado.</span>
          ) : (
            <span>✅ Todas as obrigações e rotinas estão dentro do prazo.</span>
          )}
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-500">Quadro Kanban</span>
          <Link
            to="/tarefas"
            className="font-bold text-amber-800 hover:text-amber-950 flex items-center gap-0.5"
          >
            Abrir Kanban de Tarefas <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}
