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
    const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun']
    const months: Array<{ month: string; previsto: number; realizado: number }> = []

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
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
      months.push({ month: monthNames[5 - i], previsto: fixedTotal, realizado: bankingTotal })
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
        <CardDescription>Contas fixas vs movimentações bancárias (últimos 6 meses)</CardDescription>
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
