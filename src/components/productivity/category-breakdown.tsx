import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Legend } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { ProductivityData } from '@/services/productivity'

const categoryConfig = {
  tasks: { label: 'Tarefas', color: 'hsl(var(--chart-1))' },
  appointments: { label: 'Agendamentos', color: 'hsl(var(--chart-3))' },
  documents: { label: 'Documentos', color: 'hsl(var(--chart-2))' },
}

export function CategoryBreakdown({
  data,
  loading,
}: {
  data: ProductivityData | null
  loading: boolean
}) {
  if (loading || !data) {
    return <Skeleton className="h-[400px] w-full" />
  }

  if (data.categoryBreakdown.length === 0) {
    return (
      <Card className="shadow-sm border border-slate-200">
        <CardHeader>
          <CardTitle>Distribuição por Categoria</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-center text-slate-400 py-8">Sem dados para o período selecionado.</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="shadow-sm border border-slate-200">
      <CardHeader>
        <CardTitle>Distribuição por Categoria</CardTitle>
        <CardDescription>Divisão de atividades por colaborador no período</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={categoryConfig} className="h-[400px] w-full">
          <BarChart
            data={data.categoryBreakdown}
            layout="vertical"
            margin={{ left: 10, right: 20 }}
          >
            <CartesianGrid horizontal={false} strokeDasharray="3 3" />
            <XAxis type="number" tickLine={false} axisLine={false} tickMargin={10} />
            <YAxis
              dataKey="name"
              type="category"
              tickLine={false}
              axisLine={false}
              width={90}
              tick={{ fontSize: 12 }}
            />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Legend />
            <Bar dataKey="tasks" stackId="a" fill="var(--color-tasks)" />
            <Bar dataKey="appointments" stackId="a" fill="var(--color-appointments)" />
            <Bar
              dataKey="documents"
              stackId="a"
              fill="var(--color-documents)"
              radius={[0, 4, 4, 0]}
            />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
