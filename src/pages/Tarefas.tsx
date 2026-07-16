import { useEffect, useState } from 'react'
import { api } from '@/services/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { useRealtime } from '@/hooks/use-realtime'
import { WhatsAppButton } from '@/components/whatsapp-button'

export default function Tarefas() {
  const [tasks, setTasks] = useState<any[]>([])

  const load = () => api.getTasks().then(setTasks)
  useEffect(() => {
    load()
  }, [])
  useRealtime('tasks', load)

  const columns = ['pendente', 'em_progresso', 'concluido']

  const updateStatus = async (id: string, status: string) => {
    await api.updateTask(id, { status })
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <h1 className="text-3xl font-bold text-slate-800">Quadro de Tarefas</h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
        {columns.map((col) => (
          <div
            key={col}
            className="bg-slate-100 p-4 rounded-xl space-y-4 shadow-inner min-h-[300px]"
          >
            <h2 className="font-semibold text-slate-700 capitalize flex items-center justify-between">
              {col.replace('_', ' ')}
              <span className="bg-slate-200 text-slate-600 text-xs px-2 py-1 rounded-full">
                {tasks.filter((t) => t.status === col).length}
              </span>
            </h2>
            {tasks
              .filter((t) => t.status === col)
              .map((task) => (
                <Card
                  key={task.id}
                  className="shadow-sm border border-slate-200 hover:shadow-md transition-shadow"
                >
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-base text-slate-800">{task.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-0 space-y-4">
                    {task.description && (
                      <p className="text-sm text-slate-500">{task.description}</p>
                    )}
                    {task.expand?.assignee_id && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-500">
                          {task.expand.assignee_id.name || task.expand.assignee_id.email}
                        </span>
                        <WhatsAppButton client={task.expand.assignee_id} variant="icon" />
                      </div>
                    )}
                    <div className="flex justify-between items-center gap-2">
                      <Badge
                        variant="secondary"
                        className="text-[10px] bg-slate-100 text-slate-600"
                      >
                        {task.recurrence}
                      </Badge>
                      <Select value={task.status} onValueChange={(v) => updateStatus(task.id, v)}>
                        <SelectTrigger className="w-28 h-7 text-xs bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pendente">Pendente</SelectItem>
                          <SelectItem value="em_progresso">Progresso</SelectItem>
                          <SelectItem value="concluido">Concluído</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </CardContent>
                </Card>
              ))}
            {tasks.filter((t) => t.status === col).length === 0 && (
              <div className="text-sm text-slate-400 text-center py-4 border-2 border-dashed border-slate-200 rounded-lg">
                Nenhuma tarefa
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
