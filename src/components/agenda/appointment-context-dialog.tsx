import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  User,
  FileText,
  CheckSquare,
  Clock,
  Phone,
  Mail,
  Calendar,
  ExternalLink,
  Loader2,
  AlertCircle,
  Sparkles,
  ShieldCheck,
  MessageSquare,
  DollarSign,
} from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { Link } from 'react-router-dom'
import { formatBRDate } from '@/lib/date-utils'
import { OFFICE_TIMEZONE } from '@/lib/timezone'
import { getContractFinalValue } from '@/lib/contract-value'
import { api } from '@/services/api'
import { toast } from 'sonner'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'

interface AppointmentContextDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  appointment: any | null
  onAppointmentUpdated?: (updated: any) => void
}

export function AppointmentContextDialog({
  open,
  onOpenChange,
  appointment,
  onAppointmentUpdated,
}: AppointmentContextDialogProps) {
  const [loading, setLoading] = useState(false)
  const [generatingPauta, setGeneratingPauta] = useState(false)
  const [clientData, setClientData] = useState<any | null>(null)
  const [contracts, setContracts] = useState<any[]>([])
  const [tasks, setTasks] = useState<any[]>([])
  const [invoices, setInvoices] = useState<any[]>([])
  const [currentPauta, setCurrentPauta] = useState<string>('')
  const [pautaOrigem, setPautaOrigem] = useState<string>('')
  const [isEditingPauta, setIsEditingPauta] = useState(false)
  const [editedPauta, setEditedPauta] = useState('')
  const [savingPauta, setSavingPauta] = useState(false)

  useEffect(() => {
    if (!open || !appointment) {
      setClientData(null)
      setContracts([])
      setTasks([])
      return
    }

    const clientId = appointment.client_id
    if (!clientId) {
      setClientData(null)
      return
    }

    let isMounted = true
    setLoading(true)

    setCurrentPauta(appointment.pauta || appointment.description || '')
    setPautaOrigem(appointment.pauta_origem || '')
    setEditedPauta(appointment.pauta || appointment.description || '')
    setIsEditingPauta(false)

    const fetchContext = async () => {
      try {
        const [userRes, contractsRes, tasksRes, invoicesRes] = await Promise.all([
          pb
            .collection('users')
            .getOne(clientId)
            .catch(() => null),
          pb
            .collection('contracts')
            .getList(1, 10, {
              filter: `client_id = '${clientId}' && status = 'ativo'`,
              sort: '-created',
            })
            .catch(() => ({ items: [] })),
          pb
            .collection('tasks')
            .getList(1, 10, {
              filter: `client_id = '${clientId}' && status != 'concluido'`,
              sort: 'due_date',
            })
            .catch(() => ({ items: [] })),
          pb
            .collection('invoices')
            .getList(1, 10, {
              filter: `client_id = '${clientId}' && (status = 'pendente' || status = 'em_atraso' || status = 'parcial')`,
              sort: 'due_date',
            })
            .catch(() => ({ items: [] })),
        ])

        if (isMounted) {
          setClientData(userRes)
          setContracts(contractsRes?.items || [])
          setTasks(tasksRes?.items || [])
          setInvoices(invoicesRes?.items || [])
        }
      } catch (err) {
        console.error('Erro ao carregar contexto do cliente:', err)
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    fetchContext()

    return () => {
      isMounted = false
    }
  }, [open, appointment])

  if (!appointment) return null

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(val || 0)
  }

  const handleGerarPautaIA = async () => {
    if (!appointment) return
    setGeneratingPauta(true)
    try {
      const res = await api.gerarPautaReuniaoIA({
        appointment_id: appointment.id,
        client_id: appointment.client_id || undefined,
        contact_name: clientData?.name || appointment.title,
      })

      if (res && res.success && res.pauta) {
        const textoFormatado = res.pauta.texto_formatado
        setCurrentPauta(textoFormatado)
        setEditedPauta(textoFormatado)
        setPautaOrigem(
          `Gerada com IA Ô Vila! a partir do WhatsApp (${res.stats?.whatsapp_messages_analyzed ?? 0} msgs), ${res.stats?.pending_invoices_count ?? 0} faturas e ${res.stats?.pending_tasks_count ?? 0} tarefas`,
        )
        toast.success('Pauta gerada com sucesso pela IA a partir do histórico!')
        onAppointmentUpdated?.({
          ...appointment,
          pauta: textoFormatado,
          pauta_gerada_ia: true,
        })
      } else {
        toast.error(res?.error || 'Erro ao gerar pauta com IA.')
      }
    } catch (err: any) {
      toast.error('Erro ao gerar pauta: ' + (err?.message || 'Tente novamente'))
    } finally {
      setGeneratingPauta(false)
    }
  }

  const handleSalvarPautaEditada = async () => {
    if (!appointment) return
    setSavingPauta(true)
    try {
      await api.updateAppointment(appointment.id, {
        pauta: editedPauta,
        description: editedPauta,
      })
      setCurrentPauta(editedPauta)
      setIsEditingPauta(false)
      toast.success('Pauta da reunião atualizada com sucesso!')
      onAppointmentUpdated?.({
        ...appointment,
        pauta: editedPauta,
        description: editedPauta,
      })
    } catch (err: any) {
      toast.error('Erro ao salvar pauta: ' + (err?.message || ''))
    } finally {
      setSavingPauta(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-700" />
            <DialogTitle className="text-xl font-bold text-slate-900">
              {appointment.title}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-slate-500">
            {(() => {
              try {
                if (appointment?.start_date) {
                  const d = new Date(appointment.start_date)
                  if (!isNaN(d.getTime())) {
                    return d.toLocaleString('pt-BR', {
                      timeZone: OFFICE_TIMEZONE,
                      dateStyle: 'full',
                      timeStyle: 'short',
                    })
                  }
                }
              } catch {
                /* intentionally ignored */
              }
              return 'Data a definir'
            })()}
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="pauta" className="w-full">
          <TabsList className="grid grid-cols-2 w-full mb-3">
            <TabsTrigger value="pauta" className="text-xs flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-purple-600" />
              Pauta da Reunião (IA Ô Vila!)
            </TabsTrigger>
            <TabsTrigger value="contexto" className="text-xs flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-blue-600" />
              Histórico & Cadastro do Cliente
            </TabsTrigger>
          </TabsList>

          {/* ABA 1: PAUTA DA REUNIÃO COM IA */}
          <TabsContent value="pauta" className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className="bg-purple-50 text-purple-800 border-purple-200 text-xs gap-1 font-semibold"
                >
                  <Sparkles className="w-3 h-3 text-purple-600" />
                  {appointment.pauta_gerada_ia
                    ? 'Pauta Estruturada com IA'
                    : 'Pauta do Compromisso'}
                </Badge>
                {pautaOrigem && (
                  <span className="text-[11px] text-slate-500 truncate max-w-[320px]">
                    Origem: {pautaOrigem}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleGerarPautaIA}
                  disabled={generatingPauta}
                  className="text-xs h-7 gap-1 border-purple-300 text-purple-800 hover:bg-purple-50"
                  title="Recriar a pauta consultando mensagens do WhatsApp, faturas em aberto e tarefas do cliente"
                >
                  <Sparkles
                    className={`w-3 h-3 text-purple-600 ${generatingPauta ? 'animate-spin' : ''}`}
                  />
                  {generatingPauta ? 'Gerando Pauta...' : 'Gerar Pauta com IA'}
                </Button>

                {!isEditingPauta ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setIsEditingPauta(true)}
                    className="text-xs h-7 text-slate-600"
                  >
                    Editar Pauta
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={handleSalvarPautaEditada}
                    disabled={savingPauta}
                    className="text-xs h-7 bg-blue-900 text-white hover:bg-blue-800"
                  >
                    {savingPauta ? 'Salvando...' : 'Salvar Alterações'}
                  </Button>
                )}
              </div>
            </div>

            {/* Conteúdo da Pauta: exibição ou edição */}
            {isEditingPauta ? (
              <div className="space-y-2">
                <textarea
                  rows={10}
                  value={editedPauta}
                  onChange={(e) => setEditedPauta(e.target.value)}
                  className="w-full text-xs font-mono p-3 rounded-lg border border-slate-300 focus:outline-hidden focus:ring-1 focus:ring-blue-600 bg-white"
                  placeholder="Itens da pauta da reunião..."
                />
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditedPauta(currentPauta)
                      setIsEditingPauta(false)
                    }}
                    className="h-7 text-xs text-slate-500"
                  >
                    Cancelar Edição
                  </Button>
                </div>
              </div>
            ) : currentPauta ? (
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed shadow-2xs">
                {currentPauta}
              </div>
            ) : (
              <div className="py-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-xs text-slate-500 space-y-2">
                <Sparkles className="w-6 h-6 text-purple-600 mx-auto" />
                <p className="font-semibold text-slate-700">
                  Nenhuma pauta gerada para este compromisso.
                </p>
                <p className="text-slate-400">
                  Clique no botão acima "Gerar Pauta com IA" para montar automaticamente a pauta com
                  base nas interações do WhatsApp, pendências fiscais e financeiras.
                </p>
              </div>
            )}

            {/* Governança e auditoria */}
            <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong className="text-amber-950">Governança do Sistema:</strong> Validação humana
                mandatória para atos fiscais. A pauta pode conter prazos e estimativas contábeis,
                mas nenhum ato fiscal definitivo é transmitido automaticamente pela IA.
              </div>
            </div>
          </TabsContent>

          {/* ABA 2: HISTÓRICO & CADASTRO DO CLIENTE */}
          <TabsContent value="contexto" className="space-y-4">
            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-blue-700" />
                <span className="text-xs">Carregando contexto do cliente...</span>
              </div>
            ) : !appointment.client_id ? (
              <div className="py-8 text-center text-slate-500">
                <AlertCircle className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-medium">Nenhum cliente vinculado a este compromisso.</p>
                <p className="text-xs text-slate-400 mt-1">
                  Você pode editar o agendamento para associá-lo a uma empresa ou produtor atendido.
                </p>
              </div>
            ) : (
              <div className="space-y-5 mt-2">
                {/* CLIENT SUMMARY */}
                <div className="bg-blue-50/50 rounded-xl p-4 border border-blue-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-blue-700" />
                      <h3 className="text-sm font-bold text-blue-950">
                        {clientData?.name || appointment?.title || 'Cliente'}
                      </h3>
                    </div>
                    {clientData?.classification && (
                      <Badge variant="secondary" className="text-xs font-normal">
                        {String(clientData.classification)}
                      </Badge>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
                    {clientData?.tax_id && (
                      <div>
                        <span className="text-slate-400">CPF/CNPJ: </span>
                        <strong className="text-slate-700">{clientData.tax_id}</strong>
                      </div>
                    )}
                    {clientData?.phone && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span>{clientData.phone}</span>
                      </div>
                    )}
                    {clientData?.email && (
                      <div className="flex items-center gap-1.5 truncate">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <span className="truncate">{clientData.email}</span>
                      </div>
                    )}
                    {clientData?.contract_value > 0 && (
                      <div>
                        <span className="text-slate-400">Honorário Padrão: </span>
                        <strong className="text-emerald-700">
                          {formatCurrency(clientData.contract_value)}
                        </strong>{' '}
                        ({clientData.billing_period || 'mensal'})
                      </div>
                    )}
                  </div>

                  <div className="pt-2 flex justify-end">
                    <Link
                      to={`/usuarios`}
                      className="text-xs text-blue-700 hover:text-blue-900 font-medium flex items-center gap-1"
                    >
                      Ver cadastro completo <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>

                {/* FATURAS PENDENTES */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <DollarSign className="w-3.5 h-3.5 text-amber-600" /> Faturas Pendentes /
                      Atrasadas ({invoices.length})
                    </h4>
                    <Link to="/financeiro" className="text-xs text-blue-700 hover:text-blue-900">
                      Ver Financeiro
                    </Link>
                  </div>

                  {invoices.length === 0 ? (
                    <div className="p-3 rounded-lg border border-slate-100 bg-slate-50 text-xs text-emerald-700 text-center font-medium">
                      Nenhuma fatura em aberto para este cliente. Financeiro em dia!
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {invoices.map((inv) => (
                        <div
                          key={inv.id}
                          className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-800">
                              Fatura #{inv.invoice_number || inv.id}
                            </p>
                            <p className="text-slate-500 mt-0.5 text-[11px]">
                              Vencimento: {formatBRDate(inv.due_date)}
                            </p>
                          </div>
                          <div className="text-right">
                            <strong className="text-amber-800 font-bold block">
                              {formatCurrency(inv.amount)}
                            </strong>
                            <Badge
                              variant="outline"
                              className={`text-[10px] capitalize ${
                                inv.status === 'em_atraso'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              {inv.status}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* CONTRATOS ATIVOS */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-400" /> Contratos Ativos (
                      {contracts.length})
                    </h4>
                    <Link to="/contratos" className="text-xs text-blue-700 hover:text-blue-900">
                      Ver todos
                    </Link>
                  </div>

                  {contracts.length === 0 ? (
                    <div className="p-3 rounded-lg border border-slate-100 bg-slate-50 text-xs text-slate-400 text-center">
                      Nenhum contrato formal cadastrado neste cliente.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {contracts.map((c) => (
                        <div
                          key={c.id}
                          className="p-3 rounded-lg border border-slate-200 bg-white hover:border-slate-300 transition-colors flex items-center justify-between text-xs"
                        >
                          <div className="min-w-0 pr-2">
                            <p className="font-semibold text-slate-800 truncate">{c.title}</p>
                            <p className="text-slate-500 mt-0.5">
                              Início: {formatBRDate(c.start_date)}{' '}
                              {c.end_date ? ` &bull; Venc: ${formatBRDate(c.end_date)}` : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-bold text-slate-900">
                              {formatCurrency(getContractFinalValue(c))}
                            </p>
                            <Badge
                              variant="outline"
                              className="text-[10px] uppercase font-semibold text-emerald-700 border-emerald-200 bg-emerald-50 mt-0.5"
                            >
                              {c.status}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* TASKS PENDENTES */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <CheckSquare className="w-3.5 h-3.5 text-slate-400" /> Tarefas Pendentes (
                      {tasks.length})
                    </h4>
                    <Link to="/tarefas" className="text-xs text-blue-700 hover:text-blue-900">
                      Ver Kanban
                    </Link>
                  </div>

                  {tasks.length === 0 ? (
                    <div className="p-3 rounded-lg border border-slate-100 bg-slate-50 text-xs text-slate-400 text-center">
                      Nenhuma pendência ou tarefa em aberto para este cliente.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {tasks.map((t) => (
                        <div
                          key={t.id}
                          className="p-3 rounded-lg border border-slate-200 bg-white hover:border-slate-300 transition-colors flex items-center justify-between text-xs"
                        >
                          <div className="min-w-0 pr-2">
                            <p className="font-medium text-slate-800 truncate">{t.title}</p>
                            {t.description && (
                              <p className="text-slate-500 truncate mt-0.5 text-[11px]">
                                {t.description}
                              </p>
                            )}
                          </div>
                          <div className="text-right shrink-0 flex items-center gap-2">
                            {t.due_date && (
                              <span className="text-[11px] text-amber-700 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {formatBRDate(t.due_date)}
                              </span>
                            )}
                            <Badge variant="outline" className="text-[10px] text-slate-600">
                              {t.status}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <div className="flex justify-end pt-4 border-t border-slate-100">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
