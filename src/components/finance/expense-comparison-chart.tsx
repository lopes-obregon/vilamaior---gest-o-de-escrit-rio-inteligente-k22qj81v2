import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Legend } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { type Transaction } from '@/services/transactions'

interface Props {
  transactions: Transaction[]
}

const chartConfig = {
  previsto: { label: 'Contas Fixas (Previsto)', color: 'hsl(var(--chart-2))' },
  realizado: { label: 'Movimentações (Realizado)', color: 'hsl(var(--chart-3))' },
}

export function ExpenseComparisonChart({ transactions }: Props) {
  const data = useMemo(() => {
    const now = new Date()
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

    const dates = transactions.map((t) => new Date(t.date + 'T00:00:00'))
    const earliest =
      dates.length > 0
        ? new Date(Math.min(...dates.map((d) => d.getTime())))
        : new Date(now.getFullYear(), now.getMonth() - 5, 1)

    const months: Array<{ month: string; previsto: number; realizado: number }> = []
    const endMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    let d = new Date(earliest.getFullYear(), earliest.getMonth(), 1)

    while (d <= endMonth) {
      const yearMonth = d.toISOString().slice(0, 7)
      const fixedTotal = transactions
        .filter(
          (t) =>
            t.category_group === 'fixed_expense' &&
            t.type === 'saida' &&
            t.date.startsWith(yearMonth),
        )
        .reduce((s, t) => s + t.amount, 0)
      const bankingTotal = transactions
        .filter(
          (t) =>
            t.category_group === 'banking' && t.type === 'saida' && t.date.startsWith(yearMonth),
        )
        .reduce((s, t) => s + t.amount, 0)
      months.push({
        month: `${monthNames[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`,
        previsto: fixedTotal,
        realizado: bankingTotal,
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
        <CardTitle>Despesas: Previsto vs Realizado</CardTitle>
        <CardDescription>
          Contas fixas vs movimentações bancárias (histórico completo)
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
            <Bar dataKey="previsto" fill="var(--color-previsto)" radius={[4, 4, 0, 0]} />
            <Bar dataKey="realizado" fill="var(--color-realizado)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
