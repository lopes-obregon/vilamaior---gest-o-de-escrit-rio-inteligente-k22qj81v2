import { useEffect, useMemo, useState } from 'react'
import { toYearMonth, toISODate, formatBRDate } from '@/lib/date-utils'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { TrendingUp, TrendingDown, Wallet, Users, Building2, User } from 'lucide-react'
import { type Transaction } from '@/services/transactions'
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

  // If the admin disables PF while it is active, drop back to PJ.
  useEffect(() => {
    if (!pfEnabled && context === 'pf') setContext('pj')
  }, [pfEnabled, context])

  const accountType = context === 'pj' ? 'pj' : 'pessoal'
  const currentYearMonth = new Date().toISOString().slice(0, 7)
  const activeMonth = selectedMonth ?? currentYearMonth

  const totals = useMemo(() => {
    const ctxTx = transactions.filter((t) => t.account_type === accountType)
    const monthTx = ctxTx.filter((t) => toYearMonth(t.date) === activeMonth)
    const entradas = monthTx.filter((t) => t.type === 'entrada').reduce((s, t) => s + t.amount, 0)
    const saidas = monthTx.filter((t) => t.type === 'saida').reduce((s, t) => s + t.amount, 0)
    const activeContracts =
      context === 'pj'
        ? users.filter(
            (u) => u.role === 'client' && u.contract_status === 'ativo' && u.contract_value > 0,
          )
        : []
    const receitaPrevista = activeContracts.reduce((s, u) => s + (u.contract_value || 0), 0)
    return {
      entradas,
      saidas,
      saldo: entradas - saidas,
      receitaPrevista,
      activeContracts: activeContracts.length,
    }
  }, [transactions, users, context, activeMonth])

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

  const selectedMonthLabel = selectedMonth
    ? `${monthNames[parseInt(selectedMonth.slice(5), 10) - 1]}/${selectedMonth.slice(2)}`
    : null

  const referenceMonthLabel = (() => {
    const [y, m] = activeMonth.split('-')
    const idx = parseInt(m, 10) - 1
    return `${FULL_MONTH_NAMES[idx] ?? m}/${y}`
  })()

  const ctxTx = transactions.filter((t) => t.account_type === accountType)

  const [activeCard, setActiveCard] = useState<CardKind | null>(null)

  // Detailed rows for the active card's modal — all filtered by the SAME context
  // (pj/pessoal) and reference month (activeMonth) as the cards above, and run
  // through deduplicateTransactions so duplicates are excluded just like in the
  // cards' totals.
  const monthTx = useMemo(
    () =>
      deduplicateTransactions(ctxTx.filter((t) => toYearMonth(t.date) === activeMonth)).sort(
        (a, b) => toISODate(a.date).localeCompare(toISODate(b.date)),
      ),
    [ctxTx, activeMonth],
  )

  const entradasTx = useMemo(() => monthTx.filter((t) => t.type === 'entrada'), [monthTx])
  const saidasTx = useMemo(() => monthTx.filter((t) => t.type === 'saida'), [monthTx])

  const activeContractsList = useMemo(
    () =>
      context === 'pj'
        ? users
            .filter(
              (u) => u.role === 'client' && u.contract_status === 'ativo' && u.contract_value > 0,
            )
            .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
        : [],
    [users, context],
  )

  const cards: {
    label: string
    value: number
    icon: typeof Wallet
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
            className="shadow-sm border border-slate-200 cursor-pointer transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            onClick={() => setActiveCard(c.kind)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                setActiveCard(c.kind)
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

      {context === 'pj' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <RevenueForecastChart
            users={users}
            transactions={ctxTx}
            selectedMonth={selectedMonth}
            onMonthSelect={handleMonthSelect}
          />
          <ExpenseComparisonChart
            transactions={ctxTx}
            accountType="pj"
            selectedMonth={selectedMonth}
            onMonthSelect={handleMonthSelect}
          />
        </div>
      )}
      {context === 'pf' && (
        <ExpenseComparisonChart
          transactions={ctxTx}
          accountType="pessoal"
          selectedMonth={selectedMonth}
          onMonthSelect={handleMonthSelect}
        />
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
        onOpenChange={(v) => !v && setActiveCard(null)}
        kind={activeCard}
        monthLabel={referenceMonthLabel}
        entradasTx={entradasTx}
        saidasTx={saidasTx}
        allTx={monthTx}
        contracts={activeContractsList}
        fmt={fmt}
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
function CardDetailDialog({
  open,
  onOpenChange,
  kind,
  monthLabel,
  entradasTx,
  saidasTx,
  allTx,
  contracts,
  fmt,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: CardKind | null
  monthLabel: string
  entradasTx: Transaction[]
  saidasTx: Transaction[]
  allTx: Transaction[]
  contracts: { id: string; name: string; contract_value: number; contract_billing_day: number }[]
  fmt: (v: number) => string
}) {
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

  const total = isForecast
    ? contracts.reduce((s, c) => s + (c.contract_value || 0), 0)
    : isSaldo
      ? entradasTx.reduce((s, t) => s + t.amount, 0) - saidasTx.reduce((s, t) => s + t.amount, 0)
      : rows.reduce((s, t) => s + t.amount, 0)

  const isEmpty = isForecast ? contracts.length === 0 : rows.length === 0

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
                : 'Nenhum lançamento para este mês de referência.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="max-h-[400px] overflow-auto rounded-lg border border-slate-200">
              <Table>
                <TableHeader className="bg-slate-50 sticky top-0">
                  <TableRow>
                    {isForecast ? (
                      <>
                        <TableHead>Cliente</TableHead>
                        <TableHead>Dia de Faturamento</TableHead>
                        <TableHead className="text-right">Valor Mensal</TableHead>
                      </>
                    ) : isSaldo ? (
                      <>
                        <TableHead>Data</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>Categoria</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead className="text-right">Valor</TableHead>
                      </>
                    ) : (
                      <>
                        <TableHead>Data</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>Categoria</TableHead>
                        <TableHead className="text-right">Valor</TableHead>
                      </>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isForecast &&
                    contracts.map((c) => (
                      <TableRow key={c.id} className="hover:bg-slate-50/50">
                        <TableCell className="font-medium text-slate-800">{c.name}</TableCell>
                        <TableCell className="text-slate-500">
                          Dia {c.contract_billing_day || 5}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-teal-700">
                          {fmt(c.contract_value || 0)}
                        </TableCell>
                      </TableRow>
                    ))}

                  {!isForecast &&
                    rows.map((t) => (
                      <TableRow key={t.id} className="hover:bg-slate-50/50">
                        <TableCell className="text-slate-500">{formatBRDate(t.date)}</TableCell>
                        <TableCell className="font-medium text-slate-800">
                          {t.description}
                        </TableCell>
                        <TableCell className="text-slate-500">{t.category || '-'}</TableCell>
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
                          {fmt(t.amount)}
                        </TableCell>
                      </TableRow>
                    ))}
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
