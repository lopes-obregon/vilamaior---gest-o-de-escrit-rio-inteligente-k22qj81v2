import { useEffect, useMemo, useState } from 'react'
import { toYearMonth } from '@/lib/date-utils'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { TrendingUp, TrendingDown, Wallet, Users, Building2, User } from 'lucide-react'
import { type Transaction } from '@/services/transactions'
import { RevenueForecastChart } from '@/components/finance/revenue-forecast-chart'
import { ExpenseComparisonChart } from '@/components/finance/expense-comparison-chart'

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

  const cards = [
    {
      label: 'Saldo do Mês',
      value: totals.saldo,
      icon: Wallet,
      bg: 'bg-blue-100',
      color: 'text-blue-700',
    },
    {
      label: 'Entradas do Mês',
      value: totals.entradas,
      icon: TrendingUp,
      bg: 'bg-green-100',
      color: 'text-green-700',
    },
    {
      label: 'Saídas do Mês',
      value: totals.saidas,
      icon: TrendingDown,
      bg: 'bg-red-100',
      color: 'text-red-700',
    },
    {
      label: 'Receita Prevista',
      value: totals.receitaPrevista,
      icon: Users,
      bg: 'bg-teal-100',
      color: 'text-teal-700',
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
          <Card key={c.label} className="shadow-sm border border-slate-200">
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
    </div>
  )
}
