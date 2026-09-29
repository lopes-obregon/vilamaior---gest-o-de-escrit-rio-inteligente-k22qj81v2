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
} from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { Link } from 'react-router-dom'
import { formatBRDate } from '@/lib/date-utils'
import { getContractFinalValue } from '@/lib/contract-value'

interface AppointmentContextDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  appointment: any | null
}

export function AppointmentContextDialog({
  open,
  onOpenChange,
  appointment,
}: AppointmentContextDialogProps) {
  const [loading, setLoading] = useState(false)
  const [clientData, setClientData] = useState<any | null>(null)
  const [contracts, setContracts] = useState<any[]>([])
  const [tasks, setTasks] = useState<any[]>([])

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

    const fetchContext = async () => {
      try {
        const [userRes, contractsRes, tasksRes] = await Promise.all([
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
        ])

        if (isMounted) {
          setClientData(userRes)
          setContracts(contractsRes?.items || [])
          setTasks(tasksRes?.items || [])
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
            {new Date(appointment.start_date).toLocaleString('pt-BR', {
              dateStyle: 'full',
              timeStyle: 'short',
            })}
          </DialogDescription>
        </DialogHeader>

        {appointment.description && (
          <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-700">
            <strong>Descrição do Compromisso:</strong> {appointment.description}
          </div>
        )}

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
                    {clientData?.name || 'Cliente'}
                  </h3>
                </div>
                {clientData?.classification && (
                  <Badge variant="secondary" className="text-xs font-normal">
                    {clientData.classification}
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

        <div className="flex justify-end pt-4 border-t border-slate-100">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
