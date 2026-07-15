import { useAuth } from '@/hooks/use-auth'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Calendar, FileText, CheckSquare, Clock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '@/services/api'
import { useRealtime } from '@/hooks/use-realtime'

export default function Index() {
  const { user } = useAuth()
  const [stats, setStats] = useState({ appointments: 0, docsExpiring: 0, pendingTasks: 0 })
  const [activity, setActivity] = useState<any[]>([])

  const loadStats = async () => {
    try {
      const appts = await api.getAppointments()
      const docs = await api.getDocuments()
      const tasks = await api.getTasks()

      const now = new Date()
      const docsExpiring = docs.filter((d) => {
        if (d.status !== 'ativo' || !d.expiry_date) return false
        const diff = (new Date(d.expiry_date).getTime() - now.getTime()) / (1000 * 3600 * 24)
        return diff >= 0 && diff <= 15
      }).length

      setStats({
        appointments: appts.filter(
          (a) => new Date(a.start_date).toDateString() === now.toDateString(),
        ).length,
        docsExpiring,
        pendingTasks: tasks.filter((t) => t.status === 'pendente').length,
      })

      const recent = [...appts, ...docs]
        .sort((a, b) => new Date(b.created).getTime() - new Date(a.created).getTime())
        .slice(0, 5)
      setActivity(recent)
    } catch {
      /* intentionally ignored */
    }
  }

  useEffect(() => {
    loadStats()
  }, [])
  useRealtime('appointments', loadStats)
  useRealtime('documents', loadStats)
  useRealtime('tasks', loadStats)

  return (
    <div className="space-y-8 animate-fade-in">
      <div>
        <h1 className="text-3xl font-bold text-slate-800">
          Olá, {user?.name?.split(' ')[0] || 'Usuário'}!
        </h1>
        <p className="text-slate-500 mt-1">Aqui está o resumo do seu dia.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="border-l-4 border-l-blue-600 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-600">Compromissos Hoje</CardTitle>
            <Calendar className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-slate-800">{stats.appointments}</div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-yellow-500 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-600">
              Docs. a Vencer (15 dias)
            </CardTitle>
            <FileText className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-slate-800">{stats.docsExpiring}</div>
          </CardContent>
        </Card>

        {user?.role !== 'client' && (
          <Card className="border-l-4 border-l-teal-600 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-600">
                Tarefas Pendentes
              </CardTitle>
              <CheckSquare className="h-4 w-4 text-teal-600" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-800">{stats.pendingTasks}</div>
            </CardContent>
          </Card>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <h2 className="text-xl font-semibold mb-4 text-slate-800 flex items-center gap-2">
          <Clock className="w-5 h-5 text-slate-400" /> Atividade Recente
        </h2>
        <div className="space-y-4">
          {activity.length === 0 ? (
            <p className="text-slate-500 text-sm">Nenhuma atividade recente.</p>
          ) : (
            activity.map((act) => (
              <div
                key={act.id}
                className="flex items-start gap-4 p-3 hover:bg-slate-50 rounded-lg transition-colors border border-transparent hover:border-slate-100"
              >
                <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  {act.collectionName === 'appointments' ? (
                    <Calendar size={18} />
                  ) : (
                    <FileText size={18} />
                  )}
                </div>
                <div>
                  <p className="font-medium text-slate-800 text-sm">{act.title || act.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {new Date(act.created).toLocaleString()}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
