import { useEffect, useState } from 'react'
import { api } from '@/services/api'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CheckSquare, Calendar, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { ClientChat } from '@/components/client-chat'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import { formatBRDate } from '@/lib/date-utils'
import { OFFICE_TIMEZONE } from '@/lib/timezone'

export default function Portal() {
  const { user } = useAuth()
  const [tasks, setTasks] = useState<any[]>([])
  const [appointments, setAppointments] = useState<any[]>([])
  const [documents, setDocuments] = useState<any[]>([])
  const [openAppt, setOpenAppt] = useState(false)
  const [openDoc, setOpenDoc] = useState(false)

  const [apptForm, setApptForm] = useState({ title: '', description: '', start: '' })
  const [docForm, setDocForm] = useState({ name: '', file: null as File | null })

  const loadData = () => {
    api.getTasks().then(setTasks)
    api.getAppointments().then(setAppointments)
    api.getDocuments().then(setDocuments)
  }

  useEffect(() => {
    loadData()
  }, [])
  useRealtime('tasks', loadData)
  useRealtime('appointments', loadData)
  useRealtime('documents', loadData)

  const saveAppt = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const start = new Date(apptForm.start)
      const end = new Date(start.getTime() + 60 * 60 * 1000)
      await api.createAppointment({
        title: apptForm.title,
        description: apptForm.description,
        start_date: start.toISOString(),
        end_date: end.toISOString(),
        status: 'agendado',
        client_id: user?.id,
        created_by: user?.id,
      })
      toast.success('Agendado com sucesso!')
      setOpenAppt(false)
      setApptForm({ title: '', description: '', start: '' })
      loadData()
    } catch {
      toast.error('Erro ao agendar')
    }
  }

  const saveDoc = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!docForm.file) return
    try {
      const fd = new FormData()
      fd.append('name', docForm.name)
      fd.append('file', docForm.file)
      fd.append('type', 'Geral')
      fd.append('status', 'ativo')
      if (user) fd.append('client_id', user.id)
      await api.createDocument(fd)
      toast.success('Documento enviado')
      setOpenDoc(false)
      setDocForm({ name: '', file: null })
      loadData()
    } catch {
      toast.error('Erro no upload')
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in relative pb-20">
      <h1 className="text-3xl font-bold text-slate-800">Meu Portal</h1>
      <Tabs defaultValue="tarefas" className="w-full">
        <TabsList className="bg-white border border-slate-200 h-auto p-1 mb-6 shadow-sm">
          <TabsTrigger
            value="tarefas"
            className="gap-2 py-2 px-6 data-[state=active]:bg-slate-50 data-[state=active]:text-slate-900 rounded-lg"
          >
            <CheckSquare size={16} /> Tarefas
          </TabsTrigger>
          <TabsTrigger
            value="agendamentos"
            className="gap-2 py-2 px-6 data-[state=active]:bg-slate-50 data-[state=active]:text-slate-900 rounded-lg"
          >
            <Calendar size={16} /> Agendamentos
          </TabsTrigger>
          <TabsTrigger
            value="documentos"
            className="gap-2 py-2 px-6 data-[state=active]:bg-slate-50 data-[state=active]:text-slate-900 rounded-lg"
          >
            <FileText size={16} /> Documentos
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tarefas" className="space-y-3 mt-0">
          {tasks.length === 0 && (
            <p className="text-slate-500 text-center py-8">Nenhuma tarefa no momento.</p>
          )}
          {tasks.map((task) => (
            <div
              key={task.id}
              className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex justify-between items-center transition-shadow hover:shadow-md"
            >
              <div>
                <h3 className="font-semibold text-slate-800 text-lg">{task.title}</h3>
                <p className="text-sm text-slate-500 mt-0.5">
                  Prazo: {task.due_date ? formatBRDate(task.due_date) : 'Sem prazo'}
                </p>
              </div>
              <Badge
                className={
                  task.status === 'concluido'
                    ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border-0'
                }
              >
                {task.status === 'concluido'
                  ? 'Concluído'
                  : task.status === 'em_progresso'
                    ? 'Em Progresso'
                    : 'A Fazer'}
              </Badge>
            </div>
          ))}
        </TabsContent>

        <TabsContent value="agendamentos" className="space-y-4 mt-0">
          <div className="flex justify-end">
            <Dialog open={openAppt} onOpenChange={setOpenAppt}>
              <DialogTrigger asChild>
                <Button className="bg-teal-600 hover:bg-teal-700 text-white shadow-sm">
                  + Novo Agendamento
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Agendar Horário</DialogTitle>
                </DialogHeader>
                <form onSubmit={saveAppt} className="space-y-4">
                  <div>
                    <Label>Assunto</Label>
                    <Input
                      required
                      value={apptForm.title}
                      onChange={(e) => setApptForm({ ...apptForm, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Descrição</Label>
                    <Textarea
                      value={apptForm.description}
                      onChange={(e) => setApptForm({ ...apptForm, description: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Data e Hora</Label>
                    <Input
                      type="datetime-local"
                      required
                      value={apptForm.start}
                      onChange={(e) => setApptForm({ ...apptForm, start: e.target.value })}
                    />
                  </div>
                  <Button type="submit" className="w-full bg-blue-900">
                    Salvar Agendamento
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
          {appointments.length === 0 && (
            <p className="text-slate-500 text-center py-8">Nenhum agendamento futuro.</p>
          )}
          <div className="grid gap-3">
            {appointments.map((app) => (
              <div
                key={app.id}
                className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex justify-between items-center transition-shadow hover:shadow-md"
              >
                <div>
                  <h3 className="font-semibold text-slate-800 text-lg">{app.title}</h3>
                  <p className="text-sm text-slate-500 mt-1">
                    {new Date(app.start_date).toLocaleString('pt-BR', {
                      timeZone: OFFICE_TIMEZONE,
                    })}{' '}
                    -{' '}
                    {new Date(app.end_date).toLocaleTimeString('pt-BR', {
                      timeZone: OFFICE_TIMEZONE,
                    })}
                  </p>
                </div>
                <div
                  className={`px-3 py-1 rounded-full text-xs font-medium capitalize ${app.status === 'agendado' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'}`}
                >
                  {app.status}
                </div>
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="documentos" className="space-y-4 mt-0">
          <div className="flex justify-end">
            <Dialog open={openDoc} onOpenChange={setOpenDoc}>
              <DialogTrigger asChild>
                <Button className="bg-blue-900 hover:bg-blue-800 text-white shadow-sm">
                  + Enviar Documento
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Enviar Documento</DialogTitle>
                </DialogHeader>
                <form onSubmit={saveDoc} className="space-y-4">
                  <div>
                    <Label>Nome do Documento</Label>
                    <Input
                      required
                      value={docForm.name}
                      onChange={(e) => setDocForm({ ...docForm, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Arquivo</Label>
                    <Input
                      type="file"
                      required
                      onChange={(e) =>
                        setDocForm({ ...docForm, file: e.target.files?.[0] || null })
                      }
                    />
                  </div>
                  <Button type="submit" className="w-full bg-blue-900">
                    Enviar
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
          {documents.length === 0 && (
            <p className="text-slate-500 text-center py-8">Nenhum documento encontrado.</p>
          )}
          <div className="grid gap-3">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex justify-between items-center transition-shadow hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-slate-100 rounded-lg flex items-center justify-center text-slate-500 shrink-0">
                    <FileText size={20} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-800">{doc.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Enviado em {new Date(doc.created).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <Badge variant="outline" className="bg-slate-50 font-medium capitalize">
                  {doc.status}
                </Badge>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>
      <ClientChat />
    </div>
  )
}
