import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Legend } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { type Transaction } from '@/services/transactions'

interface Props {
  users: any[]
  transactions: Transaction[]
}

const chartConfig = {
  realizado: { label: 'Receita Realizada', color: 'hsl(var(--chart-1))' },
  previsto: { label: 'Receita Prevista', color: 'hsl(var(--chart-2))' },
}

export function RevenueForecastChart({ users, transactions }: Props) {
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

    const activeContracts = users.filter(
      (u) => u.role === 'client' && u.contract_status === 'ativo' && u.contract_value > 0,
    )
    const monthlyProjected = activeContracts.reduce((s, u) => s + (u.contract_value || 0), 0)

    const dates = transactions.map((t) => new Date(t.date + 'T00:00:00'))
    const earliest =
      dates.length > 0
        ? new Date(Math.min(...dates.map((d) => d.getTime())))
        : new Date(now.getFullYear(), now.getMonth(), 1)

    const months: Array<{ month: string; realizado: number; previsto: number }> = []
    const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    let d = new Date(earliest.getFullYear(), earliest.getMonth(), 1)

    while (d <= currentMonth) {
      const yearMonth = d.toISOString().slice(0, 7)
      const actualRevenue = transactions
        .filter((t) => t.type === 'entrada' && t.date.startsWith(yearMonth))
        .reduce((s, t) => s + t.amount, 0)
      months.push({
        month: `${monthNames[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`,
        realizado: actualRevenue,
        previsto: d.getTime() === currentMonth.getTime() ? monthlyProjected : 0,
      })
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1)
    }

    for (let i = 1; i <= 6; i++) {
      const fd = new Date(now.getFullYear(), now.getMonth() + i, 1)
      months.push({
        month: `${monthNames[fd.getMonth()]}/${String(fd.getFullYear()).slice(2)}`,
        realizado: 0,
        previsto: monthlyProjected,
      })
    }

    return months
  }, [users, transactions])

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(v)

  return (
    <Card className="shadow-sm border border-slate-200">
      <CardHeader>
        <CardTitle>Receita: Realizado vs Previsão</CardTitle>
        <CardDescription>
          Receita histórica realizada + projeção mensal baseada em contratos ativos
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
            <Bar dataKey="realizado" fill="var(--color-realizado)" radius={[6, 6, 0, 0]} />
            <Bar dataKey="previsto" fill="var(--color-previsto)" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
