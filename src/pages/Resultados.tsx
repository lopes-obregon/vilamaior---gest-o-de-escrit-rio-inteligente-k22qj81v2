import { useEffect, useState, useCallback } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card, CardContent } from '@/components/ui/card'
import { Users, Award, AlertTriangle, BarChart3 } from 'lucide-react'
import { useRealtime } from '@/hooks/use-realtime'
import { api } from '@/services/api'
import { getProductivityData, type ProductivityData, type DateRange } from '@/services/productivity'
import {
  DateRangePicker,
  getDefaultDateRange,
  type DateRangeValue,
} from '@/components/productivity/date-range-picker'
import { RankingChart } from '@/components/productivity/ranking-chart'
import { CategoryBreakdown } from '@/components/productivity/category-breakdown'
import { TrendChart } from '@/components/productivity/trend-chart'

export default function Resultados() {
  const [dateRange, setDateRange] = useState<DateRangeValue>(getDefaultDateRange())
  const [data, setData] = useState<ProductivityData | null>(null)
  const [loading, setLoading] = useState(true)
  const [employees, setEmployees] = useState<Array<{ id: string; name: string }>>([])

  const loadData = useCallback(() => {
    const range: DateRange = { start: dateRange.start, end: dateRange.end }
    setLoading(true)
    getProductivityData(range)
      .then(setData)
      .finally(() => setLoading(false))
  }, [dateRange.start, dateRange.end])

  useEffect(() => {
    loadData()
  }, [loadData])

  useRealtime('tasks', loadData)
  useRealtime('appointments', loadData)
  useRealtime('documents', loadData)

  useEffect(() => {
    api.getUsers().then((users) => {
      setEmployees(
        users
          .filter((u: any) => u.role === 'admin' || u.role === 'employee')
          .map((u: any) => ({ id: u.id, name: u.name || u.email })),
      )
    })
  }, [])

  const needsTrainingCount = data?.ranking.filter((r) => r.needsTraining).length || 0
  const topPerformer = data?.ranking[0]

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-slate-800">Resultados e Métricas</h1>
        <DateRangePicker value={dateRange} onChange={setDateRange} />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="shadow-sm border border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-blue-700" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Colaboradores</p>
              <p className="text-xl font-bold text-slate-800">{data?.ranking.length || 0}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-sm border border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-teal-100 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5 text-teal-700" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Média da Equipe</p>
              <p className="text-xl font-bold text-slate-800">
                {data?.teamAverage != null ? Number(data.teamAverage).toFixed(1) : '0.0'}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-sm border border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-yellow-100 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-yellow-700" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Destaque</p>
              <p className="text-lg font-bold text-slate-800 truncate">
                {topPerformer?.name || '-'}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-sm border border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-700" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Precisa Atenção</p>
              <p className="text-xl font-bold text-slate-800">{needsTrainingCount}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="ranking">
        <TabsList>
          <TabsTrigger value="ranking">Ranking & Performance</TabsTrigger>
          <TabsTrigger value="trends">Tendências</TabsTrigger>
        </TabsList>
        <TabsContent value="ranking" className="space-y-6">
          <RankingChart data={data} loading={loading} />
          <CategoryBreakdown data={data} loading={loading} />
        </TabsContent>
        <TabsContent value="trends">
          <TrendChart employees={employees} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
