import { Link } from 'react-router-dom'
import { Calendar, CheckSquare, ChevronRight, AlertCircle } from 'lucide-react'

interface QuickStatusStripProps {
  todayAppointmentsCount: number
  pendingTasksCount: number
  loading?: boolean
  hasErrorAppts?: boolean
  hasErrorTasks?: boolean
}

export function QuickStatusStrip({
  todayAppointmentsCount,
  pendingTasksCount,
  loading = false,
  hasErrorAppts = false,
  hasErrorTasks = false,
}: QuickStatusStripProps) {
  const safeAppts =
    typeof todayAppointmentsCount === 'number' && !isNaN(todayAppointmentsCount)
      ? Math.max(0, todayAppointmentsCount)
      : 0
  const safeTasks =
    typeof pendingTasksCount === 'number' && !isNaN(pendingTasksCount)
      ? Math.max(0, pendingTasksCount)
      : 0

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {/* Card Compromissos de Hoje */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
            {hasErrorAppts ? (
              <AlertCircle className="w-5 h-5 text-rose-500" />
            ) : (
              <Calendar className="w-5 h-5" />
            )}
          </div>
          <div>
            <p className="text-xs text-slate-500">Compromissos para hoje</p>
            <p
              className={`text-lg font-bold ${
                loading || hasErrorAppts
                  ? 'text-slate-400 animate-pulse text-base font-semibold'
                  : 'text-slate-800'
              }`}
            >
              {hasErrorAppts ? '—' : loading ? 'Carregando…' : safeAppts}
            </p>
          </div>
        </div>
        <Link
          to="/agenda"
          className="text-xs text-blue-700 hover:text-blue-900 font-medium flex items-center gap-1"
        >
          Ver agenda <ChevronRight className="w-3 h-3" />
        </Link>
      </div>

      {/* Card Tarefas em Aberto */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
            {hasErrorTasks ? (
              <AlertCircle className="w-5 h-5 text-rose-500" />
            ) : (
              <CheckSquare className="w-5 h-5" />
            )}
          </div>
          <div>
            <p className="text-xs text-slate-500">Tarefas em aberto</p>
            <p
              className={`text-lg font-bold ${
                loading || hasErrorTasks
                  ? 'text-slate-400 animate-pulse text-base font-semibold'
                  : 'text-slate-800'
              }`}
            >
              {hasErrorTasks ? '—' : loading ? 'Carregando…' : safeTasks}
            </p>
          </div>
        </div>
        <Link
          to="/tarefas"
          className="text-xs text-teal-700 hover:text-teal-900 font-medium flex items-center gap-1"
        >
          Abrir Kanban <ChevronRight className="w-3 h-3" />
        </Link>
      </div>
    </div>
  )
}
