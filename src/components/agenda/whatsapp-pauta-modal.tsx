import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import {
  Calendar,
  Sparkles,
  Clock,
  User,
  AlertTriangle,
  Lightbulb,
  CheckCircle2,
  FileText,
  Plus,
  Trash2,
  Info,
  ShieldCheck,
  Loader2,
  Send,
} from 'lucide-react'
import { api } from '@/services/api'
import {
  checkScheduleConflictWithBuffer,
  findFreeSlotSuggestions,
  toLocalDateTimeInput,
  type FreeSlotSuggestion,
} from '@/lib/agenda-slots'

export interface PautaItem {
  numero: number
  topico: string
  descricao: string
  origem: string
  contexto_origem: string
}

interface WhatsAppPautaModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  clientName: string
  clientId?: string
  phone?: string
  lastMessage?: string
  onAppointmentCreated?: (appointment: any) => void
  onSendToChat?: (text: string) => void
}

export function WhatsAppPautaModal({
  open,
  onOpenChange,
  clientName,
  clientId,
  phone,
  lastMessage,
  onAppointmentCreated,
  onSendToChat,
}: WhatsAppPautaModalProps) {
  const [loadingIA, setLoadingIA] = useState(false)
  const [saving, setSaving] = useState(false)
  const [customTopic, setCustomTopic] = useState('')
  const [appointments, setAppointments] = useState<any[]>([])

  // Formulário do compromisso
  const [title, setTitle] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  // Itens da pauta gerados e editáveis
  const [objetivoGeral, setObjetivoGeral] = useState('')
  const [pautaItens, setPautaItens] = useState<PautaItem[]>([])
  const [pontosAtencaoFiscal, setPontosAtencaoFiscal] = useState('')
  const [stats, setStats] = useState<{
    whatsapp_messages_analyzed: number
    pending_invoices_count: number
    pending_tasks_count: number
  } | null>(null)

  // Controle de conflito e sugestões de horários com buffer de 15 min
  const [conflictResult, setConflictResult] = useState<{
    hasConflict: boolean
    conflictingAppointment: any
    suggestions: FreeSlotSuggestion[]
  }>({ hasConflict: false, conflictingAppointment: null, suggestions: [] })

  // Inicializar datas padrão (próximo dia útil às 10:00) ao abrir
  useEffect(() => {
    if (open) {
      const now = new Date()
      // Sugerir dia seguinte útil às 10:00
      const nextDay = new Date(now)
      nextDay.setDate(now.getDate() + 1)
      if (nextDay.getDay() === 0) nextDay.setDate(nextDay.getDate() + 1) // se domingo -> segunda
      if (nextDay.getDay() === 6) nextDay.setDate(nextDay.getDate() + 2) // se sábado -> segunda
      nextDay.setHours(10, 0, 0, 0)

      const nextEnd = new Date(nextDay.getTime() + 60 * 60 * 1000)

      setStartDate(toLocalDateTimeInput(nextDay))
      setEndDate(toLocalDateTimeInput(nextEnd))
      setTitle(`Reunião de Alinhamento - ${clientName || 'Cliente'}`)

      // Carregar compromissos para checagem de conflitos
      api
        .getAppointments()
        .then((data) => setAppointments(data || []))
        .catch(() => {})

      // Disparar geração automática da pauta pela IA logo ao abrir se não estiver preenchida
      handleGerarPauta(nextDay, nextEnd)
    }
  }, [open, clientId, phone, clientName])

  // Recalcular conflito ao alterar datas
  useEffect(() => {
    if (startDate && endDate && appointments.length > 0) {
      const res = checkScheduleConflictWithBuffer(startDate, endDate, appointments)
      setConflictResult(res)
    } else {
      setConflictResult({ hasConflict: false, conflictingAppointment: null, suggestions: [] })
    }
  }, [startDate, endDate, appointments])

  const handleGerarPauta = async (sDate?: Date, eDate?: Date) => {
    setLoadingIA(true)
    try {
      const res = await api.gerarPautaReuniaoIA({
        client_id: clientId,
        phone: phone,
        contact_name: clientName,
        custom_topic: customTopic || undefined,
      })

      if (res && res.success && res.pauta) {
        if (res.pauta.titulo_sugerido && !title) {
          setTitle(res.pauta.titulo_sugerido)
        }
        setObjetivoGeral(res.pauta.objetivo_geral || '')
        setPautaItens(res.pauta.itens || [])
        setPontosAtencaoFiscal(res.pauta.pontos_atencao_fiscal || '')
        setStats(res.stats || null)
        toast.success('Pauta gerada com sucesso pela IA a partir do histórico!')
      } else {
        toast.error(res?.error || 'Não foi possível gerar a pauta automaticamente.')
      }
    } catch (err: any) {
      console.warn('Erro ao gerar pauta:', err)
      toast.error('Erro na chamada da IA: ' + (err?.message || 'Tente novamente'))
    } finally {
      setLoadingIA(false)
    }
  }

  // Manipulação de itens da pauta (edição pelo usuário)
  const handleItemChange = (index: number, field: keyof PautaItem, value: any) => {
    setPautaItens((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], [field]: value }
      return next
    })
  }

  const handleAddItem = () => {
    setPautaItens((prev) => [
      ...prev,
      {
        numero: prev.length + 1,
        topico: 'Novo Tópico da Reunião',
        descricao: 'Detalhes a serem tratados com o cliente.',
        origem: 'Manual',
        contexto_origem: 'Adicionado manualmente pelo escritório.',
      },
    ])
  }

  const handleRemoveItem = (index: number) => {
    setPautaItens((prev) => {
      const next = prev.filter((_, i) => i !== index)
      return next.map((it, idx) => ({ ...it, numero: idx + 1 }))
    })
  }

  // Montar texto estruturado final da pauta
  const buildPautaTextoFinal = () => {
    const lines: string[] = []
    lines.push(`📋 PAUTA DA REUNIÃO: ${title || 'Alinhamento com ' + clientName}`)
    if (objetivoGeral) {
      lines.push(`🎯 Objetivo: ${objetivoGeral}\n`)
    }
    lines.push('ITENS DA PAUTA:')
    pautaItens.forEach((it, idx) => {
      lines.push(`${idx + 1}. ${it.topico}`)
      if (it.descricao) lines.push(`   • O que será tratado: ${it.descricao}`)
      if (it.contexto_origem) {
        lines.push(`   • Contexto de Origem: [${it.origem || 'Histórico'}] ${it.contexto_origem}`)
      }
      lines.push('')
    })
    if (pontosAtencaoFiscal) {
      lines.push(`⚠️ ATENÇÃO FISCAL / GOVERNANÇA: ${pontosAtencaoFiscal}`)
      lines.push(
        '(Nota: Todos os cálculos e atos fiscais dependem de conferência humana do contador responsável).',
      )
    }
    return lines.join('\n')
  }

  // Aplicar sugestão de horário livre com buffer
  const handleApplySuggestion = (sugg: FreeSlotSuggestion) => {
    setStartDate(sugg.startInput)
    setEndDate(sugg.endInput)
    setConflictResult({ hasConflict: false, conflictingAppointment: null, suggestions: [] })
    toast.info(
      `Horário com buffer de 15 min aplicado: ${sugg.formattedDate} às ${sugg.formattedTimeRange}`,
    )
  }

  // Salvar compromisso na agenda com a pauta estruturada
  const handleSalvarCompromisso = async () => {
    if (!title.trim()) {
      toast.error('Informe o título do compromisso.')
      return
    }
    if (!startDate || !endDate) {
      toast.error('Defina a data e o horário da reunião.')
      return
    }

    const textoPauta = buildPautaTextoFinal()

    setSaving(true)
    try {
      const payload: any = {
        title: title.trim(),
        description: textoPauta,
        start_date: new Date(startDate).toISOString(),
        end_date: new Date(endDate).toISOString(),
        status: 'agendado',
        pauta: textoPauta,
        pauta_gerada_ia: true,
        pauta_origem: `WhatsApp (${stats?.whatsapp_messages_analyzed ?? 0} msgs), ${stats?.pending_invoices_count ?? 0} faturas, ${stats?.pending_tasks_count ?? 0} tarefas`,
        pauta_itens: pautaItens,
      }
      if (clientId) {
        payload.client_id = clientId
      }

      const created = await api.createAppointment(payload)
      toast.success('Compromisso agendado com sucesso com a pauta da IA!')
      onAppointmentCreated?.(created)
      onOpenChange(false)
    } catch (err: any) {
      console.error('Erro ao salvar compromisso:', err)
      toast.error('Erro ao salvar compromisso na agenda.')
    } finally {
      setSaving(false)
    }
  }

  // Enviar a pauta estruturada diretamente na conversa do WhatsApp
  const handleEnviarPautaWhatsApp = () => {
    const texto = buildPautaTextoFinal()
    onSendToChat?.(texto)
    toast.success('Pauta enviada para o campo de resposta do WhatsApp! Revise e clique em enviar.')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-purple-100 text-purple-800 rounded-lg">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  Pauta Automática de Reunião (IA Ô Vila!)
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Gerada proativamente a partir do histórico do WhatsApp, faturas em aberto e
                  tarefas do Kanban de <strong className="text-slate-700">{clientName}</strong>.
                </DialogDescription>
              </div>
            </div>

            <Badge
              variant="outline"
              className="text-xs bg-purple-50 text-purple-700 border-purple-200 gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
              Validação Humana Obrigatória
            </Badge>
          </div>
        </DialogHeader>

        {/* Resumo das fontes analisadas */}
        {stats && (
          <div className="grid grid-cols-3 gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs">
            <div className="text-center">
              <span className="text-slate-400 block text-[10px]">WhatsApp Analisado</span>
              <strong className="text-slate-700">{stats.whatsapp_messages_analyzed} msgs</strong>
            </div>
            <div className="text-center border-x border-slate-200">
              <span className="text-slate-400 block text-[10px]">Faturas Pendentes</span>
              <strong
                className={stats.pending_invoices_count > 0 ? 'text-amber-600' : 'text-emerald-600'}
              >
                {stats.pending_invoices_count} abertas
              </strong>
            </div>
            <div className="text-center">
              <span className="text-slate-400 block text-[10px]">Tarefas no Kanban</span>
              <strong className="text-slate-700">{stats.pending_tasks_count} pendentes</strong>
            </div>
          </div>
        )}

        {/* Alerta de Conflito de Horário com Sugestões de Buffer de 15 min */}
        {conflictResult.hasConflict && (
          <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl space-y-2.5 animate-fadeIn">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-semibold text-amber-900">
                  Conflito ou Buffer Insuficiente de 15 min Detectado!
                </p>
                <p className="text-amber-800 mt-0.5">
                  O horário escolhido colide com "{conflictResult.conflictingAppointment?.title}" ou
                  não respeita a folga obrigatória de 15 minutos antes e depois.
                </p>
              </div>
            </div>

            {conflictResult.suggestions.length > 0 && (
              <div className="pt-2 border-t border-amber-200/80">
                <span className="text-[11px] font-semibold text-amber-900 flex items-center gap-1 mb-1.5">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
                  Próximos horários livres com folga de 15 min garantida:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {conflictResult.suggestions.map((sugg, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleApplySuggestion(sugg)}
                      className="flex items-center justify-between p-2 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-left text-xs text-amber-950 transition-colors shadow-2xs group"
                    >
                      <div>
                        <span className="font-medium capitalize">{sugg.formattedDate}</span>
                        <span className="text-[11px] text-slate-500 block">
                          {sugg.formattedTimeRange}
                        </span>
                      </div>
                      <Badge className="text-[10px] bg-amber-200/70 text-amber-900 hover:bg-amber-300 border-amber-400 group-hover:bg-amber-500 group-hover:text-white">
                        Aplicar
                      </Badge>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Campos do Compromisso */}
        <div className="space-y-3 border-b border-slate-200 pb-4">
          <div>
            <Label className="text-xs font-semibold text-slate-700">Título do Compromisso</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Reunião de Alinhamento - Nome do Cliente"
              className="text-xs h-9 mt-1"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" /> Início da Reunião
              </Label>
              <Input
                type="datetime-local"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="text-xs h-9 mt-1"
              />
            </div>
            <div>
              <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" /> Fim da Reunião
              </Label>
              <Input
                type="datetime-local"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="text-xs h-9 mt-1"
              />
            </div>
          </div>
        </div>

        {/* Regeneração com Tópico Customizado */}
        <div className="flex gap-2 items-end pt-1">
          <div className="flex-1">
            <Label className="text-[11px] font-medium text-slate-600">
              Personalizar foco da pauta (opcional)
            </Label>
            <Input
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="Ex: Focar no vencimento do DAS e na entrega do ITR..."
              className="text-xs h-8 mt-1"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleGerarPauta()}
            disabled={loadingIA}
            className="text-xs h-8 gap-1.5 border-purple-300 text-purple-800 hover:bg-purple-50 shrink-0"
          >
            <Sparkles
              className={`w-3.5 h-3.5 text-purple-600 ${loadingIA ? 'animate-spin' : ''}`}
            />
            {loadingIA ? 'Gerando...' : 'Regenerar com IA'}
          </Button>
        </div>

        {/* Objetivo Geral */}
        {objetivoGeral && (
          <div className="p-2.5 bg-purple-50/60 rounded-lg border border-purple-200 text-xs text-purple-950">
            <span className="font-semibold block text-[11px] text-purple-800 uppercase tracking-wider mb-0.5">
              Objetivo da Reunião:
            </span>
            <Input
              value={objetivoGeral}
              onChange={(e) => setObjetivoGeral(e.target.value)}
              className="text-xs h-8 bg-white border-purple-200 text-purple-950"
            />
          </div>
        )}

        {/* Itens Estruturados da Pauta (Editáveis) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              Itens Estruturados da Pauta ({pautaItens.length})
            </h4>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleAddItem}
              className="h-7 text-xs text-blue-700 hover:text-blue-900 gap-1"
            >
              <Plus className="w-3 h-3" /> Adicionar Tópico
            </Button>
          </div>

          {loadingIA ? (
            <div className="py-8 text-center text-slate-500 space-y-2 bg-slate-50 rounded-lg border border-slate-100">
              <Loader2 className="w-6 h-6 animate-spin text-purple-600 mx-auto" />
              <p className="text-xs font-medium">
                O Agente Ô Vila! está consultando o histórico completo...
              </p>
              <p className="text-[11px] text-slate-400">
                Cruzando mensagens do WhatsApp, faturas abertas e pendências do Kanban.
              </p>
            </div>
          ) : pautaItens.length === 0 ? (
            <div className="py-6 text-center text-slate-400 text-xs border border-dashed rounded-lg">
              Nenhum item gerado. Clique em "Regenerar com IA" para formular a pauta.
            </div>
          ) : (
            <div className="space-y-2">
              {pautaItens.map((item, index) => (
                <div
                  key={index}
                  className="p-3 bg-white rounded-lg border border-slate-200 hover:border-blue-200 transition-colors space-y-2 text-xs shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1">
                      <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-800 font-bold flex items-center justify-center text-[11px] shrink-0">
                        {item.numero || index + 1}
                      </span>
                      <Input
                        value={item.topico}
                        onChange={(e) => handleItemChange(index, 'topico', e.target.value)}
                        placeholder="Título do tópico"
                        className="text-xs h-7 font-semibold text-slate-900"
                      />
                    </div>
                    <Badge
                      variant="outline"
                      className={`text-[10px] shrink-0 capitalize ${
                        item.origem === 'WhatsApp'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : item.origem === 'Financeiro'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : item.origem?.includes('Kanban')
                              ? 'bg-blue-50 text-blue-800 border-blue-200'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {item.origem || 'Histórico'}
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveItem(index)}
                      className="h-6 w-6 p-0 text-slate-400 hover:text-rose-600"
                      title="Remover item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>

                  <div>
                    <Textarea
                      rows={2}
                      value={item.descricao}
                      onChange={(e) => handleItemChange(index, 'descricao', e.target.value)}
                      placeholder="Descrição do que será tratado..."
                      className="text-xs min-h-[50px]"
                    />
                  </div>

                  {item.contexto_origem && (
                    <div className="flex items-start gap-1.5 p-1.5 rounded bg-slate-50 text-[11px] text-slate-500 border border-slate-100">
                      <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-700">Origem no histórico:</strong>{' '}
                        {item.contexto_origem}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pontos de Atenção Fiscal / Governança */}
        {pontosAtencaoFiscal && (
          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-xs space-y-1">
            <span className="font-semibold text-amber-900 flex items-center gap-1 text-[11px]">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
              Atenção Fiscal e Governança
            </span>
            <p className="text-amber-800">{pontosAtencaoFiscal}</p>
            <p className="text-[10px] text-amber-700/80 italic">
              Regra: Validação humana obrigatória para atos fiscais. Nenhuma guia ou declaração é
              transmitida automaticamente pela IA.
            </p>
          </div>
        )}

        {/* Ações do Rodapé */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-2 pt-4 border-t border-slate-200">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs text-slate-500"
          >
            Cancelar
          </Button>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {onSendToChat && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleEnviarPautaWhatsApp}
                className="text-xs text-emerald-800 border-emerald-300 hover:bg-emerald-50 gap-1.5 flex-1 sm:flex-none"
              >
                <Send className="w-3.5 h-3.5 text-emerald-600" />
                Copiar Pauta para WhatsApp
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              onClick={handleSalvarCompromisso}
              disabled={saving || loadingIA}
              className="bg-blue-900 hover:bg-blue-800 text-white text-xs gap-1.5 flex-1 sm:flex-none"
            >
              <Calendar className="w-3.5 h-3.5" />
              {saving ? 'Agendando...' : 'Agendar Reunião com Pauta'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
