import { useAuth } from '@/hooks/use-auth'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Calendar,
  FileText,
  CheckSquare,
  Clock,
  TrendingUp,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight,
  ShieldAlert,
  Receipt,
  FileCheck2,
  AlertCircle,
} from 'lucide-react'
import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useRealtime } from '@/hooks/use-realtime'
import pb from '@/lib/pocketbase/client'
import { formatBRDate, formatBRDateTime } from '@/lib/date-utils'
import { getContractFinalValue } from '@/lib/contract-value'

interface DashboardData {
  // Novos 3 widgets
  openInvoicesCount: number
  openInvoicesTotal: number
  upcomingInvoices: any[]
  activeContractsTotalMonthly: number
  activeContractsTotalCount: number
  overdueTasksCount: number
  // Widgets anteriores mantidos
  mrr: number
  activeContractsCount: number
  expiringDocsCount: number
  expiringDocs: any[]
  pendingTransactions: any[]
  pendingTransactionsCount: number
  todayAppointmentsCount: number
  pendingTasksCount: number
  recentActivity: any[]
}

export default function Index() {
  const { user } = useAuth()
  const [data, setData] = useState<DashboardData>({
    openInvoicesCount: 0,
    openInvoicesTotal: 0,
    upcomingInvoices: [],
    activeContractsTotalMonthly: 0,
    activeContractsTotalCount: 0,
    overdueTasksCount: 0,
    mrr: 0,
    activeContractsCount: 0,
    expiringDocsCount: 0,
    expiringDocs: [],
    pendingTransactions: [],
    pendingTransactionsCount: 0,
    todayAppointmentsCount: 0,
    pendingTasksCount: 0,
    recentActivity: [],
  })
  const [loading, setLoading] = useState(true)

  const loadDashboardData = useCallback(async () => {
    try {
      const now = new Date()
      const todayStr = now.toISOString().slice(0, 10)
      const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10)

      // Parallel aggregated / limited queries for ultra-fast loading (< 2s)
      const [
        contractsRes,
        usersContractsRes,
        docsRes,
        pendingTransRes,
        todayApptsRes,
        tasksRes,
        recentDocsRes,
        recentApptsRes,
        openInvoicesRes,
        overdueTasksRes,
      ] = await Promise.all([
        // 1a. Active contracts collection
        pb.collection('contracts').getList(1, 200, {
          filter: "status = 'ativo'",
          fields: 'id,value,monthly_fee,billing_period',
        }),
        // 1b. Active contracts in users (legacy clients contract_value)
        pb.collection('users').getList(1, 200, {
          filter: "role = 'client' && contract_status = 'ativo' && contract_value > 0",
          fields: 'id,contract_value,billing_period',
        }),
        // 2. Documentos expirando em até 7 dias
        pb.collection('documents').getList(1, 5, {
          filter: `status = 'ativo' && expiry_date != '' && expiry_date <= '${sevenDaysAhead}' && expiry_date >= '${todayStr}'`,
          sort: 'expiry_date',
          expand: 'client_id',
        }),
        // 3. Últimas transações pendentes (sem paid_date ou despesas fixas abertas)
        pb.collection('transactions').getList(1, 5, {
          filter: "paid_date = '' || paid_date = null",
          sort: '-date',
          fields: 'id,description,amount,type,date,category,category_group',
        }),
        // Count today appointments
        pb.collection('appointments').getList(1, 1, {
          filter: `start_date >= '${todayStr} 00:00:00' && start_date <= '${todayStr} 23:59:59'`,
        }),
        // Count pending tasks
        pb.collection('tasks').getList(1, 1, {
          filter: "status = 'pendente'",
        }),
        // Recent activity: docs
        pb.collection('documents').getList(1, 3, {
          sort: '-created',
          fields: 'id,name,created',
        }),
        // Recent activity: appts
        pb.collection('appointments').getList(1, 3, {
          sort: '-created',
          fields: 'id,title,created',
        }),
        // 4. ITEM 1: Faturas em aberto (status != 'pago' && status != 'cancelado')
        pb.collection('invoices').getList(1, 50, {
          filter: "status = 'pendente' || status = 'em_atraso'",
          sort: 'due_date',
          expand: 'client_id',
        }),
        // 5. ITEM 1: Tarefas vencidas (prazo passado e não concluídas)
        pb.collection('tasks').getList(1, 1, {
          filter: `status != 'concluido' && due_date != '' && due_date < '${todayStr}'`,
        }),
      ])

      // Calculate MRR with contract periodicity:
      // mensal = value, trimestral = value / 3, anual = value / 12
      let totalMrr = 0
      let activeCount = 0

      // Priority: use contracts collection
      if (contractsRes.items.length > 0) {
        contractsRes.items.forEach((c) => {
          const val = getContractFinalValue(c)
          const period = (c.billing_period || 'mensal').toLowerCase()
          activeCount++
          if (period === 'anual') {
            totalMrr += val / 12
          } else if (period === 'trimestral') {
            totalMrr += val / 3
          } else {
            totalMrr += val
          }
        })
      } else {
        // Fallback to clients table
        usersContractsRes.items.forEach((u) => {
          const val = Number(u.contract_value || 0)
          const period = (u.billing_period || 'mensal').toLowerCase()
          activeCount++
          if (period === 'anual') {
            totalMrr += val / 12
          } else if (period === 'trimestral') {
            totalMrr += val / 3
          } else {
            totalMrr += val
          }
        })
      }

      // Merge recent activities
      const recentDocs = recentDocsRes.items.map((d) => ({
        id: d.id,
        type: 'document',
        title: d.name,
        created: d.created,
      }))
      const recentAppts = recentApptsRes.items.map((a) => ({
        id: a.id,
        type: 'appointment',
        title: a.title,
        created: a.created,
      }))
      const mergedActivity = [...recentDocs, ...recentAppts]
        .sort((a, b) => new Date(b.created).getTime() - new Date(a.created).getTime())
        .slice(0, 5)

      // ITEM 1: Faturas em aberto cálculo de soma e lista das mais próximas
      const openInvoicesItems = openInvoicesRes.items || []
      const openInvoicesTotal = openInvoicesItems.reduce(
        (sum, inv) => sum + Number(inv.amount || 0),
        0,
      )
      const upcomingInvoices = openInvoicesItems.slice(0, 3)

      setData({
        openInvoicesCount: openInvoicesRes.totalItems,
        openInvoicesTotal,
        upcomingInvoices,
        activeContractsTotalMonthly: totalMrr,
        activeContractsTotalCount: activeCount,
        overdueTasksCount: overdueTasksRes.totalItems,
        mrr: totalMrr,
        activeContractsCount: activeCount,
        expiringDocsCount: docsRes.totalItems,
        expiringDocs: docsRes.items,
        pendingTransactions: pendingTransRes.items,
        pendingTransactionsCount: pendingTransRes.totalItems,
        todayAppointmentsCount: todayApptsRes.totalItems,
        pendingTasksCount: tasksRes.totalItems,
        recentActivity: mergedActivity,
      })
    } catch (err) {
      console.error('Erro ao carregar métricas do dashboard:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboardData()
  }, [loadDashboardData])

  useRealtime('contracts', loadDashboardData)
  useRealtime('documents', loadDashboardData)
  useRealtime('transactions', loadDashboardData)
  useRealtime('appointments', loadDashboardData)
  useRealtime('tasks', loadDashboardData)
  useRealtime('invoices', loadDashboardData)

  const formatCurrency = (val: number) => {
    const num = typeof val === 'number' && !isNaN(val) ? val : 0
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(num)
  }

  const safeUserName = (() => {
    if (!user?.name) return 'Usuário'
    try {
      const parts = String(user.name).trim().split(/\s+/)
      return parts[0] || 'Usuário'
    } catch {
      return 'Usuário'
    }
  })()

  return (
    <div className="space-y-8 animate-fade-in pb-12">
      {/* Welcome header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Olá, {safeUserName}!</h1>
          <p className="text-sm text-slate-500 mt-1">
            Painel Executivo — Vilamaior Organização Contábil & Assessoria
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-xs">
          <Clock className="w-4 h-4 text-slate-400" />
          <span>Atualizado em tempo real</span>
        </div>
      </div>

      {/* ITEM 1: 3 WIDGETS RESUMIDOS NO TOPO DO DASHBOARD */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* WIDGET RESUMO 1: Faturas em Aberto */}
        <Card className="border-l-4 border-l-rose-600 shadow-sm hover:shadow-md transition-shadow bg-white flex flex-col justify-between">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-rose-600" />
                Faturas em Aberto
              </CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                {data.openInvoicesCount}{' '}
                {data.openInvoicesCount === 1 ? 'fatura pendente' : 'faturas pendentes'}
              </p>
            </div>
            <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
          </CardHeader>
          <CardContent className="pt-1 space-y-2">
            <div className="text-2xl font-black text-rose-950 tracking-tight">
              {loading ? '...' : formatCurrency(data.openInvoicesTotal)}
            </div>

            {/* Lista das mais próximas do vencimento */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                Mais próximas do vencimento:
              </span>
              {data.upcomingInvoices.length === 0 ? (
                <p className="text-xs text-slate-400">Nenhuma fatura em aberto.</p>
              ) : (
                data.upcomingInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between text-xs py-1 px-1.5 rounded bg-slate-50 border border-slate-100"
                  >
                    <span className="truncate max-w-[150px] font-medium text-slate-700">
                      {inv?.expand?.client_id?.name ||
                        inv?.invoice_number ||
                        (inv?.id ? `#${inv.id.slice(0, 8)}` : 'Fatura')}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-slate-500 text-[11px]">
                        {inv?.due_date ? formatBRDate(inv.due_date) : '-'}
                      </span>
                      <span className="font-bold text-rose-700">
                        {formatCurrency(Number(inv?.amount || 0))}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">Gestão de cobrança</span>
              <Link
                to="/financeiro"
                className="font-medium text-rose-700 hover:text-rose-900 flex items-center gap-0.5"
              >
                Ver faturas <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* WIDGET RESUMO 2: Contratos Ativos */}
        <Card className="border-l-4 border-l-blue-600 shadow-sm hover:shadow-md transition-shadow bg-white flex flex-col justify-between">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-blue-600" />
                Contratos Ativos
              </CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">Receita mensal equivalente calculada</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
          </CardHeader>
          <CardContent className="pt-1 space-y-3">
            <div>
              <div className="text-2xl font-black text-blue-950 tracking-tight">
                {loading ? '...' : `${data.activeContractsTotalCount} contratos`}
              </div>
              <p className="text-xs font-semibold text-blue-800 mt-0.5">
                {loading ? '...' : `${formatCurrency(data.activeContractsTotalMonthly)} / mês`}
              </p>
            </div>

            <div className="p-2.5 rounded-lg bg-blue-50/60 border border-blue-100 text-xs text-slate-600 space-y-1">
              <div className="flex justify-between">
                <span>Receita mensal normalizada:</span>
                <strong className="text-blue-900">
                  {formatCurrency(data.activeContractsTotalMonthly)}
                </strong>
              </div>
              <p className="text-[11px] text-slate-500">
                Ponderada por planos mensais, trimestrais e anuais.
              </p>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">Carteira de clientes</span>
              <Link
                to="/contratos"
                className="font-medium text-blue-700 hover:text-blue-900 flex items-center gap-0.5"
              >
                Gerenciar contratos <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* WIDGET RESUMO 3: Tarefas Vencidas com link direto para o Kanban */}
        <Card className="border-l-4 border-l-amber-600 shadow-sm hover:shadow-md transition-shadow bg-white flex flex-col justify-between">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                Tarefas Vencidas
              </CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">Prazo expirado e pendentes</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
          </CardHeader>
          <CardContent className="pt-1 space-y-3">
            <div>
              <div className="text-2xl font-black text-amber-950 tracking-tight">
                {loading ? '...' : data.overdueTasksCount}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {data.overdueTasksCount === 0
                  ? 'Nenhuma tarefa em atraso. Tudo em dia!'
                  : 'Requer atenção imediata da equipe.'}
              </p>
            </div>

            <div className="p-2.5 rounded-lg bg-amber-50/60 border border-amber-100 text-xs text-amber-900">
              {data.overdueTasksCount > 0 ? (
                <span>⚠️ Existem obrigações contábeis com prazo expirado.</span>
              ) : (
                <span>✅ Todas as obrigações e rotinas estão dentro do prazo.</span>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">Quadro Kanban</span>
              <Link
                to="/tarefas"
                className="font-bold text-amber-800 hover:text-amber-950 flex items-center gap-0.5"
              >
                Abrir Kanban de Tarefas <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* WIDGETS EXISTENTES INTEGRADOS (Receita Recorrente, Documentos Expirando, Transações Pendentes) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* WIDGET EXISTENTE 1: Receita Recorrente Mensal (MRR) */}
        <Card className="border-l-4 border-l-blue-900 shadow-sm hover:shadow-md transition-shadow bg-white">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-700">
                Receita Recorrente (MRR)
              </CardTitle>
              <p className="text-xs text-slate-400 mt-0.5">
                Calculada por periodicidade (mês / tri / ano)
              </p>
            </div>
            <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="text-3xl font-extrabold text-blue-950 tracking-tight">
              {loading ? '...' : formatCurrency(data.mrr)}
            </div>
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
              <span>{data.activeContractsCount} contratos ativos</span>
              <Link
                to="/contratos"
                className="font-medium text-blue-800 hover:text-blue-950 flex items-center gap-0.5"
              >
                Ver contratos <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* WIDGET EXISTENTE 2: Documentos Expirando em 7 dias */}
        <Card className="border-l-4 border-l-amber-500 shadow-sm hover:shadow-md transition-shadow bg-white">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-700">
                Documentos Expirando (7 dias)
              </CardTitle>
              <p className="text-xs text-slate-400 mt-0.5">Certificados, alvarás e CNDs</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="text-3xl font-extrabold text-amber-900 tracking-tight">
              {loading ? '...' : data.expiringDocsCount}
            </div>
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
              <span>
                {data.expiringDocsCount === 0
                  ? 'Nenhum documento crítico'
                  : `${data.expiringDocsCount} em risco de vencimento`}
              </span>
              <Link
                to="/documentos"
                className="font-medium text-amber-800 hover:text-amber-950 flex items-center gap-0.5"
              >
                Abrir documentos <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* WIDGET EXISTENTE 3: Transações Pendentes */}
        <Card className="border-l-4 border-l-emerald-600 shadow-sm hover:shadow-md transition-shadow bg-white">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-700">
                Transações Pendentes
              </CardTitle>
              <p className="text-xs text-slate-400 mt-0.5">Contas a liquidar e recebimentos</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="text-3xl font-extrabold text-emerald-950 tracking-tight">
              {loading ? '...' : data.pendingTransactionsCount}
            </div>
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
              <span>Aguardando conciliação</span>
              <Link
                to="/financeiro"
                className="font-medium text-emerald-800 hover:text-emerald-950 flex items-center gap-0.5"
              >
                Ir para financeiro <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* QUICK STATUS STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Compromissos para hoje</p>
              <p className="text-lg font-bold text-slate-800">{data.todayAppointmentsCount}</p>
            </div>
          </div>
          <Link
            to="/agenda"
            className="text-xs text-blue-700 hover:text-blue-900 font-medium flex items-center gap-1"
          >
            Ver agenda <ChevronRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
              <CheckSquare className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Tarefas em aberto</p>
              <p className="text-lg font-bold text-slate-800">{data.pendingTasksCount}</p>
            </div>
          </div>
          <Link
            to="/tarefas"
            className="text-xs text-teal-700 hover:text-teal-900 font-medium flex items-center gap-1"
          >
            Abrir Kanban <ChevronRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* DETAILED SECTIONS: EXPIRING DOCS & PENDING TRANSACTIONS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Documentos Próximos de Expirar */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h2 className="text-base font-semibold text-slate-800">
                Documentos com Vencimento Próximo (≤ 7 dias)
              </h2>
            </div>
            <Link
              to="/documentos"
              className="text-xs text-blue-700 hover:text-blue-900 font-medium"
            >
              Ver todos
            </Link>
          </div>

          <div className="space-y-2.5">
            {data.expiringDocs.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                Nenhum documento expirando nos próximos 7 dias. Tudo em dia!
              </p>
            ) : (
              data.expiringDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between p-3 rounded-lg border border-amber-100 bg-amber-50/40 hover:bg-amber-50 transition-colors"
                >
                  <div className="min-w-0 pr-3">
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      {doc?.name || 'Documento'}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {doc?.expand?.client_id?.name
                        ? `Cliente: ${doc.expand.client_id.name}`
                        : doc?.type || 'Documento Geral'}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className="border-amber-300 text-amber-800 bg-amber-100/60 text-xs shrink-0 font-medium"
                  >
                    {doc?.expiry_date ? formatBRDate(doc.expiry_date) : '-'}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Últimas Transações Pendentes */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-600" />
              <h2 className="text-base font-semibold text-slate-800">
                Últimas Transações Pendentes
              </h2>
            </div>
            <Link
              to="/financeiro"
              className="text-xs text-blue-700 hover:text-blue-900 font-medium"
            >
              Ver conciliação
            </Link>
          </div>

          <div className="space-y-2.5">
            {data.pendingTransactions.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                Nenhuma transação pendente no momento.
              </p>
            ) : (
              data.pendingTransactions.map((tx) => {
                const isEntrada = tx.type === 'entrada'
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between p-3 rounded-lg border border-slate-100 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 pr-2">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          isEntrada ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                        }`}
                      >
                        {isEntrada ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800 truncate">
                          {tx?.description || 'Sem descrição'}
                        </p>
                        <p className="text-xs text-slate-400">
                          {tx?.date ? formatBRDate(tx.date) : '-'} &bull; {tx?.category || 'Geral'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-sm font-bold shrink-0 ${
                        isEntrada ? 'text-emerald-700' : 'text-slate-800'
                      }`}
                    >
                      {formatCurrency(Number(tx.amount || 0))}
                    </span>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* Recente Atividade */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
          <Clock className="w-4 h-4 text-slate-400" /> Atividade Recente do Escritório
        </h2>
        <div className="space-y-3">
          {data.recentActivity.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">Nenhuma atividade recente.</p>
          ) : (
            data.recentActivity.map((act) => (
              <div
                key={act.id}
                className="flex items-center justify-between p-2.5 rounded-lg hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-100"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    {act.type === 'appointment' ? (
                      <Calendar className="w-4 h-4" />
                    ) : (
                      <FileText className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      {act?.title || 'Atividade'}
                    </p>
                    <p className="text-xs text-slate-400">
                      {act?.created ? formatBRDateTime(act.created) : '-'}
                    </p>
                  </div>{' '}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
