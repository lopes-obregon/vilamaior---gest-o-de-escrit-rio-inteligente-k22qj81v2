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
  Sparkles,
  User,
} from 'lucide-react'
import { Textarea } from '@/components/ui/textarea'
import { AppointmentContextDialog } from '@/components/agenda/appointment-context-dialog'
import { googleCalendarService, type GoogleCalendarStatus } from '@/services/google-calendar'
import { auditService } from '@/services/audit'
import { Link } from 'react-router-dom'
import {
  checkScheduleConflictWithBuffer,
  toLocalDateTimeInput,
  type FreeSlotSuggestion,
} from '@/lib/agenda-slots'
import pb from '@/lib/pocketbase/client'
import { OFFICE_TIMEZONE } from '@/lib/timezone'

// Agenda view with appointments and pauta support
export default function Agenda() {
  const [appointments, setAppointments] = useState<any[]>([])
  const [clients, setClients] = useState<any[]>([])
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    title: '',
    description: '',
    start: '',
    end: '',
    client_id: '',
  })
  const [conflictWarning, setConflictWarning] = useState<{
    conflict: any
    suggestions: FreeSlotSuggestion[]
  } | null>(null)
  const [generatingPauta, setGeneratingPauta] = useState(false)
  const [contextOpen, setContextOpen] = useState(false)
  const [contextAppointment, setContextAppointment] = useState<any>(null)

  // Google Calendar Integration State
  const [googleStatus, setGoogleStatus] = useState<GoogleCalendarStatus | null>(null)
  const [syncingGoogle, setSyncingGoogle] = useState(false)
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null)

  const handleConfirmAppointment = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      setStatusUpdatingId(id)
      await api.updateAppointment(id, { status: 'agendado' })
      toast.success('Compromisso confirmado pela equipe!')
      loadAppointments()
    } catch (err: any) {
      toast.error('Erro ao confirmar compromisso: ' + (err?.message || ''))
    } finally {
      setStatusUpdatingId(null)
    }
  }
  const loadAppointments = useCallback(async () => {
    try {
      const data = await api.getAppointments()
      setAppointments(Array.isArray(data) ? data : [])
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
    pb.collection('users')
      .getList(1, 100, { filter: 'role = "client"', sort: 'name' })
      .then((res) => setClients(res.items || []))
      .catch(() => {})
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
    try {
      const res = checkScheduleConflictWithBuffer(newStartStr, newEndStr, appointments || [])
      if (res?.hasConflict && res?.conflictingAppointment) {
        return {
          conflict: res.conflictingAppointment,
          suggestions: Array.isArray(res.suggestions) ? res.suggestions : [],
        }
      }
    } catch (err) {
      console.warn('Erro ao checar conflito de agenda:', err)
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

  // Gerar Pauta de Reunião com IA no modal do Novo Compromisso
  const handleGerarPautaForm = async () => {
    if (!form.client_id) {
      toast.warning('Selecione primeiro o cliente para a IA analisar o histórico.')
      return
    }

    setGeneratingPauta(true)
    try {
      const selClient = clients.find((c) => c.id === form.client_id)
      const res = await api.gerarPautaReuniaoIA({
        client_id: form.client_id,
        contact_name: selClient?.name,
        custom_topic: form.title || undefined,
      })

      if (res && res.success && res.pauta) {
        if (!form.title && res.pauta.titulo_sugerido) {
          setForm((prev) => ({ ...prev, title: res.pauta.titulo_sugerido }))
        }
        setForm((prev) => ({
          ...prev,
          description: res.pauta.texto_formatado || prev.description,
        }))
        toast.success(
          `Pauta gerada pelo Ô Vila! (${res.stats?.whatsapp_messages_analyzed ?? 0} msgs WhatsApp, ${res.stats?.pending_invoices_count ?? 0} faturas)`,
        )
      } else {
        toast.error(res?.error || 'Não foi possível gerar a pauta.')
      }
    } catch (err: any) {
      toast.error('Erro ao gerar pauta com IA: ' + (err?.message || 'Tente novamente'))
    } finally {
      setGeneratingPauta(false)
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

    const startDate = new Date(form.start)
    const endDate = new Date(form.end)
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      toast.error('Informe datas de início e término válidas.')
      return
    }
    if (endDate <= startDate) {
      toast.error('A hora de fim deve ser depois do início.')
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
      const payload: any = {
        title: form.title,
        description: form.description.trim(),
        pauta: form.description.trim(),
        start_date: startDate.toISOString(),
        end_date: endDate.toISOString(),
        status: 'agendado',
      }
      if (form.client_id) {
        payload.client_id = form.client_id
      }

      const created = await api.createAppointment(payload)

      // G2: Auditoria de criação de compromisso
      try {
        await auditService.logCustomAudit({
          collectionName: 'appointments',
          recordId: created?.id || '',
          action: 'create',
          details: `Compromisso agendado: "${form.title}" de ${startDate.toLocaleString('pt-BR', { timeZone: OFFICE_TIMEZONE })} a ${endDate.toLocaleString('pt-BR', { timeZone: OFFICE_TIMEZONE })}`,
          changes: payload,
        })
      } catch {
        /* intentionally ignored */
      }

      toast.success('Agendado com sucesso!')
      setOpen(false)
      setForm({ title: '', description: '', start: '', end: '', client_id: '' })
      setConflictWarning(null)
      loadAppointments()
    } catch (err) {
      // P10.2: causa real do servidor em vez de "Erro ao agendar" genérico
      toast.error(err instanceof Error && err.message ? err.message : 'Erro ao agendar')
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
                  <Label>Cliente Vinculado</Label>
                  <select
                    className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                    value={form.client_id}
                    onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                  >
                    <option value="">Selecione um cliente (opcional)...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.tax_id ? `(${c.tax_id})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label>Título</Label>
                  <Input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="Ex: Reunião de Fechamento Contábil"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                </div>

                {conflictWarning && (
                  <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg text-xs text-amber-900 space-y-2">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-800">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        📌 Conflito ou Folga Insuficiente (&lt; 15 min) com "
                        {conflictWarning.conflict.title}"
                      </span>
                    </div>
                    <p>
                      O horário colide com o compromisso existente ou viola a regra de buffer de 15
                      minutos antes e depois.
                    </p>
                    {conflictWarning.suggestions && conflictWarning.suggestions.length > 0 && (
                      <div className="pt-2 border-t border-amber-200">
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-900 mb-1.5">
                          <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
                          Próximos horários livres com buffer de 15 min nas extremidades:
                        </span>
                        <div className="grid grid-cols-1 gap-1">
                          {conflictWarning.suggestions.slice(0, 4).map((sugg, i) => (
                            <div
                              key={i}
                              className="flex items-center justify-between p-1.5 rounded bg-white border border-amber-200 text-[11px]"
                            >
                              <span className="capitalize text-slate-800">
                                <strong>{sugg.formattedDate}</strong>: {sugg.formattedTimeRange}
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-6 text-[10px] bg-amber-100 hover:bg-amber-200 border-amber-400 text-amber-900"
                                onClick={() => {
                                  setForm({
                                    ...form,
                                    start: sugg.startInput,
                                    end: sugg.endInput,
                                  })
                                  setConflictWarning(null)
                                  toast.info(
                                    `Horário aplicado: ${sugg.formattedDate} às ${sugg.formattedTimeRange}`,
                                  )
                                }}
                              >
                                Aplicar
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <Label className="flex items-center gap-1.5 font-semibold text-slate-800">
                      Pauta da Reunião *
                      <span className="text-[11px] text-slate-500 font-normal">(Obrigatória)</span>
                    </Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleGerarPautaForm}
                      disabled={generatingPauta || !form.client_id}
                      className="h-6 text-[11px] text-purple-700 hover:bg-purple-50 gap-1 px-1.5"
                      title={
                        !form.client_id
                          ? 'Selecione um cliente para gerar a pauta com IA'
                          : 'Gerar pauta estruturada a partir do histórico do WhatsApp, faturas e tarefas'
                      }
                    >
                      <Sparkles className={`w-3 h-3 ${generatingPauta ? 'animate-spin' : ''}`} />
                      {generatingPauta ? 'Gerando...' : 'Gerar com IA Ô Vila!'}
                    </Button>
                  </div>
                  <Textarea
                    required
                    rows={5}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Qual a pauta da reunião? Você pode digitar manualmente ou clicar em 'Gerar com IA Ô Vila!' acima para montar a partir do histórico do cliente..."
                    className="text-xs font-mono"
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
        {appointments && appointments.length > 0 ? (
          appointments.map((app, index) => {
            if (!app || typeof app !== 'object') return null

            const isWhatsApp =
              (typeof app.pauta_origem === 'string' &&
                app.pauta_origem.toLowerCase().includes('whatsapp')) ||
              (typeof app.description === 'string' &&
                app.description.toLowerCase().includes('whatsapp')) ||
              (typeof app.title === 'string' && app.title.toLowerCase().includes('whatsapp'))

            let startStr = 'Data a definir'
            let endStr = ''
            try {
              if (app.start_date) {
                const startDateObj = new Date(app.start_date)
                if (!isNaN(startDateObj.getTime())) {
                  startStr = startDateObj.toLocaleString('pt-BR', {
                    timeZone: 'America/Campo_Grande',
                  })
                }
              }
            } catch {
              startStr = 'Data a definir'
            }

            try {
              if (app.end_date) {
                const endDateObj = new Date(app.end_date)
                if (!isNaN(endDateObj.getTime())) {
                  endStr = endDateObj.toLocaleTimeString('pt-BR', {
                    timeZone: 'America/Campo_Grande',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                }
              }
            } catch {
              endStr = ''
            }

            const rawStatus = (app.status || 'agendado').toString().toLowerCase()
            const isPendente =
              rawStatus === 'pendente' ||
              rawStatus === 'aguardando confirmação' ||
              rawStatus === 'aguardando_confirmacao'
            const isCancelado = rawStatus === 'cancelado'

            const statusLabel = isPendente
              ? 'Pendente'
              : isCancelado
                ? 'Cancelado'
                : rawStatus === 'agendado'
                  ? 'Agendado'
                  : rawStatus || 'Agendado'

            const appKey = app.id || `app-${index}-${app.start_date || ''}`

            return (
              <div
                key={appKey}
                onClick={() => {
                  setContextAppointment(app)
                  setContextOpen(true)
                }}
                className="p-4 rounded-xl border border-slate-200 flex items-center justify-between hover:border-blue-200 hover:bg-blue-50/20 cursor-pointer transition-all group"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-slate-800 group-hover:text-blue-900 transition-colors">
                      {app.title || 'Compromisso sem título'}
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
                    {isWhatsApp && (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-emerald-50 text-emerald-800 border-emerald-300 gap-1 font-semibold"
                        title="Agendamento recebido e registrado pelo Agente de Atendimento WhatsApp"
                      >
                        WhatsApp / Ô Vila
                      </Badge>
                    )}
                    {isPendente && (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-amber-50 text-amber-800 border-amber-300 font-semibold animate-pulse"
                      >
                        Aguardando Confirmação
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    {startStr} {endStr ? `- ${endStr}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  {isPendente && app.id && (
                    <Button
                      size="sm"
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-2.5 font-semibold gap-1 shadow-xs"
                      onClick={(e) => handleConfirmAppointment(app.id, e)}
                      disabled={statusUpdatingId === app.id}
                      title="Confirmar reunião agendada pela IA via WhatsApp"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Confirmar Reunião
                    </Button>
                  )}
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
                      rawStatus === 'agendado'
                        ? 'bg-blue-100 text-blue-800'
                        : isPendente
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : isCancelado
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-green-100 text-green-800'
                    }`}
                  >
                    {statusLabel}
                  </div>
                </div>
              </div>
            )
          })
        ) : (
          <p className="text-slate-500 text-center py-8">Nenhum compromisso agendado.</p>
        )}
      </div>

      <AppointmentContextDialog
        open={contextOpen}
        onOpenChange={setContextOpen}
        appointment={contextAppointment}
        onAppointmentUpdated={(updated) => {
          setContextAppointment(updated)
          loadAppointments()
        }}
      />
    </div>
  )
}
