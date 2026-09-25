import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Cell, ReferenceLine } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Trophy, AlertCircle, CheckCircle2, Calendar, FileText } from 'lucide-react'
import type { ProductivityData } from '@/services/productivity'

const rankingConfig = {
  total: { label: 'Pontuação', color: 'hsl(var(--chart-1))' },
}

export function RankingChart({
  data,
  loading,
}: {
  data: ProductivityData | null
  loading: boolean
}) {
  if (loading || !data) {
    return <Skeleton className="h-[450px] w-full" />
  }

  const { ranking, teamAverage } = data

  return (
    <Card className="shadow-sm border border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-yellow-500" />
          Ranking de Produtividade
        </CardTitle>
        <CardDescription>
          Média da equipe:{' '}
          <span className="font-semibold text-red-600">
            {Number(teamAverage || 0).toFixed(1)} pontos
          </span>{' '}
          — linha tracejada indica a média
        </CardDescription>
      </CardHeader>
      <CardContent>
        {ranking.length === 0 ? (
          <p className="text-center text-slate-400 py-12">
            Sem dados de produtividade para o período.
          </p>
        ) : (
          <>
            <ChartContainer config={rankingConfig} className="h-[300px] w-full">
              <BarChart data={ranking} layout="vertical" margin={{ left: 10, right: 20 }}>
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
                <ReferenceLine
                  x={teamAverage}
                  stroke="#ef4444"
                  strokeDasharray="5 5"
                  label={{ value: 'Média', position: 'top', fill: '#ef4444', fontSize: 11 }}
                />
                <Bar dataKey="total" radius={4}>
                  {ranking.map((row) => (
                    <Cell key={row.userId} fill={row.needsTraining ? '#f87171' : '#14b8a6'} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>

            <div className="mt-4 space-y-3">
              {ranking.map((row, idx) => (
                <div key={row.userId} className="flex items-center gap-3 text-sm">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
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
                      <span className="font-bold text-slate-700">{row.total} pts</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-green-600" />
                        {row.tasksCompleted} tarefas
                      </span>
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-blue-600" />
                        {row.appointmentsCompleted} agendamentos
                      </span>
                      <span className="flex items-center gap-1">
                        <FileText className="w-3 h-3 text-purple-600" />
                        {row.documentsCount} documentos
                      </span>
                    </div>
                  </div>
                  {row.needsTraining && (
                    <Badge variant="secondary" className="bg-amber-100 text-amber-800 shrink-0">
                      <AlertCircle className="w-3 h-3 mr-1" />
                      Capacitação
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
