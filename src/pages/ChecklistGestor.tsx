import { useState, useEffect, useCallback, useMemo } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  ClipboardCheck,
  AlertTriangle,
  Calendar,
  UserX,
  Clock,
  ArrowRight,
  TrendingDown,
  TrendingUp,
  RefreshCw,
  DollarSign,
  FileText,
  UserCheck,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react'
import { formatBRDate } from '@/lib/date-utils'
import { toast } from 'sonner'
import { WhatsAppButton } from '@/components/whatsapp-button'
import { updateTask, Task } from '@/services/tasks'

interface OverdueInvoice {
  id: string
  invoice_number: string
  clientName: string
  clientTaxId?: string
  clientPhone?: string
  clientRecord?: any
  dueDate: string
  amount: number
  daysOverdue: number
}

interface CriticalDeadline {
  id: string
  type: 'contrato' | 'documento' | 'fatura'
  title: string
  clientName?: string
  clientPhone?: string
  clientRecord?: any
  responsibleName?: string
  dueDate: string
  daysLeft: number
  urgent: boolean // <= 7 days
  url: string
}

export default function ChecklistGestor() {
  const { user, isAdmin, loading: authLoading } = useAuth()

  const [loading, setLoading] = useState(true)
  const [invoices, setInvoices] = useState<any[]>([])
  const [contracts, setContracts] = useState<any[]>([])
  const [documents, setDocuments] = useState<any[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [teamMembers, setTeamMembers] = useState<any[]>([])

  // Assigning task state
  const [assigningTaskId, setAssigningTaskId] = useState<string | null>(null)

  const loadAllData = useCallback(async () => {
    try {
      setLoading(true)
      const [invRes, conRes, docRes, taskRes, userRes] = await Promise.all([
        pb.collection('invoices').getFullList({
          expand: 'client_id',
          sort: 'due_date',
        }),
        pb.collection('contracts').getFullList({
          expand: 'client_id',
          filter: 'status = "ativo"',
          sort: 'end_date',
        }),
        pb.collection('documents').getFullList({
          expand: 'client_id,created_by',
          filter: 'status = "ativo"',
          sort: 'expiry_date',
        }),
        pb.collection('tasks').getFullList<Task>({
          expand: 'client_id,assignee_id,column_id',
          filter: 'status != "concluido"',
          sort: 'due_date',
        }),
        pb.collection('users').getFullList({
          filter: 'role = "admin" || role = "employee" || role = "staff"',
          sort: 'name',
        }),
      ])

      setInvoices(invRes)
      setContracts(conRes)
      setDocuments(docRes)
      setTasks(taskRes)
      setTeamMembers(userRes)
    } catch (err) {
      console.error('Erro ao carregar checklist do gestor:', err)
      toast.error('Erro ao carregar dados do checklist')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAllData()
  }, [loadAllData])

  useRealtime('invoices', loadAllData)
  useRealtime('contracts', loadAllData)
  useRealtime('documents', loadAllData)
  useRealtime('tasks', loadAllData)

  // 1. Calculations: Inadimplência
  const defaultAnalysis = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    let totalBilled = 0
    let totalOverdue = 0
    const overdueList: OverdueInvoice[] = []

    invoices.forEach((inv) => {
      const amt = Number(inv.amount) || 0
      if (inv.status === 'cancelado') return

      totalBilled += amt

      const due = inv.due_date ? new Date(inv.due_date) : null
      const isPaid = inv.status === 'pago'

      if (due && !isPaid) {
        due.setHours(0, 0, 0, 0)
        const diffDays = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24))
        if (diffDays > 0 || inv.status === 'em_atraso') {
          totalOverdue += amt
          overdueList.push({
            id: inv.id,
            invoice_number: inv.invoice_number || `#${inv.id.slice(0, 8)}`,
            clientName: inv.expand?.client_id?.name || 'Cliente Geral',
            clientTaxId: inv.expand?.client_id?.tax_id,
            clientPhone: inv.expand?.client_id?.phone,
            clientRecord: inv.expand?.client_id,
            dueDate: inv.due_date,
            amount: amt,
            daysOverdue: Math.max(diffDays, 1),
          })
        }
      }
    })

    const overdueRate = totalBilled > 0 ? (totalOverdue / totalBilled) * 100 : 0
    const meta = 5.0
    const isWithinMeta = overdueRate <= meta

    // Sort overdue by longest overdue first
    overdueList.sort((a, b) => b.daysOverdue - a.daysOverdue)

    return {
      totalBilled,
      totalOverdue,
      overdueRate,
      meta,
      isWithinMeta,
      overdueList,
    }
  }, [invoices])

  // 2. Calculations: Prazos Críticos da Semana e 15 dias
  const criticalDeadlines = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const list: CriticalDeadline[] = []

    // Contratos vencendo nos próximos 15 dias
    contracts.forEach((c) => {
      if (!c.end_date) return
      const end = new Date(c.end_date)
      end.setHours(0, 0, 0, 0)
      const diffDays = Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))

      if (diffDays >= 0 && diffDays <= 15) {
        list.push({
          id: c.id,
          type: 'contrato',
          title: c.title || 'Vencimento de Contrato',
          clientName: c.expand?.client_id?.name,
          clientPhone: c.expand?.client_id?.phone,
          clientRecord: c.expand?.client_id,
          responsibleName: 'Escritório',
          dueDate: c.end_date,
          daysLeft: diffDays,
          urgent: diffDays <= 7,
          url: `/contratos/${c.id}`,
        })
      }
    })

    // Documentos expirando nos próximos 15 dias
    documents.forEach((d) => {
      if (!d.expiry_date) return
      const exp = new Date(d.expiry_date)
      exp.setHours(0, 0, 0, 0)
      const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))

      if (diffDays >= 0 && diffDays <= 15) {
        list.push({
          id: d.id,
          type: 'documento',
          title: `Documento: ${d.name} (${d.type || 'Certidão/Alvará'})`,
          clientName: d.expand?.client_id?.name,
          clientPhone: d.expand?.client_id?.phone,
          clientRecord: d.expand?.client_id,
          responsibleName: d.expand?.created_by?.name || 'Equipe',
          dueDate: d.expiry_date,
          daysLeft: diffDays,
          urgent: diffDays <= 7,
          url: '/documentos',
        })
      }
    })

    // Faturas vencendo nos próximos 7 dias
    invoices.forEach((inv) => {
      if (inv.status !== 'pendente' || !inv.due_date) return
      const due = new Date(inv.due_date)
      due.setHours(0, 0, 0, 0)
      const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))

      if (diffDays >= 0 && diffDays <= 7) {
        list.push({
          id: inv.id,
          type: 'fatura',
          title: `Fatura ${inv.invoice_number || ''} — ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(inv.amount || 0)}`,
          clientName: inv.expand?.client_id?.name,
          clientPhone: inv.expand?.client_id?.phone,
          clientRecord: inv.expand?.client_id,
          responsibleName: 'Financeiro',
          dueDate: inv.due_date,
          daysLeft: diffDays,
          urgent: diffDays <= 3,
          url: '/financeiro',
        })
      }
    })

    list.sort((a, b) => a.daysLeft - b.daysLeft)
    return list
  }, [contracts, documents, invoices])

  // 3. Tarefas pendentes sem responsável atribuído
  const unassignedTasks = useMemo(() => {
    return tasks.filter((t) => !t.assignee_id && t.status !== 'concluido')
  }, [tasks])

  const handleAssignTask = async (taskId: string, assigneeId: string) => {
    try {
      setAssigningTaskId(taskId)
      await updateTask(taskId, { assignee_id: assigneeId })
      toast.success('Responsável atribuído com sucesso!')
      loadAllData()
    } catch (err: any) {
      toast.error('Erro ao atribuir tarefa: ' + (err?.message || 'Tente novamente'))
    } finally {
      setAssigningTaskId(null)
    }
  }

  const fmtCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  if (authLoading) {
    return <div className="p-8 text-center text-slate-500">Verificando permissões...</div>
  }

  if (!isAdmin) {
    return <Navigate to="/" replace />
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
            <ClipboardCheck className="w-8 h-8 text-blue-900" />
            Checklist do Gestor
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Painel executivo exclusivo: controle de inadimplência, prazos críticos e tarefas sem
            atribuição.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadAllData}
            disabled={loading}
            className="text-xs text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar Indicadores
          </Button>
        </div>
      </div>

      {/* Seção 1: Inadimplência vs Meta < 5% */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-emerald-600" />
            1. Inadimplência Atual vs. Meta (&lt; 5%)
          </h2>
          <Badge
            variant="outline"
            className={
              defaultAnalysis.isWithinMeta
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 font-bold'
                : 'bg-rose-50 text-rose-700 border-rose-300 font-bold'
            }
          >
            {defaultAnalysis.isWithinMeta ? (
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Meta Atingida (&lt; 5%)
              </span>
            ) : (
              <span className="flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> Acima da Meta de 5%
              </span>
            )}
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="border-slate-200 bg-white shadow-sm">
            <CardHeader className="p-4 pb-2">
              <CardDescription className="text-xs uppercase font-semibold text-slate-500">
                Taxa de Inadimplência
              </CardDescription>
              <CardTitle
                className={`text-3xl font-black mt-1 ${
                  defaultAnalysis.isWithinMeta ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {defaultAnalysis.overdueRate.toFixed(2)}%
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 space-y-2">
              <div className="flex justify-between text-xs text-slate-500">
                <span>Meta máxima</span>
                <span className="font-semibold text-slate-700">5,00%</span>
              </div>
              <Progress
                value={Math.min(defaultAnalysis.overdueRate * 10, 100)}
                className={`h-2 ${
                  defaultAnalysis.isWithinMeta ? '[&>div]:bg-emerald-600' : '[&>div]:bg-rose-600'
                }`}
              />
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white shadow-sm">
            <CardHeader className="p-4 pb-2">
              <CardDescription className="text-xs uppercase font-semibold text-slate-500">
                Total em Atraso
              </CardDescription>
              <CardTitle className="text-3xl font-black text-rose-600 mt-1">
                {fmtCurrency(defaultAnalysis.totalOverdue)}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <p className="text-xs text-slate-500">
                {defaultAnalysis.overdueList.length} fatura(s) vencida(s) pendentes de recebimento
              </p>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white shadow-sm">
            <CardHeader className="p-4 pb-2">
              <CardDescription className="text-xs uppercase font-semibold text-slate-500">
                Total Emitido (Faturado)
              </CardDescription>
              <CardTitle className="text-3xl font-black text-slate-800 mt-1">
                {fmtCurrency(defaultAnalysis.totalBilled)}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <p className="text-xs text-slate-500">Faturamento acumulado considerado na métrica</p>
            </CardContent>
          </Card>
        </div>

        {/* Lista de Faturas em Atraso */}
        <Card className="border-slate-200 bg-white shadow-sm overflow-hidden">
          <CardHeader className="p-4 pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-bold text-slate-800">
                Faturas Vencidas com Cobrança Prioritária
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Clientes com pendências financeiras ordenados por maior tempo em atraso
              </CardDescription>
            </div>
            <Button size="sm" variant="outline" asChild className="text-xs h-8">
              <Link to="/financeiro">
                Ver no Financeiro
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Link>
            </Button>
          </CardHeader>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="text-xs font-bold text-slate-700">N° Fatura</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Cliente</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Vencimento</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-center">
                    Dias em Atraso
                  </TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-right">
                    Valor
                  </TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-center">
                    Ação Rápida
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {defaultAnalysis.overdueList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-6 text-xs text-emerald-600">
                      Parabéns! Não existem faturas em atraso no momento.
                    </TableCell>
                  </TableRow>
                ) : (
                  defaultAnalysis.overdueList.map((item) => (
                    <TableRow key={item.id} className="hover:bg-slate-50 text-xs">
                      <TableCell className="font-mono font-semibold text-slate-800">
                        {item.invoice_number}
                      </TableCell>
                      <TableCell className="font-medium text-slate-800">
                        <div>{item.clientName}</div>
                        {item.clientTaxId && (
                          <div className="text-[11px] text-slate-400 font-normal">
                            {item.clientTaxId}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-slate-600">{formatBRDate(item.dueDate)}</TableCell>
                      <TableCell className="text-center">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
                          {item.daysOverdue} dia{item.daysOverdue > 1 ? 's' : ''}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-bold text-rose-700">
                        {fmtCurrency(item.amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        {item.clientRecord && (
                          <div className="flex justify-center items-center">
                            <WhatsAppButton client={item.clientRecord} variant="icon" />
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      </div>

      {/* Seção 2: Prazos Críticos da Semana e 15 dias */}
      <div className="space-y-4 pt-4 border-t border-slate-200">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-600" />
              2. Prazos Críticos da Semana e Próximos 15 Dias
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Contratos a vencer, certidões/documentos expirando e faturas da semana
            </p>
          </div>
          <Badge variant="secondary" className="bg-amber-100 text-amber-900 font-semibold text-xs">
            {criticalDeadlines.length} prazo(s) monitorado(s)
          </Badge>
        </div>

        <Card className="border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="text-xs font-bold text-slate-700">Tipo</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">
                    Descrição / Título
                  </TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Cliente</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Responsável</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Vencimento</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-center">
                    Prazo Restante
                  </TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-center">
                    Acessar
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {criticalDeadlines.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-6 text-xs text-slate-400">
                      Nenhum contrato, documento ou fatura com vencimento crítico nos próximos 15
                      dias.
                    </TableCell>
                  </TableRow>
                ) : (
                  criticalDeadlines.map((item) => (
                    <TableRow key={item.id} className="hover:bg-slate-50 text-xs">
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            item.type === 'contrato'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : item.type === 'documento'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }
                        >
                          {item.type.toUpperCase()}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-semibold text-slate-800">{item.title}</TableCell>
                      <TableCell className="text-slate-600">{item.clientName || '-'}</TableCell>
                      <TableCell className="text-slate-600 font-medium">
                        {item.responsibleName}
                      </TableCell>
                      <TableCell className="text-slate-600 font-medium">
                        {formatBRDate(item.dueDate)}
                      </TableCell>
                      <TableCell className="text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            item.urgent
                              ? 'bg-rose-100 text-rose-800 animate-pulse'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.daysLeft === 0
                            ? 'Vence hoje!'
                            : `${item.daysLeft} dia${item.daysLeft > 1 ? 's' : ''}`}
                        </span>
                      </TableCell>
                      <TableCell className="text-center">
                        <Button variant="ghost" size="sm" asChild className="h-7 text-xs px-2">
                          <Link to={item.url}>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      </div>

      {/* Seção 3: Tarefas Pendentes sem Responsável */}
      <div className="space-y-4 pt-4 border-t border-slate-200">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <UserX className="w-5 h-5 text-purple-600" />
              3. Tarefas Pendentes sem Responsável (Aguardando Atribuição)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tarefas em aberto que precisam de um responsável da equipe designado imediatamente
            </p>
          </div>
          <Badge
            variant="secondary"
            className={
              unassignedTasks.length > 0
                ? 'bg-purple-100 text-purple-900 font-semibold text-xs'
                : 'bg-slate-100 text-slate-600 text-xs'
            }
          >
            {unassignedTasks.length} tarefa(s) não atribuída(s)
          </Badge>
        </div>

        <Card className="border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="text-xs font-bold text-slate-700">Tarefa</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Tipo</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">
                    Cliente Vinculado
                  </TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Vencimento</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">
                    Quadro / Status
                  </TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">
                    Atribuir Responsável Agora
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {unassignedTasks.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-6 text-xs text-emerald-600">
                      Excelente! Todas as tarefas em andamento possuem um responsável designado.
                    </TableCell>
                  </TableRow>
                ) : (
                  unassignedTasks.map((task) => (
                    <TableRow key={task.id} className="hover:bg-slate-50 text-xs">
                      <TableCell className="font-semibold text-slate-800 max-w-xs">
                        <div>{task.title}</div>
                        {task.description && (
                          <div className="text-[11px] text-slate-400 font-normal truncate mt-0.5">
                            {task.description}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className="text-[10px] bg-slate-100 text-slate-700 font-normal capitalize"
                        >
                          {task.task_type || 'Geral'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-slate-600">
                        {task.expand?.client_id?.name || 'Avulso'}
                      </TableCell>
                      <TableCell className="text-slate-600">
                        {task.due_date ? formatBRDate(task.due_date) : 'Sem prazo'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className="text-[10px] text-slate-600 border-slate-300"
                        >
                          {task.expand?.column_id?.title || task.status || 'Pendente'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Select
                            disabled={assigningTaskId === task.id}
                            onValueChange={(val) => handleAssignTask(task.id, val)}
                          >
                            <SelectTrigger className="h-8 text-xs bg-purple-50/50 border-purple-200 focus:ring-purple-400 w-48">
                              <SelectValue placeholder="Escolher responsável..." />
                            </SelectTrigger>
                            <SelectContent className="max-h-56">
                              {teamMembers.map((m) => (
                                <SelectItem key={m.id} value={m.id}>
                                  {m.name || m.email} ({m.role})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button size="sm" variant="ghost" asChild className="h-8 px-2">
                            <Link to="/tarefas" title="Abrir no Kanban">
                              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                            </Link>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      </div>
    </div>
  )
}
