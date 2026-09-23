import { useEffect, useState, useCallback } from 'react'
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
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { useRealtime } from '@/hooks/use-realtime'
import {
  Plus,
  Clock,
  Info,
  Calendar,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Lightbulb,
} from 'lucide-react'
import { Textarea } from '@/components/ui/textarea'
import { AppointmentContextDialog } from '@/components/agenda/appointment-context-dialog'
import { googleCalendarService, type GoogleCalendarStatus } from '@/services/google-calendar'
import { Link } from 'react-router-dom'

export default function Agenda() {
  const [appointments, setAppointments] = useState<any[]>([])
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ title: '', description: '', start: '', end: '' })
  const [conflictWarning, setConflictWarning] = useState<{
    conflict: any
    suggestedStart: string
    suggestedEnd: string
  } | null>(null)
  const [contextOpen, setContextOpen] = useState(false)
  const [contextAppointment, setContextAppointment] = useState<any>(null)

  // Google Calendar Integration State
  const [googleStatus, setGoogleStatus] = useState<GoogleCalendarStatus | null>(null)
  const [syncingGoogle, setSyncingGoogle] = useState(false)

  const loadAppointments = useCallback(async () => {
    try {
      const data = await api.getAppointments()
      setAppointments(data)
    } catch {
      toast.error('Erro ao carregar compromissos')
    }
  }, [])

  const loadGoogleStatus = useCallback(async () => {
    try {
      const st = await googleCalendarService.getStatus()
      setGoogleStatus(st)
    } catch {
      // Ignora erro se não autenticado
    }
  }, [])

  useEffect(() => {
    loadAppointments()
    loadGoogleStatus()
  }, [loadAppointments, loadGoogleStatus])

  useRealtime('appointments', loadAppointments)

  const handleSyncGoogle = async () => {
    try {
      setSyncingGoogle(true)
      const res = await googleCalendarService.syncNow()
      toast.success(res.message)
      loadAppointments()
      loadGoogleStatus()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao sincronizar com Google Calendar')
    } finally {
      setSyncingGoogle(false)
    }
  }

  const checkConflict = (newStartStr: string, newEndStr: string) => {
    if (!newStartStr || !newEndStr) return null
    const newStart = new Date(newStartStr).getTime()
    const newEnd = new Date(newEndStr).getTime()
    if (isNaN(newStart) || isNaN(newEnd) || newEnd <= newStart) return null

    // Overlap: newStart < existingEnd && newEnd > existingStart
    const activeAppts = appointments.filter((a) => a.status === 'agendado')
    for (const app of activeAppts) {
      const appStart = new Date(app.start_date).getTime()
      const appEnd = new Date(app.end_date).getTime()
      if (!isNaN(appStart) && !isNaN(appEnd)) {
        if (newStart < appEnd && newEnd > appStart) {
          // Found conflict — suggest slot immediately after this appointment
          const duration = newEnd - newStart
          const suggStart = new Date(appEnd + 15 * 60 * 1000) // 15 min buffer
          const suggEnd = new Date(suggStart.getTime() + duration)
          const toLocalInput = (d: Date) => {
            const pad = (n: number) => String(n).padStart(2, '0')
            return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
          }
          return {
            conflict: app,
            suggestedStart: toLocalInput(suggStart),
            suggestedEnd: toLocalInput(suggEnd),
          }
        }
      }
    }
    return null
  }

  const handleDateChange = (field: 'start' | 'end', val: string) => {
    const nextForm = { ...form, [field]: val }
    setForm(nextForm)
    if (nextForm.start && nextForm.end) {
      const found = checkConflict(nextForm.start, nextForm.end)
      setConflictWarning(found)
    } else {
      setConflictWarning(null)
    }
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.description.trim()) {
      toast.error('Qual a pauta da reunião? A pauta é obrigatória para agendar.', {
        duration: 4000,
      })
      return
    }

    const conflict = checkConflict(form.start, form.end)
    if (conflict) {
      setConflictWarning(conflict)
      toast.warning(
        `📌 Conflito de Horário! Sobreposição com "${conflict.conflict.title}". Verifique o aviso no formulário.`,
        { duration: 5000 },
      )
    }

    try {
      await api.createAppointment({
        title: form.title,
        description: form.description.trim(),
        start_date: new Date(form.start).toISOString(),
        end_date: new Date(form.end).toISOString(),
        status: 'agendado',
      })
      toast.success('Agendado com sucesso!')
      setOpen(false)
      setForm({ title: '', description: '', start: '', end: '' })
      setConflictWarning(null)
      loadAppointments()
    } catch {
      toast.error('Erro ao agendar')
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header com Status do Google Calendar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Agenda</h1>
            {googleStatus && (
              <Badge
                variant="outline"
                className={`text-xs gap-1.5 py-1 px-2.5 ${
                  googleStatus.status === 'conectado'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : googleStatus.status === 'expirado'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                {googleStatus.status === 'conectado' ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Google Calendar Conectado ({googleStatus.connected_email || 'Principal'})
                  </>
                ) : googleStatus.status === 'expirado' ? (
                  <>
                    <AlertCircle className="w-3 h-3 text-amber-600" />
                    Google Calendar: Reconexão Necessária
                  </>
                ) : (
                  <>Google Calendar Não Conectado</>
                )}
              </Badge>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Compromissos, reuniões e conciliações contábeis integrados à agenda e ao Ô Vila!.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {googleStatus?.status === 'conectado' ? (
            <Button
              variant="outline"
              size="sm"
              onClick={handleSyncGoogle}
              disabled={syncingGoogle}
              className="text-xs font-semibold"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${syncingGoogle ? 'animate-spin' : ''}`} />
              {syncingGoogle ? 'Sincronizando...' : 'Sincronizar Agora'}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              asChild
              className="text-xs font-semibold text-blue-800 border-blue-200 hover:bg-blue-50"
            >
              <Link to="/integracoes">
                <Calendar className="w-3.5 h-3.5 mr-1.5" />
                Conectar Google Calendar
              </Link>
            </Button>
          )}

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="bg-teal-600 hover:bg-teal-700 text-white shadow-sm text-xs font-semibold">
                <Plus className="w-4 h-4 mr-1" /> Novo Compromisso
              </Button>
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
                    placeholder="Ex: Reunião de Fechamento Contábil"
                  />
                </div>
                <div>
                  <Label>Início</Label>
                  <Input
                    type="datetime-local"
                    required
                    value={form.start}
                    onChange={(e) => handleDateChange('start', e.target.value)}
                  />
                </div>
                <div>
                  <Label>Fim</Label>
                  <Input
                    type="datetime-local"
                    required
                    value={form.end}
                    onChange={(e) => handleDateChange('end', e.target.value)}
                  />
                </div>

                {conflictWarning && (
                  <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg text-xs text-amber-900 space-y-2">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-800">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>📌 Conflito Detectado com "{conflictWarning.conflict.title}"</span>
                    </div>
                    <p>
                      Já existe outro compromisso agendado entre{' '}
                      <strong>
                        {new Date(conflictWarning.conflict.start_date).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </strong>{' '}
                      e{' '}
                      <strong>
                        {new Date(conflictWarning.conflict.end_date).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </strong>
                      .
                    </p>
                    <div className="flex items-center justify-between pt-1 border-t border-amber-200">
                      <span className="flex items-center gap-1 text-[11px] text-amber-800">
                        <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
                        Sugestão livre: {conflictWarning.suggestedStart.replace('T', ' ')}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-6 text-[10px] bg-amber-100 hover:bg-amber-200 border-amber-400 text-amber-900"
                        onClick={() => {
                          setForm({
                            ...form,
                            start: conflictWarning.suggestedStart,
                            end: conflictWarning.suggestedEnd,
                          })
                          setConflictWarning(null)
                          toast.info('Horário sugerido aplicado!')
                        }}
                      >
                        Aplicar sugestão
                      </Button>
                    </div>
                  </div>
                )}

                <div>
                  <Label className="flex items-center gap-1.5 font-semibold text-slate-800">
                    Pauta da Reunião *
                    <span className="text-[11px] text-slate-500 font-normal">(Obrigatória)</span>
                  </Label>
                  <Textarea
                    required
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Qual a pauta da reunião? Informe os tópicos a serem tratados, documentos necessários e objetivos..."
                    className="text-xs"
                  />
                </div>
                {googleStatus?.status === 'conectado' && (
                  <p className="text-[11px] text-emerald-700 bg-emerald-50 p-2 rounded border border-emerald-200 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Este compromisso será enviado automaticamente para sua agenda do Google.
                  </p>
                )}
                <Button type="submit" className="w-full bg-blue-900 hover:bg-blue-800">
                  Salvar
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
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
              <div className="flex items-center gap-2">
                <p className="font-semibold text-slate-800 group-hover:text-blue-900 transition-colors">
                  {app.title}
                </p>
                {app.google_event_id && (
                  <Badge
                    variant="outline"
                    className="text-[10px] bg-blue-50 text-blue-700 border-blue-200 gap-1 font-semibold"
                    title="Sincronizado diretamente com Google Calendar"
                  >
                    <Calendar className="w-3 h-3 text-blue-600" />
                    Google Calendar
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                {new Date(app.start_date).toLocaleString('pt-BR')} -{' '}
                {new Date(app.end_date).toLocaleTimeString('pt-BR')}
              </p>
            </div>
            <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
              {app.google_html_link && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs text-slate-500 hover:text-blue-800 h-8 px-2 flex items-center gap-1"
                  asChild
                >
                  <a href={app.google_html_link} target="_blank" rel="noreferrer">
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Abrir no Google</span>
                  </a>
                </Button>
              )}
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
                    : app.status === 'cancelado'
                      ? 'bg-rose-100 text-rose-800'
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
