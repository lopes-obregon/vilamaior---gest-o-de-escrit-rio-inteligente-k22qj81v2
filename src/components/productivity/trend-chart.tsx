import { useState, useEffect } from 'react'
import { Line, LineChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Label } from '@/components/ui/label'
import { getTrendData, type TrendPoint } from '@/services/productivity'

const trendConfig = {
  score: { label: 'Pontuação', color: 'hsl(var(--chart-1))' },
}

export function TrendChart({ employees }: { employees: Array<{ id: string; name: string }> }) {
  const [selected, setSelected] = useState<string>('team')
  const [trend, setTrend] = useState<TrendPoint[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    getTrendData(selected as 'team' | string)
      .then(setTrend)
      .finally(() => setLoading(false))
  }, [selected])

  return (
    <Card className="shadow-sm border border-slate-200">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <CardTitle>Tendência de Produtividade</CardTitle>
            <CardDescription>Evolução nos últimos 6 meses</CardDescription>
          </div>
          <div>
            <Label className="text-xs text-slate-500 mb-1 block">Colaborador</Label>
            <Select value={selected} onValueChange={setSelected}>
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="team">Equipe (Todos)</SelectItem>
                {employees.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-[350px] w-full" />
        ) : (
          <ChartContainer config={trendConfig} className="h-[350px] w-full">
            <LineChart data={trend}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={10} />
              <YAxis tickLine={false} axisLine={false} tickMargin={10} allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Line
                type="monotone"
                dataKey="score"
                stroke="var(--color-score)"
                strokeWidth={2}
                dot={{ r: 4 }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}
