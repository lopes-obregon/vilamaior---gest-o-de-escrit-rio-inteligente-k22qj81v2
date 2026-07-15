import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

const chartData = [
  { month: 'Jan', appointments: 40, documents: 24 },
  { month: 'Fev', appointments: 30, documents: 13 },
  { month: 'Mar', appointments: 20, documents: 48 },
  { month: 'Abr', appointments: 27, documents: 39 },
  { month: 'Mai', appointments: 18, documents: 48 },
  { month: 'Jun', appointments: 23, documents: 38 },
]

const config = {
  appointments: { label: 'Compromissos', color: 'hsl(var(--chart-1))' },
  documents: { label: 'Docs Processados', color: 'hsl(var(--chart-2))' },
}

export default function Resultados() {
  return (
    <div className="space-y-6 animate-fade-in">
      <h1 className="text-3xl font-bold text-slate-800">Resultados e Métricas</h1>

      <div className="grid gap-6">
        <Card className="shadow-sm border border-slate-200">
          <CardHeader>
            <CardTitle>Desempenho Geral</CardTitle>
            <CardDescription>
              Volume de agendamentos e documentos nos últimos 6 meses
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={config} className="h-[400px] w-full">
              <BarChart accessibilityLayer data={chartData}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={10} />
                <YAxis tickLine={false} axisLine={false} tickMargin={10} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="appointments" fill="var(--color-appointments)" radius={4} />
                <Bar dataKey="documents" fill="var(--color-documents)" radius={4} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
