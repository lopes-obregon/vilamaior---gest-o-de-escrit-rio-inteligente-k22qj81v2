import { useAuth } from '@/hooks/use-auth'
import { Clock } from 'lucide-react'
import { useEffect, useState, useCallback } from 'react'
import { useRealtime } from '@/hooks/use-realtime'
import pb from '@/lib/pocketbase/client'
import { getContractFinalValue } from '@/lib/contract-value'
import { ErrorBoundary } from '@/components/error-boundary'

// 8 Widgets modulares isolados
import { OpenInvoicesWidget } from '@/components/dashboard/open-invoices-widget'
import { ActiveContractsWidget } from '@/components/dashboard/active-contracts-widget'
import { OverdueTasksWidget } from '@/components/dashboard/overdue-tasks-widget'
import { MrrWidget } from '@/components/dashboard/mrr-widget'
import {
  ExpiringDocsSummaryCard,
  ExpiringDocsDetailedList,
} from '@/components/dashboard/expiring-docs-widget'
import {
  PendingTransactionsSummaryCard,
  PendingTransactionsDetailedList,
} from '@/components/dashboard/pending-transactions-widget'
import { QuickStatusStrip } from '@/components/dashboard/quick-status-strip'
import { RecentActivityWidget } from '@/components/dashboard/recent-activity-widget'

interface DashboardData {
  openInvoicesCount: number
  openInvoicesTotal: number
  upcomingInvoices: any[]
  activeContractsTotalMonthly: number
  activeContractsTotalCount: number
  overdueTasksCount: number
  mrr: number
  activeContractsCount: number
  expiringDocsCount: number
  expiringDocs: any[]
  pendingTransactions: any[]
  pendingTransactionsCount: number
  pendingTransactionsTotal: number
  futureTransactionsCount: number
  futureTransactionsTotal: number
  todayAppointmentsCount: number
  pendingTasksCount: number
  recentActivity: any[]
}

// Helpers puros fora do componente para evitar TDZ ou recriação em render
function parseSafeDateMillis(dateVal: unknown): number {
  if (!dateVal) return 0
  try {
    const d = new Date(String(dateVal))
    const time = d.getTime()
    return !isNaN(time) ? time : 0
  } catch {
    return 0
  }
}

function formatCurrencySafe(val: unknown): string {
  try {
    const parsed = typeof val === 'number' ? val : Number(val)
    const num = !isNaN(parsed) && isFinite(parsed) ? parsed : 0
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(num)
  } catch {
    return 'R$ 0,00'
  }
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
    pendingTransactionsTotal: 0,
    futureTransactionsCount: 0,
    futureTransactionsTotal: 0,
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

      // Wrapper defensivo: nunca deixa a falha de uma coleção derrubar o resto
      const safeQuery = async <T,>(fn: () => Promise<T>, fallback: T): Promise<T> => {
        try {
          return await fn()
        } catch (queryErr) {
          console.warn('[Dashboard] Consulta individual falhou de forma controlada:', queryErr)
          return fallback
        }
      }

      const emptyList = { items: [], totalItems: 0, totalPages: 0, page: 1, perPage: 10 }

      // Consultas paralelas blindadas
      const [
        contractsRes,
        usersContractsRes,
        docsRes,
        pendingTransRes,
        futureTransRes,
        todayApptsRes,
        tasksRes,
        recentDocsRes,
        recentApptsRes,
        openInvoicesRes,
        overdueTasksRes,
      ] = await Promise.all([
        // 1a. Contratos ativos
        safeQuery(
          () =>
            pb.collection('contracts').getList(1, 200, {
              filter: "status = 'ativo'",
              fields: 'id,value,monthly_fee,billing_period',
              requestKey: 'dash_contracts',
            }),
          emptyList,
        ),
        // 1b. Contratos legados na tabela users
        safeQuery(
          () =>
            pb.collection('users').getList(1, 200, {
              filter: "role = 'client' && contract_status = 'ativo' && contract_value > 0",
              fields: 'id,contract_value,billing_period',
              requestKey: 'dash_users_contracts',
            }),
          emptyList,
        ),
        // 2. Documentos expirando em até 7 dias
        safeQuery(
          () =>
            pb.collection('documents').getList(1, 5, {
              filter: `status = 'ativo' && expiry_date != '' && expiry_date <= '${sevenDaysAhead}' && expiry_date >= '${todayStr}'`,
              sort: 'expiry_date',
              expand: 'client_id',
              requestKey: 'dash_docs_expiring',
            }),
          emptyList,
        ),
        // 3a. Contas vencidas (apenas saídas/despesas ativas não pagas com data <= hoje)
        safeQuery(
          () =>
            pb.collection('transactions').getList(1, 200, {
              filter: `(is_active = true || is_active = null) && (paid_date = '' || paid_date = null) && type = 'saida' && account_type = 'pj' && date != '' && date <= '${todayStr}'`,
              sort: '-date',
              fields:
                'id,description,amount,type,date,category,category_group,account_type,is_active,paid_date',
              requestKey: 'dash_trans_overdue',
            }),
          emptyList,
        ),
        // 3b. Parcelas futuras agendadas (apenas saídas/despesas ativas não pagas com data > hoje)
        safeQuery(
          () =>
            pb.collection('transactions').getList(1, 200, {
              filter: `(is_active = true || is_active = null) && (paid_date = '' || paid_date = null) && type = 'saida' && account_type = 'pj' && date != '' && date > '${todayStr}'`,
              sort: 'date',
              fields: 'id,amount,date,type,account_type',
              requestKey: 'dash_trans_future',
            }),
          emptyList,
        ),
        // 4. Compromissos de hoje (se a coleção existir)
        safeQuery(
          () =>
            pb.collection('appointments').getList(1, 1, {
              filter: `start_date >= '${todayStr} 00:00:00' && start_date <= '${todayStr} 23:59:59'`,
              requestKey: 'dash_appts_today',
            }),
          emptyList,
        ),
        // 5. Tarefas pendentes
        safeQuery(
          () =>
            pb.collection('tasks').getList(1, 1, {
              filter: "status = 'pendente'",
              requestKey: 'dash_tasks_pending',
            }),
          emptyList,
        ),
        // 6. Docs recentes
        safeQuery(
          () =>
            pb.collection('documents').getList(1, 3, {
              sort: '-created',
              fields: 'id,name,created',
              requestKey: 'dash_recent_docs',
            }),
          emptyList,
        ),
        // 7. Appts recentes
        safeQuery(
          () =>
            pb.collection('appointments').getList(1, 3, {
              sort: '-created',
              fields: 'id,title,created',
              requestKey: 'dash_recent_appts',
            }),
          emptyList,
        ),
        // 8. Faturas em aberto
        safeQuery(
          () =>
            pb.collection('invoices').getList(1, 50, {
              filter: "status = 'pendente' || status = 'em_atraso'",
              sort: 'due_date',
              expand: 'client_id',
              requestKey: 'dash_open_invoices',
            }),
          emptyList,
        ),
        // 9. Tarefas vencidas
        safeQuery(
          () =>
            pb.collection('tasks').getList(1, 1, {
              filter: `status != 'concluido' && due_date != '' && due_date < '${todayStr}'`,
              requestKey: 'dash_tasks_overdue',
            }),
          emptyList,
        ),
      ])

      // Cálculo de MRR e Contratos Ativos
      let totalMrr = 0
      let activeCount = 0

      const safeContractItems = Array.isArray(contractsRes?.items) ? contractsRes.items : []
      const safeUserContractItems = Array.isArray(usersContractsRes?.items)
        ? usersContractsRes.items
        : []

      if (safeContractItems.length > 0) {
        safeContractItems.forEach((c) => {
          if (!c || typeof c !== 'object') return
          let val = 0
          try {
            val = Number(getContractFinalValue(c)) || 0
          } catch {
            val = 0
          }
          if (isNaN(val) || !isFinite(val) || val < 0) val = 0
          const period = String(c.billing_period || 'mensal').toLowerCase()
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
        safeUserContractItems.forEach((u) => {
          if (!u || typeof u !== 'object') return
          let val = Number(u.contract_value || 0)
          if (isNaN(val) || !isFinite(val) || val < 0) val = 0
          const period = String(u.billing_period || 'mensal').toLowerCase()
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

      // Atividades recentes combinadas
      const recentDocsItems = Array.isArray(recentDocsRes?.items) ? recentDocsRes.items : []
      const recentApptsItems = Array.isArray(recentApptsRes?.items) ? recentApptsRes.items : []

      const recentDocs = recentDocsItems.filter(Boolean).map((d) => ({
        id: d?.id || Math.random().toString(),
        type: 'document',
        title: d?.name || 'Documento',
        created: d?.created || '',
      }))
      const recentAppts = recentApptsItems.filter(Boolean).map((a) => ({
        id: a?.id || Math.random().toString(),
        type: 'appointment',
        title: a?.title || 'Compromisso',
        created: a?.created || '',
      }))
      const mergedActivity = [...recentDocs, ...recentAppts]
        .sort((a, b) => {
          const tA = parseSafeDateMillis(a?.created)
          const tB = parseSafeDateMillis(b?.created)
          return tB - tA
        })
        .slice(0, 5)

      // Faturas em aberto
      const openInvoicesItems = Array.isArray(openInvoicesRes?.items)
        ? openInvoicesRes.items.filter(Boolean)
        : []
      const openInvoicesTotal = openInvoicesItems.reduce((sum, inv) => {
        const val = Number(inv?.amount)
        return sum + (!isNaN(val) && isFinite(val) ? val : 0)
      }, 0)
      const upcomingInvoices = openInvoicesItems.slice(0, 3)

      // Contas vencidas (type = saida, date <= hoje, não pagas, ativas)
      const rawPendingTrans = Array.isArray(pendingTransRes?.items)
        ? pendingTransRes.items.filter(Boolean)
        : []
      const overdueTransFiltered = rawPendingTrans.filter((tx) => {
        if (!tx || typeof tx !== 'object') return false
        if (tx.is_active === false) return false
        if (tx.paid_date) return false
        if (tx.type && tx.type !== 'saida') return false
        // SOMENTE conta PJ (decisão do usuário); pessoal e sem account_type ficam fora.
        if (tx.account_type !== 'pj') return false
        if (!tx.date) return false
        const txDateStr = String(tx.date).slice(0, 10)
        return txDateStr <= todayStr
      })

      // Se houver exatamente 1 conta vencida, o total DEVE ser exatamente o valor específico dela
      const overdueTransCount = Number(pendingTransRes?.totalItems) || overdueTransFiltered.length
      const overdueTransTotal =
        overdueTransFiltered.length === 1
          ? Number(overdueTransFiltered[0]?.amount) || 0
          : overdueTransFiltered.reduce((sum, tx) => {
              const amt = Number(tx?.amount)
              return sum + (!isNaN(amt) && isFinite(amt) ? amt : 0)
            }, 0)

      // Parcelas futuras agendadas (type = saida, date > hoje, não pagas, ativas)
      const rawFutureTrans = Array.isArray(futureTransRes?.items)
        ? futureTransRes.items.filter(Boolean)
        : []
      const futureTransFiltered = rawFutureTrans.filter((tx) => {
        if (!tx || typeof tx !== 'object') return false
        if (tx.is_active === false) return false
        if (tx.paid_date) return false
        if (tx.type && tx.type !== 'saida') return false
        // SOMENTE conta PJ (decisão do usuário); pessoal e sem account_type ficam fora.
        if (tx.account_type !== 'pj') return false
        if (!tx.date) return false
        const txDateStr = String(tx.date).slice(0, 10)
        return txDateStr > todayStr
      })
      const futureTransCount = Number(futureTransRes?.totalItems) || futureTransFiltered.length
      const futureTransTotal =
        futureTransFiltered.length === 1
          ? Number(futureTransFiltered[0]?.amount) || 0
          : futureTransFiltered.reduce((sum, tx) => {
              const amt = Number(tx?.amount)
              return sum + (!isNaN(amt) && isFinite(amt) ? amt : 0)
            }, 0)

      setData({
        openInvoicesCount: Number(openInvoicesRes?.totalItems) || 0,
        openInvoicesTotal: !isNaN(openInvoicesTotal) ? openInvoicesTotal : 0,
        upcomingInvoices,
        activeContractsTotalMonthly: !isNaN(totalMrr) ? totalMrr : 0,
        activeContractsTotalCount: activeCount,
        overdueTasksCount: Number(overdueTasksRes?.totalItems) || 0,
        mrr: !isNaN(totalMrr) ? totalMrr : 0,
        activeContractsCount: activeCount,
        expiringDocsCount: Number(docsRes?.totalItems) || 0,
        expiringDocs: Array.isArray(docsRes?.items) ? docsRes.items.filter(Boolean) : [],
        pendingTransactions: overdueTransFiltered.slice(0, 5),
        pendingTransactionsCount: overdueTransCount,
        pendingTransactionsTotal: !isNaN(overdueTransTotal) ? overdueTransTotal : 0,
        futureTransactionsCount: futureTransCount,
        futureTransactionsTotal: !isNaN(futureTransTotal) ? futureTransTotal : 0,
        todayAppointmentsCount: Number(todayApptsRes?.totalItems) || 0,
        pendingTasksCount: Number(tasksRes?.totalItems) || 0,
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
  useRealtime('tasks', loadDashboardData)
  useRealtime('invoices', loadDashboardData)

  const safeUserName = (() => {
    try {
      const raw = user?.name || (user as any)?.email || 'Usuário'
      const parts = String(raw).trim().split(/\s+/)
      return parts[0] || 'Usuário'
    } catch {
      return 'Usuário'
    }
  })()

  return (
    <div className="space-y-8 animate-fade-in pb-12">
      {/* Welcome header isolado */}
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

      {/* 3 Widgets Resumidos no Topo com Boundary individual */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <ErrorBoundary inline fallbackTitle="Faturas em Aberto indisponível">
          <OpenInvoicesWidget
            count={data.openInvoicesCount}
            total={data.openInvoicesTotal}
            upcomingInvoices={data.upcomingInvoices}
            loading={loading}
            formatCurrency={formatCurrencySafe}
          />
        </ErrorBoundary>

        <ErrorBoundary inline fallbackTitle="Contratos Ativos indisponível">
          <ActiveContractsWidget
            count={data.activeContractsTotalCount}
            totalMonthly={data.activeContractsTotalMonthly}
            loading={loading}
            formatCurrency={formatCurrencySafe}
          />
        </ErrorBoundary>

        <ErrorBoundary inline fallbackTitle="Tarefas Vencidas indisponível">
          <OverdueTasksWidget count={data.overdueTasksCount} loading={loading} />
        </ErrorBoundary>
      </div>

      {/* Widgets Existentes Integrados (MRR, Docs Expirando, Transações Pendentes) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <ErrorBoundary inline fallbackTitle="MRR indisponível">
          <MrrWidget
            mrr={data.mrr}
            activeContractsCount={data.activeContractsCount}
            loading={loading}
            formatCurrency={formatCurrencySafe}
          />
        </ErrorBoundary>

        <ErrorBoundary inline fallbackTitle="Documentos a expirar indisponível">
          <ExpiringDocsSummaryCard count={data.expiringDocsCount} loading={loading} />
        </ErrorBoundary>

        <ErrorBoundary inline fallbackTitle="Transações Pendentes indisponível">
          <PendingTransactionsSummaryCard
            count={data.pendingTransactionsCount}
            total={data.pendingTransactionsTotal}
            futureCount={data.futureTransactionsCount}
            futureTotal={data.futureTransactionsTotal}
            loading={loading}
            formatCurrency={formatCurrencySafe}
          />
        </ErrorBoundary>
      </div>

      {/* Quick Status Strip com Compromissos e Tarefas */}
      <ErrorBoundary inline fallbackTitle="Resumo rápido indisponível">
        <QuickStatusStrip
          todayAppointmentsCount={data.todayAppointmentsCount}
          pendingTasksCount={data.pendingTasksCount}
        />
      </ErrorBoundary>

      {/* Seções Detalhadas: Listas de Documentos e Transações Vencidas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ErrorBoundary inline fallbackTitle="Lista de documentos a expirar indisponível">
          <ExpiringDocsDetailedList expiringDocs={data.expiringDocs} />
        </ErrorBoundary>

        <ErrorBoundary inline fallbackTitle="Lista de transações vencidas indisponível">
          <PendingTransactionsDetailedList
            pendingTransactions={data.pendingTransactions}
            formatCurrency={formatCurrencySafe}
          />
        </ErrorBoundary>
      </div>

      {/* Atividade Recente do Escritório */}
      <ErrorBoundary inline fallbackTitle="Atividade recente indisponível">
        <RecentActivityWidget recentActivity={data.recentActivity} />
      </ErrorBoundary>
    </div>
  )
}
