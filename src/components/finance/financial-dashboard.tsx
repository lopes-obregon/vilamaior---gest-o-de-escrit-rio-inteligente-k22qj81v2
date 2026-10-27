import { useEffect, useMemo, useState, Component, type ReactNode, type ErrorInfo } from 'react'

class LocalFinanceErrorBoundary extends Component<
  { children: ReactNode; title?: string },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: ReactNode; title?: string }) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('LocalFinanceErrorBoundary caught an error:', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <Card className="border border-slate-200 bg-slate-50/50 p-6 text-center">
          <div className="space-y-2 py-4">
            <p className="text-sm font-semibold text-slate-700">
              {this.props.title || 'Painel temporariamente indisponível'}
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Não foi possível carregar este gráfico no momento. Os dados do sistema continuam
              íntegros.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => this.setState({ hasError: false, error: null })}
              className="text-xs mt-2"
            >
              Tentar Novamente
            </Button>
          </div>
        </Card>
      )
    }
    return this.props.children
  }
}
import { toYearMonth, toISODate, formatBRDate } from '@/lib/date-utils'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { TrendingUp, TrendingDown, Wallet, Users, Building2, User, FileCheck2 } from 'lucide-react'
import { type Transaction } from '@/services/transactions'
import { getInvoices, type Invoice } from '@/services/invoices'
import { calculateMonthNfseStats } from '@/services/nfse'
import { getContracts, type Contract } from '@/services/contracts'
import { getContractServices, type ContractServiceItem } from '@/services/contract-services'
import { ContractAuditDialog } from '@/components/finance/contract-audit-dialog'
import { RevenueForecastChart } from '@/components/finance/revenue-forecast-chart'
import { ExpenseComparisonChart } from '@/components/finance/expense-comparison-chart'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { deduplicateTransactions } from '@/services/finance-mapping'
import { cn } from '@/lib/utils'

interface Props {
  transactions: Transaction[]
  users: any[]
  pfEnabled?: boolean
}

const FULL_MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

type CardKind = 'saldo' | 'entradas' | 'saidas' | 'receita'

export function FinancialDashboard({ transactions, users, pfEnabled = false }: Props) {
  // PJ is the default/preferred context. PF is only reachable when enabled.
  const [context, setContext] = useState<'pj' | 'pf'>('pj')
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [contracts, setContracts] = useState<Contract[]>([])
  const [contractServices, setContractServices] = useState<ContractServiceItem[]>([])
  const [auditPrevistaOpen, setAuditPrevistaOpen] = useState(false)

  // Load invoices once + when a card is opened (so the status badges / overdue
  // promotion in the backend stay fresh). Kept separate from the transactions
  // data flow because invoices live in their own collection.
  const reloadInvoices = () => {
    getInvoices()
      .then(setInvoices)
      .catch(() => {})
  }
  useEffect(() => {
    reloadInvoices()
    getContracts()
      .then((cList) => {
        setContracts(cList || [])
        Promise.all((cList || []).map((c) => getContractServices(c.id).catch(() => [])))
          .then((allServices) => setContractServices(allServices.flat()))
          .catch(() => {})
      })
      .catch(() => {})
  }, [])

  // If the admin disables PF while it is active, drop back to PJ.
  useEffect(() => {
    if (!pfEnabled && context === 'pf') setContext('pj')
  }, [pfEnabled, context])

  const accountType = context === 'pj' ? 'pj' : 'pessoal'
  const currentYearMonth = new Date().toISOString().slice(0, 7)
  const activeMonth = selectedMonth || currentYearMonth || new Date().toISOString().slice(0, 7)

  const totals = useMemo(() => {
    const ctxTx = (transactions || []).filter((t) => (t.account_type || 'pj') === accountType)
    const monthTx = ctxTx.filter((t) => {
      if (!t?.date || typeof t.date !== 'string') return false
      return toYearMonth(t.date) === activeMonth
    })
    const entradas = monthTx
      .filter((t) => t?.type === 'entrada')
      .reduce((s, t) => s + (Number(t.amount) || 0), 0)
    const saidas = monthTx
      .filter((t) => t?.type === 'saida')
      .reduce((s, t) => s + (Number(t.amount) || 0), 0)
    const safeUsers = Array.isArray(users) ? users : []
    const contractByClientId = new Map<string, Contract>()
    for (const c of contracts || []) {
      if (!c?.client_id) continue
      const existing = contractByClientId.get(c.client_id)
      if (!existing || c.status === 'ativo' || existing.status !== 'ativo') {
        contractByClientId.set(c.client_id, c)
      }
    }

    const activeContracts =
      context === 'pj'
        ? safeUsers.filter((u) => {
            if (!u || u.role !== 'client') return false
            const linkedContract = contractByClientId.get(u.id)
            const effectiveStatus = linkedContract
              ? linkedContract.status || 'rascunho'
              : u.contract_status || 'ativo'
            if (effectiveStatus !== 'ativo') return false
            const contractVal =
              Number(linkedContract?.value) || Number(linkedContract?.monthly_fee) || 0
            const val = Number(u.contract_value) || contractVal
            return val > 0
          })
        : []
    const receitaPrevista = activeContracts.reduce((s, u) => {
      const linkedContract = contractByClientId.get(u.id)
      const contractVal = Number(linkedContract?.value) || Number(linkedContract?.monthly_fee) || 0
      const val = Number(u?.contract_value) || contractVal
      const period = u?.billing_period || 'mensal'
      if (period === 'anual') return s + val / 12
      if (period === 'trimestral') return s + val / 3
      return s + val
    }, 0)
    return {
      entradas,
      saidas,
      saldo: entradas - saidas,
      receitaPrevista,
      activeContracts: activeContracts.length,
    }
  }, [transactions, users, contracts, context, activeMonth])

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  const handleMonthSelect = (yearMonth: string) => {
    setSelectedMonth((prev) => (prev === yearMonth ? null : yearMonth))
  }

  const monthNames = [
    'Jan',
    'Fev',
    'Mar',
    'Abr',
    'Mai',
    'Jun',
    'Jul',
    'Ago',
    'Set',
    'Out',
    'Nov',
    'Dez',
  ]

  const selectedMonthLabel = (() => {
    if (!selectedMonth || typeof selectedMonth !== 'string' || !selectedMonth.includes('-')) {
      return null
    }
    const parts = selectedMonth.split('-')
    const m = parseInt(parts[1] || '', 10) - 1
    const y = parts[0] || ''
    if (isNaN(m) || m < 0 || m > 11) return selectedMonth
    const shortYear = y.length >= 4 ? y.slice(2) : y
    return `${monthNames[m] || parts[1]}/${shortYear}`
  })()

  const referenceMonthLabel = (() => {
    const safeMonth =
      activeMonth && typeof activeMonth === 'string' && activeMonth.includes('-')
        ? activeMonth
        : new Date().toISOString().slice(0, 7)
    const [y, m] = safeMonth.split('-')
    const idx = parseInt(m || '1', 10) - 1
    return `${FULL_MONTH_NAMES[idx] ?? m ?? 'Mês'}/${y || ''}`
  })()

  const ctxTx = (transactions || []).filter((t) => (t.account_type || 'pj') === accountType)

  const [activeCard, setActiveCard] = useState<CardKind | null>(null)

  // Detailed rows for the active card's modal — all filtered by the SAME context
  // (pj/pessoal) and reference month (activeMonth) as the cards above, and run
  // through deduplicateTransactions so duplicates are excluded just like in the
  // cards' totals.
  const monthTx = useMemo(
    () =>
      deduplicateTransactions(
        ctxTx.filter((t) => {
          if (!t?.date || typeof t.date !== 'string') return false
          return toYearMonth(t.date) === activeMonth
        }),
      ).sort((a, b) => {
        const dateA = toISODate(a.date || '') || '1970-01-01'
        const dateB = toISODate(b.date || '') || '1970-01-01'
        return dateA.localeCompare(dateB)
      }),
    [ctxTx, activeMonth],
  )

  const entradasTx = useMemo(() => monthTx.filter((t) => t.type === 'entrada'), [monthTx])
  const saidasTx = useMemo(() => monthTx.filter((t) => t.type === 'saida'), [monthTx])

  const activeContractsList = useMemo(() => {
    if (context !== 'pj') return []
    const contractByClientId = new Map<string, Contract>()
    for (const c of contracts || []) {
      if (!c?.client_id) continue
      const existing = contractByClientId.get(c.client_id)
      if (!existing || c.status === 'ativo' || existing.status !== 'ativo') {
        contractByClientId.set(c.client_id, c)
      }
    }

    return (Array.isArray(users) ? users : [])
      .filter((u) => {
        if (!u || u.role !== 'client') return false
        const linkedContract = contractByClientId.get(u.id)
        const effectiveStatus = linkedContract
          ? linkedContract.status || 'rascunho'
          : u.contract_status || 'ativo'
        if (effectiveStatus !== 'ativo') return false
        const contractVal =
          Number(linkedContract?.value) || Number(linkedContract?.monthly_fee) || 0
        const val = Number(u.contract_value) || contractVal
        return val > 0
      })
      .sort((a, b) => (a?.name || '').localeCompare(b?.name || ''))
      .map((u) => {
        const linkedContract = contractByClientId.get(u.id)
        const contractVal =
          Number(linkedContract?.value) || Number(linkedContract?.monthly_fee) || 0
        const val = Number(u.contract_value) || contractVal
        return {
          id: u.id,
          name: u.name || 'Sem nome',
          contract_value: val,
          contract_billing_day: Number(u.contract_billing_day) || 5,
          billing_period: u.billing_period || 'mensal',
        }
      })
  }, [users, contracts, context])

  const nfseStats = useMemo(() => {
    return calculateMonthNfseStats(invoices, activeMonth)
  }, [invoices, activeMonth])

  const cards: {
    label: string
    value: number
    icon: typeof Wallet | typeof FileCheck2
    bg: string
    color: string
    kind: CardKind
  }[] = [
    {
      label: 'Saldo do Mês',
      value: totals.saldo,
      icon: Wallet,
      bg: 'bg-blue-100',
      color: 'text-blue-700',
      kind: 'saldo',
    },
    {
      label: 'Entradas do Mês',
      value: totals.entradas,
      icon: TrendingUp,
      bg: 'bg-green-100',
      color: 'text-green-700',
      kind: 'entradas',
    },
    {
      label: 'Saídas do Mês',
      value: totals.saidas,
      icon: TrendingDown,
      bg: 'bg-red-100',
      color: 'text-red-700',
      kind: 'saidas',
    },
    {
      label: 'Receita Prevista',
      value: totals.receitaPrevista,
      icon: Users,
      bg: 'bg-teal-100',
      color: 'text-teal-700',
      kind: 'receita',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={context === 'pj' ? 'default' : 'outline'}
            onClick={() => {
              setContext('pj')
              setSelectedMonth(null)
            }}
            className={context === 'pj' ? 'bg-blue-900 hover:bg-blue-800' : ''}
          >
            <Building2 className="w-4 h-4 mr-1" /> PJ (Empresa)
          </Button>
          {pfEnabled && (
            <Button
              size="sm"
              variant={context === 'pf' ? 'default' : 'outline'}
              onClick={() => {
                setContext('pf')
                setSelectedMonth(null)
              }}
              className={context === 'pf' ? 'bg-purple-900 hover:bg-purple-800' : ''}
            >
              <User className="w-4 h-4 mr-1" /> PF (Pessoal)
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant="secondary"
            className="bg-slate-100 text-slate-700 border border-slate-200 px-3 py-1 text-xs font-medium"
            title="Mês de referência dos cards de resumo"
          >
            Mês de referência: {referenceMonthLabel}
          </Badge>
          {selectedMonthLabel && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setSelectedMonth(null)}
              className="text-amber-700 border-amber-300 bg-amber-50 hover:bg-amber-100"
            >
              Mês: {selectedMonthLabel} — Voltar ao atual
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map((c) => (
          <Card
            key={c.label}
            className="shadow-sm border border-slate-200 cursor-pointer transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 group"
            onClick={() => {
              if (c.kind === 'receita') {
                setAuditPrevistaOpen(true)
              } else {
                setActiveCard(c.kind)
              }
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                if (c.kind === 'receita') {
                  setAuditPrevistaOpen(true)
                } else {
                  setActiveCard(c.kind)
                }
              }
            }}
          >
            <CardContent className="p-5 flex items-center gap-4">
              <div
                className={`w-12 h-12 rounded-xl ${c.bg} flex items-center justify-center shrink-0`}
              >
                <c.icon className={`w-6 h-6 ${c.color}`} />
              </div>
              <div className="min-w-0">
                <p className="text-sm text-slate-500">{c.label}</p>
                <p className={`text-xl font-bold ${c.color} truncate`}>{fmt(c.value)}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Indicador de NFS-e no mês corrente */}
      <div className="bg-gradient-to-r from-teal-50/80 via-emerald-50/40 to-slate-50 border border-teal-200/80 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <FileCheck2 className="w-4 h-4" />
          </div>
          <div>
            <div className="font-semibold text-slate-800 flex items-center gap-1.5">
              <span>NFS-e Emitidas no Mês ({referenceMonthLabel})</span>
              <Badge
                variant="outline"
                className="bg-white text-teal-800 border-teal-300 text-[10px] font-mono"
              >
                {nfseStats.countEmitidas}{' '}
                {nfseStats.countEmitidas === 1 ? 'nota emitida' : 'notas emitidas'}
              </Badge>
              {nfseStats.countCanceladas > 0 && (
                <Badge
                  variant="outline"
                  className="bg-rose-50 text-rose-700 border-rose-200 text-[10px] font-mono"
                >
                  {nfseStats.countCanceladas} cancelada{nfseStats.countCanceladas > 1 ? 's' : ''}
                </Badge>
              )}
            </div>
            <p className="text-slate-500 text-[11px] mt-0.5">
              Registro manual de notas fiscais de serviço geradas nos portais municipais vinculadas
              às faturas.
            </p>
          </div>
        </div>
        <div className="text-right pl-2 sm:border-l sm:border-teal-200/60">
          <span className="text-[11px] text-slate-500 block">Total Faturado em NFS-e</span>
          <span className="font-bold text-base text-teal-800">{fmt(nfseStats.totalEmitidas)}</span>
        </div>
      </div>

      {context === 'pj' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <LocalFinanceErrorBoundary title="Receita Realizada vs. Prevista">
            <RevenueForecastChart
              users={users}
              contracts={contracts}
              transactions={transactions}
              invoices={invoices}
              selectedMonth={selectedMonth}
              onMonthSelect={setSelectedMonth}
            />
          </LocalFinanceErrorBoundary>
          <LocalFinanceErrorBoundary title="Entradas vs Saídas (Empresa)">
            <ExpenseComparisonChart
              transactions={ctxTx}
              accountType="pj"
              selectedMonth={selectedMonth}
              onMonthSelect={setSelectedMonth}
            />
          </LocalFinanceErrorBoundary>
        </div>
      )}
      {context === 'pf' && (
        <LocalFinanceErrorBoundary title="Entradas vs Saídas (Pessoal)">
          <ExpenseComparisonChart
            transactions={ctxTx}
            accountType="pessoal"
            selectedMonth={selectedMonth}
            onMonthSelect={handleMonthSelect}
          />
        </LocalFinanceErrorBoundary>
      )}

      {context === 'pj' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <strong>Princípio da Entidade:</strong> Toda receita de honorários ingressa
          obrigatoriamente no Contexto PJ. Transferências para PF apenas via Pró-Labore ou
          Distribuição de Lucros.
        </div>
      )}

      <CardDetailDialog
        open={activeCard !== null}
        onOpenChange={(v) => {
          if (!v) setActiveCard(null)
          else reloadInvoices()
        }}
        kind={activeCard}
        monthLabel={referenceMonthLabel}
        entradasTx={entradasTx}
        saidasTx={saidasTx}
        allTx={monthTx}
        contracts={activeContractsList}
        invoices={invoices}
        activeMonth={activeMonth}
        fmt={fmt}
      />

      <ContractAuditDialog
        open={auditPrevistaOpen}
        onOpenChange={setAuditPrevistaOpen}
        kind="prevista"
        users={users}
        contracts={contracts}
        contractServices={contractServices}
        transactions={transactions}
        invoices={invoices}
        activeMonth={activeMonth}
      />
    </div>
  )
}

/**
 * Detail dialog for the four summary cards. Renders the transactions (or active
 * contracts, for "Receita Prevista") that make up the clicked card's value,
 * using the same Table primitives as the rest of the finance module. All data
 * is already context (PJ/PF) + reference-month scoped and deduplicated by the
 * caller, matching exactly what the cards total.
 */
// Status tab keys shown in the transaction detail table.
type StatusTab = 'all' | 'pago' | 'pendente' | 'atrasado'

const TX_STATUS_CONFIG: Record<string, { label: string; className: string; rowClass: string }> = {
  pago: {
    label: 'Pago',
    className: 'bg-emerald-100 text-emerald-800 border-emerald-300 font-semibold',
    rowClass: 'bg-emerald-50/40',
  },
  pendente: {
    label: 'Pendente',
    className: 'bg-amber-100 text-amber-800 border-amber-300 font-semibold',
    rowClass: 'bg-amber-50/40',
  },
  atrasado: {
    label: 'Atrasado',
    className: 'bg-rose-100 text-rose-800 border-rose-300 font-semibold',
    rowClass: 'bg-rose-50/40',
  },
}

function CardDetailDialog({
  open,
  onOpenChange,
  kind,
  monthLabel,
  entradasTx,
  saidasTx,
  allTx,
  contracts,
  invoices,
  activeMonth,
  fmt,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: CardKind | null
  monthLabel: string
  entradasTx: Transaction[]
  saidasTx: Transaction[]
  allTx: Transaction[]
  contracts: {
    id: string
    name: string
    contract_value: number
    contract_billing_day: number
    billing_period?: string
  }[]
  invoices: Invoice[]
  activeMonth: string
  fmt: (v: number) => string
}) {
  const [statusTab, setStatusTab] = useState<StatusTab>('all')

  if (!kind) return null

  const isForecast = kind === 'receita'
  const isSaldo = kind === 'saldo'
  const isEntradas = kind === 'entradas'
  const rows = isForecast ? [] : isSaldo ? allTx : isEntradas ? entradasTx : saidasTx

  const cardLabel =
    kind === 'saldo'
      ? 'Saldo do Mês'
      : kind === 'entradas'
        ? 'Entradas do Mês'
        : kind === 'saidas'
          ? 'Saídas do Mês'
          : 'Receita Prevista'

  // Derive a status for each transaction row by looking up its linked invoice
  // (when present). Revenue transactions created from invoices carry the
  // invoice's status; everything else has no invoice status ("—").
  const todayStr = new Date().toISOString().slice(0, 10)
  const invoiceByTxId = new Map<string, Invoice>()
  const safeInvoices = Array.isArray(invoices) ? invoices : []
  for (const inv of safeInvoices) {
    if (inv?.transaction_id) invoiceByTxId.set(inv.transaction_id, inv)
  }
  const txStatus = (t: Transaction): 'pago' | 'pendente' | 'atrasado' | null => {
    if (!t?.id) return null
    const inv = invoiceByTxId.get(t.id)
    if (!inv) return null
    const status = (inv.status || '').toLowerCase()
    if (status === 'pago' || status === 'paga') return 'pago'
    if (status === 'cancelado' || status === 'cancelada') return null
    const due = toISODate(inv.due_date)
    if (status === 'em_atraso' || (status === 'pendente' && due && due < todayStr)) {
      return 'atrasado'
    }
    return 'pendente'
  }

  // Filter rows by the active status tab. "all" shows everything.
  const filteredRows = rows.filter((t) => {
    if (statusTab === 'all') return true
    const s = txStatus(t)
    if (statusTab === 'pago') return s === 'pago'
    if (statusTab === 'pendente') return s === 'pendente'
    return s === 'atrasado'
  })

  // Counts per tab for the segmented control badges.
  const counts = rows.reduce(
    (acc, t) => {
      acc.all++
      const s = txStatus(t)
      if (s === 'pago') acc.pago++
      else if (s === 'pendente') acc.pendente++
      else if (s === 'atrasado') acc.atrasado++
      return acc
    },
    { all: 0, pago: 0, pendente: 0, atrasado: 0 },
  )

  const total = isForecast
    ? (Array.isArray(contracts) ? contracts : []).reduce((s, c) => {
        const val = Number(c?.contract_value) || 0
        const period = c?.billing_period || 'mensal'
        if (period === 'anual') return s + val / 12
        if (period === 'trimestral') return s + val / 3
        return s + val
      }, 0)
    : isSaldo
      ? (Array.isArray(entradasTx) ? entradasTx : []).reduce(
          (s, t) => s + (Number(t?.amount) || 0),
          0,
        ) -
        (Array.isArray(saidasTx) ? saidasTx : []).reduce((s, t) => s + (Number(t?.amount) || 0), 0)
      : (Array.isArray(rows) ? rows : []).reduce((s, t) => s + (Number(t?.amount) || 0), 0)

  const isEmpty = isForecast ? contracts.length === 0 : filteredRows.length === 0

  const totalLabel = isForecast
    ? 'Total da receita prevista'
    : isSaldo
      ? 'Total líquido (entradas - saídas)'
      : isEntradas
        ? 'Total de entradas'
        : 'Total de saídas'

  const totalColor = isForecast
    ? 'text-teal-700'
    : isSaldo
      ? 'text-blue-700'
      : isEntradas
        ? 'text-green-700'
        : 'text-red-700'

  const description = isForecast
    ? `Contratos ativos (PJ) — ${monthLabel}`
    : `Lançamentos do mês de referência — ${monthLabel}`

  const statusTabs: { key: StatusTab; label: string }[] = [
    { key: 'all', label: 'Todos' },
    { key: 'pago', label: 'Pagos' },
    { key: 'pendente', label: 'Pendentes' },
    { key: 'atrasado', label: 'Atrasados' },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-800">
            Detalhamento: {cardLabel}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {isEmpty ? (
          <div className="py-12 text-center">
            <p className="text-slate-400">
              {isForecast
                ? 'Nenhum contrato ativo encontrado para este contexto.'
                : statusTab === 'all'
                  ? 'Nenhum lançamento para este mês de referência.'
                  : 'Nenhum lançamento neste status para este mês de referência.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {!isForecast && (
              <div className="flex flex-wrap items-center gap-1.5">
                {statusTabs.map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setStatusTab(tab.key)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                      statusTab === tab.key
                        ? 'border-blue-900 bg-blue-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                    )}
                  >
                    {tab.label}
                    <span
                      className={cn(
                        'rounded-full px-1.5 text-[10px] font-semibold',
                        statusTab === tab.key
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 text-slate-500',
                      )}
                    >
                      {counts[tab.key]}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="max-h-[400px] overflow-auto rounded-lg border border-slate-200">
              <Table>
                <TableHeader className="bg-slate-50 sticky top-0">
                  <TableRow>
                    {isForecast ? (
                      <>
                        <TableHead>Cliente</TableHead>
                        <TableHead>Periodicidade</TableHead>
                        <TableHead>Dia de Faturamento</TableHead>
                        <TableHead className="text-right">Valor Contrato</TableHead>
                        <TableHead className="text-right">Valor Mensal Equiv.</TableHead>
                      </>
                    ) : isSaldo ? (
                      <>
                        <TableHead>Data</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>Categoria</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Valor</TableHead>
                      </>
                    ) : (
                      <>
                        <TableHead>Data</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>Categoria</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Valor</TableHead>
                      </>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isForecast &&
                    contracts.map((c) => {
                      const val = c.contract_value || 0
                      const period = c.billing_period || 'mensal'
                      const monthlyEquiv =
                        period === 'anual' ? val / 12 : period === 'trimestral' ? val / 3 : val
                      return (
                        <TableRow key={c.id} className="hover:bg-slate-50/50">
                          <TableCell className="font-medium text-slate-800">{c.name}</TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                period === 'anual'
                                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                                  : period === 'trimestral'
                                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                                    : 'bg-blue-50 text-blue-700 border-blue-200'
                              }
                            >
                              {period.charAt(0).toUpperCase() + period.slice(1)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-slate-500">
                            Dia {c.contract_billing_day || 5}
                          </TableCell>
                          <TableCell className="text-right text-slate-600">{fmt(val)}</TableCell>
                          <TableCell className="text-right font-semibold text-teal-700">
                            {fmt(monthlyEquiv)}
                          </TableCell>
                        </TableRow>
                      )
                    })}

                  {!isForecast &&
                    filteredRows.map((t) => {
                      const s = txStatus(t)
                      const cfg = s ? TX_STATUS_CONFIG[s] : null
                      return (
                        <TableRow
                          key={t.id}
                          className={cn('hover:bg-slate-50/50', cfg ? cfg.rowClass : '')}
                        >
                          <TableCell className="text-slate-500">{formatBRDate(t.date)}</TableCell>
                          <TableCell className="font-medium text-slate-800">
                            {t.description && t.description.trim()
                              ? t.description
                              : 'Sem descrição'}
                          </TableCell>
                          <TableCell className="text-slate-500">
                            {t.category && t.category.trim() ? t.category : '—'}
                          </TableCell>
                          {isSaldo && (
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={
                                  t.type === 'entrada'
                                    ? 'text-green-700 border-green-300 bg-green-50'
                                    : 'text-red-700 border-red-300 bg-red-50'
                                }
                              >
                                {t.type === 'entrada' ? (
                                  <TrendingUp className="w-3 h-3 mr-1" />
                                ) : (
                                  <TrendingDown className="w-3 h-3 mr-1" />
                                )}
                                {t.type === 'entrada' ? 'Entrada' : 'Saída'}
                              </Badge>
                            </TableCell>
                          )}
                          <TableCell>
                            {cfg ? (
                              <Badge variant="outline" className={cfg.className}>
                                {cfg.label}
                              </Badge>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </TableCell>
                          <TableCell
                            className={`text-right font-semibold ${
                              isSaldo
                                ? t.type === 'entrada'
                                  ? 'text-green-700'
                                  : 'text-red-700'
                                : isEntradas
                                  ? 'text-green-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {isSaldo && t.type === 'saida' ? '-' : ''}
                            {fmt(Number(t.amount) || 0)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                </TableBody>
              </Table>
            </div>

            <div className="flex justify-between items-center px-3 py-2 bg-slate-50 rounded-lg">
              <span className="text-sm font-medium text-slate-600">{totalLabel}</span>
              <span className={`text-lg font-bold ${totalColor}`}>{fmt(total)}</span>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
