import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

interface Props {
  users: any[]
}

const chartConfig = {
  receita: { label: 'Receita Prevista', color: 'hsl(var(--chart-1))' },
}

export function RevenueForecastChart({ users }: Props) {
  const data = useMemo(() => {
    const activeContracts = users.filter(
      (u) => u.role === 'client' && u.contract_status === 'ativo' && u.contract_value > 0,
    )
    const monthlyTotal = activeContracts.reduce((s, u) => s + (u.contract_value || 0), 0)
    const now = new Date()
    const months: Array<{ month: string; receita: number }> = []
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
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1)
      months.push({
        month: `${monthNames[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`,
        receita: monthlyTotal,
      })
    }
    return months
  }, [users])

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(v)

  return (
    <Card className="shadow-sm border border-slate-200">
      <CardHeader>
        <CardTitle>Previsão de Receita</CardTitle>
        <CardDescription>Projeção mensal baseada em contratos ativos</CardDescription>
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
            <Bar dataKey="receita" fill="var(--color-receita)" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
