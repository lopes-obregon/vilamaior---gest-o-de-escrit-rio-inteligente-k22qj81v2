import { useMemo } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { TrendingUp, TrendingDown, Wallet, Users } from 'lucide-react'
import { type Transaction } from '@/services/transactions'
import { RevenueForecastChart } from '@/components/finance/revenue-forecast-chart'
import { ExpenseComparisonChart } from '@/components/finance/expense-comparison-chart'

interface Props {
  transactions: Transaction[]
  users: any[]
}

export function FinancialDashboard({ transactions, users }: Props) {
  const totals = useMemo(() => {
    const now = new Date().toISOString().slice(0, 7)
    const monthTx = transactions.filter((t) => t.date.startsWith(now))
    const entradas = monthTx.filter((t) => t.type === 'entrada').reduce((s, t) => s + t.amount, 0)
    const saidas = monthTx.filter((t) => t.type === 'saida').reduce((s, t) => s + t.amount, 0)
    const activeContracts = users.filter(
      (u) => u.role === 'client' && u.contract_status === 'ativo' && u.contract_value > 0,
    )
    const receitaPrevista = activeContracts.reduce((s, u) => s + (u.contract_value || 0), 0)
    return {
      entradas,
      saidas,
      saldo: entradas - saidas,
      receitaPrevista,
      activeContracts: activeContracts.length,
    }
  }, [transactions, users])

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <RevenueForecastChart users={users} />
        <ExpenseComparisonChart transactions={transactions} />
      </div>
    </div>
  )
}
