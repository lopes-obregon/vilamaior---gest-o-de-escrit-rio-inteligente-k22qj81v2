import { Clock, Calendar, FileText, AlertCircle } from 'lucide-react'
import { formatBRDateTime } from '@/lib/date-utils'

interface RecentActivityWidgetProps {
  recentActivity: any[]
  hasError?: boolean
}

export function RecentActivityWidget({
  recentActivity = [],
  hasError = false,
}: RecentActivityWidgetProps) {
  if (hasError) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-2">
        <div className="flex items-center gap-2 text-slate-700 text-xs font-semibold">
          <AlertCircle className="w-4 h-4 text-rose-500" />
          <span>Atividade Recente (Indisponível temporariamente)</span>
        </div>
        <p className="text-xs text-slate-400">
          Não foi possível sincronizar o histórico de atividades recentes.
        </p>
      </div>
    )
  }

  const safeActivity = Array.isArray(recentActivity) ? recentActivity.filter(Boolean) : []

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
      <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
        <Clock className="w-4 h-4 text-slate-400" /> Atividade Recente do Escritório
      </h2>
      <div className="space-y-3">
        {safeActivity.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">Nenhuma atividade recente.</p>
        ) : (
          safeActivity.map((act) => {
            const title = act?.title || 'Atividade'
            const createdFormatted = act?.created ? formatBRDateTime(act.created) : '-'
            const isAppointment = act?.type === 'appointment'

            return (
              <div
                key={act?.id || Math.random().toString()}
                className="flex items-center justify-between p-2.5 rounded-lg hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-100"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    {isAppointment ? (
                      <Calendar className="w-4 h-4" />
                    ) : (
                      <FileText className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <p
                      className="text-sm font-medium text-slate-800 truncate max-w-sm sm:max-w-md"
                      title={title}
                    >
                      {title}
                    </p>
                    <p className="text-xs text-slate-400">{createdFormatted}</p>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
