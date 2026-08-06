import { useMemo, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { TrendingUp, TrendingDown, Wallet, Users, Building2, User } from 'lucide-react'
import { type Transaction } from '@/services/transactions'
import { RevenueForecastChart } from '@/components/finance/revenue-forecast-chart'
import { ExpenseComparisonChart } from '@/components/finance/expense-comparison-chart'

interface Props {
  transactions: Transaction[]
  users: any[]
}

export function FinancialDashboard({ transactions, users }: Props) {
  const [context, setContext] = useState<'pj' | 'pf'>('pj')

  const accountType = context === 'pj' ? 'pj' : 'pessoal'

  const totals = useMemo(() => {
    const now = new Date().toISOString().slice(0, 7)
    const ctxTx = transactions.filter((t) => t.account_type === accountType)
    const monthTx = ctxTx.filter((t) => t.date.startsWith(now))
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
  }, [transactions, users, context])

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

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
      label: context === 'pj' ? 'Receita Prevista' : 'Receita PF',
      value: context === 'pj' ? totals.receitaPrevista : 0,
      icon: Users,
      bg: 'bg-teal-100',
      color: 'text-teal-700',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant={context === 'pj' ? 'default' : 'outline'}
          onClick={() => setContext('pj')}
          className={context === 'pj' ? 'bg-blue-900 hover:bg-blue-800' : ''}
        >
          <Building2 className="w-4 h-4 mr-1" /> PJ (Empresa)
        </Button>
        <Button
          size="sm"
          variant={context === 'pf' ? 'default' : 'outline'}
          onClick={() => setContext('pf')}
          className={context === 'pf' ? 'bg-purple-900 hover:bg-purple-800' : ''}
        >
          <User className="w-4 h-4 mr-1" /> PF (Pessoal)
        </Button>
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
          <RevenueForecastChart users={users} transactions={ctxTx} />
          <ExpenseComparisonChart transactions={ctxTx} />
        </div>
      )}
      {context === 'pf' && (
        <Card className="shadow-sm border border-slate-200">
          <CardContent className="p-6">
            <ExpenseComparisonChart transactions={ctxTx} />
          </CardContent>
        </Card>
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
