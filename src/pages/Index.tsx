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
} from 'lucide-react'
import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useRealtime } from '@/hooks/use-realtime'
import pb from '@/lib/pocketbase/client'
import { formatBRDate } from '@/lib/date-utils'

interface DashboardData {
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
      ])

      // Calculate MRR with contract periodicity:
      // mensal = value, trimestral = value / 3, anual = value / 12
      let totalMrr = 0
      let activeCount = 0

      // Priority: use contracts collection
      if (contractsRes.items.length > 0) {
        contractsRes.items.forEach((c) => {
          const val = Number(c.monthly_fee || c.value || 0)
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

      setData({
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

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(val)
  }

  return (
    <div className="space-y-8 animate-fade-in pb-12">
      {/* Welcome header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Olá, {user?.name?.split(' ')[0] || 'Usuário'}!
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Painel Executivo — Vilamaior Organização Contábil & Assessoria
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-xs">
          <Clock className="w-4 h-4 text-slate-400" />
          <span>Atualizado em tempo real</span>
        </div>
      </div>

      {/* TOP 3 MANDATORY WIDGETS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* WIDGET 1: Receita Recorrente Mensal (MRR) */}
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

        {/* WIDGET 2: Documentos Expirando em 7 dias */}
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

        {/* WIDGET 3: Transações / Faturas Pendentes */}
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
                    <p className="text-sm font-semibold text-slate-800 truncate">{doc.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {doc.expand?.client_id?.name
                        ? `Cliente: ${doc.expand.client_id.name}`
                        : doc.type || 'Documento Geral'}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className="border-amber-300 text-amber-800 bg-amber-100/60 text-xs shrink-0 font-medium"
                  >
                    {formatBRDate(doc.expiry_date)}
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
                          {tx.description}
                        </p>
                        <p className="text-xs text-slate-400">
                          {formatBRDate(tx.date)} &bull; {tx.category || 'Geral'}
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
                    <p className="text-sm font-medium text-slate-800">{act.title}</p>
                    <p className="text-xs text-slate-400">
                      {new Date(act.created).toLocaleString('pt-BR')}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
