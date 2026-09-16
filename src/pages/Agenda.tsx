import { useEffect, useState } from 'react'
import { api } from '@/services/api'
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
import { toast } from 'sonner'
import { useRealtime } from '@/hooks/use-realtime'
import { Plus, Clock, Info } from 'lucide-react'
import { AppointmentContextDialog } from '@/components/agenda/appointment-context-dialog'

export default function Agenda() {
  const [appointments, setAppointments] = useState<any[]>([])
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ title: '', start: '', end: '' })
  const [contextOpen, setContextOpen] = useState(false)
  const [contextAppointment, setContextAppointment] = useState<any>(null)

  const load = () => api.getAppointments().then(setAppointments)
  useEffect(() => {
    load()
  }, [])
  useRealtime('appointments', load)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await api.createAppointment({
        title: form.title,
        start_date: new Date(form.start).toISOString(),
        end_date: new Date(form.end).toISOString(),
        status: 'agendado',
      })
      toast.success('Agendado com sucesso!')
      setOpen(false)
      load()
    } catch {
      toast.error('Erro ao agendar')
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-slate-800">Agenda</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="bg-teal-600 hover:bg-teal-700 text-white shadow-sm">+ Novo</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Novo Compromisso</DialogTitle>
            </DialogHeader>
            <form onSubmit={save} className="space-y-4">
              <div>
                <Label>Título</Label>
                <Input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <div>
                <Label>Início</Label>
                <Input
                  type="datetime-local"
                  required
                  value={form.start}
                  onChange={(e) => setForm({ ...form, start: e.target.value })}
                />
              </div>
              <div>
                <Label>Fim</Label>
                <Input
                  type="datetime-local"
                  required
                  value={form.end}
                  onChange={(e) => setForm({ ...form, end: e.target.value })}
                />
              </div>
              <Button type="submit" className="w-full bg-blue-900 hover:bg-blue-800">
                Salvar
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4">
        {appointments.map((app) => (
          <div
            key={app.id}
            onClick={() => {
              setContextAppointment(app)
              setContextOpen(true)
            }}
            className="p-4 rounded-xl border border-slate-200 flex items-center justify-between hover:border-blue-200 hover:bg-blue-50/20 cursor-pointer transition-all group"
          >
            <div>
              <p className="font-semibold text-slate-800 group-hover:text-blue-900 transition-colors">
                {app.title}
              </p>
              <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                {new Date(app.start_date).toLocaleString('pt-BR')} -{' '}
                {new Date(app.end_date).toLocaleTimeString('pt-BR')}
              </p>
            </div>
            <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
              <Button
                size="sm"
                variant="ghost"
                className="text-xs text-blue-700 hover:text-blue-900 h-8 px-2 flex items-center gap-1"
                onClick={() => {
                  setContextAppointment(app)
                  setContextOpen(true)
                }}
              >
                <Info className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ver Contexto</span>
              </Button>
              <div
                className={`px-3 py-1 rounded-full text-xs font-medium capitalize ${
                  app.status === 'agendado'
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-green-100 text-green-800'
                }`}
              >
                {app.status}
              </div>
            </div>
          </div>
        ))}{' '}
        {appointments.length === 0 && (
          <p className="text-slate-500 text-center py-8">Nenhum compromisso agendado.</p>
        )}
      </div>

      <AppointmentContextDialog
        open={contextOpen}
        onOpenChange={setContextOpen}
        appointment={contextAppointment}
      />
    </div>
  )
}
