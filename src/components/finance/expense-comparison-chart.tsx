import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Legend } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { type Transaction } from '@/services/transactions'

interface Props {
  transactions: Transaction[]
  accountType?: 'pj' | 'pessoal'
}

const chartConfig = {
  previsto: { label: 'Contas Fixas (Previsto)', color: 'hsl(var(--chart-2))' },
  realizado: { label: 'Movimentações (Realizado)', color: 'hsl(var(--chart-3))' },
  pessoal: { label: 'Despesas Pessoais', color: 'hsl(var(--chart-5))' },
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

function buildMonthRange(transactions: Transaction[], now: Date) {
  const dates = transactions.map((t) => new Date(t.date + 'T00:00:00'))
  const earliest =
    dates.length > 0
      ? new Date(Math.min(...dates.map((d) => d.getTime())))
      : new Date(now.getFullYear(), now.getMonth() - 5, 1)
  return { earliest, endMonth: new Date(now.getFullYear(), now.getMonth(), 1) }
}

export function ExpenseComparisonChart({ transactions, accountType }: Props) {
  const isPersonal = accountType === 'pessoal'

  const data = useMemo(() => {
    const now = new Date()
    const { earliest, endMonth } = buildMonthRange(transactions, now)
    const months: Array<{ month: string; previsto: number; realizado: number; pessoal: number }> =
      []
    let d = new Date(earliest.getFullYear(), earliest.getMonth(), 1)

    while (d <= endMonth) {
      // Correção 1: Montagem manual do YYYY-MM para evitar bugs de conversão UTC do toISOString()
      const yyyy = d.getFullYear()
      const mm = String(d.getMonth() + 1).padStart(2, '0')
      const yearMonth = `${yyyy}-${mm}`

      const fixedTotal = transactions
        .filter(
          (t) =>
            t.category_group === 'fixed_expense' &&
            t.type === 'saida' &&
            t.date.startsWith(yearMonth),
        )
        .reduce((s, t) => s + t.amount, 0)

      // Correção 2: Pega todas as saídas reais (excluindo as puramente previstas/fixas)
      // para garantir que lançamentos do CSV sem tag 'banking' apareçam
      const bankingTotal = transactions
        .filter(
          (t) =>
            t.category_group !== 'fixed_expense' && // Conta o que não é previsão
            t.type === 'saida' &&
            t.date.startsWith(yearMonth),
        )
        .reduce((s, t) => s + t.amount, 0)

      const allSaidaTotal = transactions
        .filter((t) => t.type === 'saida' && t.date.startsWith(yearMonth))
        .reduce((s, t) => s + t.amount, 0)

      months.push({
        month: `${monthNames[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`,
        previsto: fixedTotal,
        realizado: bankingTotal,
        pessoal: allSaidaTotal,
      })

      d = new Date(d.getFullYear(), d.getMonth() + 1, 1)
    }
    return months
  }, [transactions])

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(v)

  return (
    <Card className="shadow-sm border border-slate-200">
      <CardHeader>
        <CardTitle>
          {isPersonal
            ? 'Despesas Pessoais (Histórico Completo)'
            : 'Despesas: Previsto vs Realizado'}
        </CardTitle>
        <CardDescription>
          {isPersonal
            ? 'Todas as despesas pessoais por mês (histórico completo)'
            : 'Contas fixas vs movimentações bancárias (histórico completo)'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={chartConfig} className="h-[300px] w-full">
          <BarChart data={data}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={10} />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              tickFormatter={(v) => fmt(v)}
            />
            <ChartTooltip content={<ChartTooltipContent />} formatter={(v: number) => fmt(v)} />
            <Legend />
            {isPersonal ? (
              <Bar dataKey="pessoal" fill="var(--color-pessoal)" radius={[4, 4, 0, 0]} />
            ) : (
              <>
                <Bar dataKey="previsto" fill="var(--color-previsto)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="realizado" fill="var(--color-realizado)" radius={[4, 4, 0, 0]} />
              </>
            )}
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
