import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Line, LineChart } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Trophy, CheckCircle2, Calendar, FileText } from 'lucide-react'
import {
  getProductivityRanking,
  getFinancialChart,
  getOperationalChart,
  type ProductivityRow,
} from '@/services/productivity'

interface FinancialChartRow {
  month: string
  entradas: number
  saidas: number
}

interface OperationalChartRow {
  month: string
  tasks: number
  appointments: number
}

export default function Resultados() {
  const [ranking, setRanking] = useState<ProductivityRow[]>([])
  const [finChart, setFinChart] = useState<FinancialChartRow[]>([])
  const [opChart, setOpChart] = useState<OperationalChartRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([getProductivityRanking(), getFinancialChart(), getOperationalChart()])
      .then(([r, f, o]) => {
        setRanking(r)
        setFinChart(f)
        setOpChart(o)
      })
      .finally(() => setLoading(false))
  }, [])

  const finConfig = {
    entradas: { label: 'Entradas', color: 'hsl(var(--chart-1))' },
    saidas: { label: 'Saídas', color: 'hsl(var(--chart-2))' },
  }

  const opConfig = {
    tasks: { label: 'Tarefas', color: 'hsl(var(--chart-1))' },
    appointments: { label: 'Agendamentos', color: 'hsl(var(--chart-3))' },
  }

  const maxTotal = ranking.length > 0 ? ranking[0].total : 1

  return (
    <div className="space-y-6 animate-fade-in">
      <h1 className="text-3xl font-bold text-slate-800">Resultados e Métricas</h1>

      <div className="grid gap-6">
        <Card className="shadow-sm border border-slate-200">
          <CardHeader>
            <CardTitle>Fluxo Financeiro</CardTitle>
            <CardDescription>Entradas e saídas dos últimos meses</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-[400px] w-full" />
            ) : (
              <ChartContainer config={finConfig} className="h-[400px] w-full">
                <BarChart accessibilityLayer data={finChart}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={10} />
                  <YAxis tickLine={false} axisLine={false} tickMargin={10} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="entradas" fill="var(--color-entradas)" radius={4} />
                  <Bar dataKey="saidas" fill="var(--color-saidas)" radius={4} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm border border-slate-200">
          <CardHeader>
            <CardTitle>Volume Operacional</CardTitle>
            <CardDescription>Tarefas e agendamentos ao longo do tempo</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-[300px] w-full" />
            ) : (
              <ChartContainer config={opConfig} className="h-[300px] w-full">
                <LineChart accessibilityLayer data={opChart}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={10} />
                  <YAxis tickLine={false} axisLine={false} tickMargin={10} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Line
                    type="monotone"
                    dataKey="tasks"
                    stroke="var(--color-tasks)"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="appointments"
                    stroke="var(--color-appointments)"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm border border-slate-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-yellow-500" />
              Ranking de Produtividade
            </CardTitle>
            <CardDescription>
              Membros mais ativos com base em tarefas concluídas, agendamentos e documentos
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-[200px] w-full" />
            ) : (
              <div className="space-y-4">
                {ranking.map((row, idx) => (
                  <div key={row.userId} className="flex items-center gap-4">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${
                        idx === 0
                          ? 'bg-yellow-100 text-yellow-700'
                          : idx === 1
                            ? 'bg-slate-200 text-slate-700'
                            : idx === 2
                              ? 'bg-orange-100 text-orange-700'
                              : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {idx + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium text-slate-800 truncate">{row.name}</span>
                        <span className="text-sm font-bold text-slate-700">{row.total} ações</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500">
                        <span className="flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-green-600" />
                          {row.tasksCompleted} tarefas
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-blue-600" />
                          {row.appointmentsCreated} agendamentos
                        </span>
                      </div>
                      <div className="mt-1 w-full bg-slate-100 rounded-full h-2">
                        <div
                          className="bg-teal-500 h-2 rounded-full transition-all duration-500"
                          style={{ width: `${maxTotal > 0 ? (row.total / maxTotal) * 100 : 0}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
                {ranking.length === 0 && (
                  <p className="text-center text-slate-400 py-8">
                    Sem dados de produtividade ainda.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
