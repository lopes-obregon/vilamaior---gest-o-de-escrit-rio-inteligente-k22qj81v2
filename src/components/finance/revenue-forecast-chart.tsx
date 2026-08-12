import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Legend, Cell } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { type Transaction } from '@/services/transactions'
import {
  ChartDetailModal,
  type ModalTransaction,
  type ModalForecastItem,
} from '@/components/finance/chart-detail-modal'

interface Props {
  users: any[]
  transactions: Transaction[]
  selectedMonth?: string | null
  onMonthSelect?: (yearMonth: string) => void
}

const chartConfig = {
  realizado: { label: 'Receita Realizada', color: 'hsl(var(--chart-1))' },
  previsto: { label: 'Receita Prevista', color: 'hsl(var(--chart-2))' },
}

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

interface ModalState {
  monthLabel: string
  seriesLabel: string
  yearMonth: string
  isForecast: boolean
}

export function RevenueForecastChart({ users, transactions, selectedMonth, onMonthSelect }: Props) {
  const [modal, setModal] = useState<ModalState | null>(null)

  const activeContracts = useMemo(
    () =>
      users.filter(
        (u) => u.role === 'client' && u.contract_status === 'ativo' && u.contract_value > 0,
      ),
    [users],
  )

  const data = useMemo(() => {
    const now = new Date()
    const monthlyProjected = activeContracts.reduce((s, u) => s + (u.contract_value || 0), 0)

    const dates = transactions.map((t) => new Date(t.date + 'T00:00:00'))
    const earliest =
      dates.length > 0
        ? new Date(Math.min(...dates.map((d) => d.getTime())))
        : new Date(now.getFullYear(), now.getMonth(), 1)

    const months: Array<{ month: string; yearMonth: string; realizado: number; previsto: number }> =
      []
    const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    let d = new Date(earliest.getFullYear(), earliest.getMonth(), 1)

    while (d <= currentMonth) {
      const yearMonth = d.toISOString().slice(0, 7)
      const actualRevenue = transactions
        .filter((t) => t.type === 'entrada' && t.date.startsWith(yearMonth))
        .reduce((s, t) => s + t.amount, 0)
      months.push({
        month: `${monthNames[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`,
        yearMonth,
        realizado: actualRevenue,
        previsto: d.getTime() === currentMonth.getTime() ? monthlyProjected : 0,
      })
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1)
    }

    for (let i = 1; i <= 6; i++) {
      const fd = new Date(now.getFullYear(), now.getMonth() + i, 1)
      months.push({
        month: `${monthNames[fd.getMonth()]}/${String(fd.getFullYear()).slice(2)}`,
        yearMonth: `${fd.getFullYear()}-${String(fd.getMonth() + 1).padStart(2, '0')}`,
        realizado: 0,
        previsto: monthlyProjected,
      })
    }

    return months
  }, [users, transactions, activeContracts])

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(v)

  const handleBarClick = (payload: any, series: 'realizado' | 'previsto') => {
    if (!payload) return
    const ym = payload.yearMonth
    if (ym && onMonthSelect) {
      onMonthSelect(ym)
    }
    setModal({
      monthLabel: payload.month,
      seriesLabel: series === 'realizado' ? 'Realizado' : 'Previsto',
      yearMonth: ym,
      isForecast: series === 'previsto',
    })
  }

  const modalTransactions: ModalTransaction[] | undefined = modal
    ? transactions
        .filter((t) => t.type === 'entrada' && t.date.startsWith(modal.yearMonth))
        .map((t) => ({
          id: t.id,
          description: t.description,
          category: t.category,
          type: t.type,
          date: t.date,
          amount: t.amount,
        }))
        .sort((a, b) => a.date.localeCompare(b.date))
    : undefined

  const modalForecastItems: ModalForecastItem[] | undefined = modal
    ? activeContracts.map((u) => ({
        id: u.id,
        name: u.name,
        contract_value: u.contract_value || 0,
        contract_billing_day: u.contract_billing_day || 5,
      }))
    : undefined

  return (
    <>
      <Card className="shadow-sm border border-slate-200">
        <CardHeader>
          <CardTitle>Receita: Realizado vs Previsão</CardTitle>
          <CardDescription>
            Receita histórica realizada + projeção mensal baseada em contratos ativos. Clique nas
            barras para detalhes.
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
              <Bar
                dataKey="realizado"
                fill="var(--color-realizado)"
                radius={[6, 6, 0, 0]}
                onClick={(data: any) => handleBarClick(data?.payload ?? data, 'realizado')}
                style={{ cursor: 'pointer' }}
              >
                {data.map((entry) => (
                  <Cell
                    key={entry.yearMonth}
                    fill="var(--color-realizado)"
                    stroke={entry.yearMonth === selectedMonth ? 'hsl(var(--primary))' : 'none'}
                    strokeWidth={entry.yearMonth === selectedMonth ? 3 : 0}
                  />
                ))}
              </Bar>
              <Bar
                dataKey="previsto"
                fill="var(--color-previsto)"
                radius={[6, 6, 0, 0]}
                onClick={(data: any) => handleBarClick(data?.payload ?? data, 'previsto')}
                style={{ cursor: 'pointer' }}
              >
                {data.map((entry) => (
                  <Cell
                    key={entry.yearMonth}
                    fill="var(--color-previsto)"
                    stroke={entry.yearMonth === selectedMonth ? 'hsl(var(--primary))' : 'none'}
                    strokeWidth={entry.yearMonth === selectedMonth ? 3 : 0}
                  />
                ))}
              </Bar>
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <ChartDetailModal
        open={!!modal}
        onOpenChange={(v) => !v && setModal(null)}
        monthLabel={modal?.monthLabel ?? ''}
        seriesLabel={modal?.seriesLabel ?? ''}
        transactions={modal?.isForecast ? undefined : modalTransactions}
        forecastItems={modal?.isForecast ? modalForecastItems : undefined}
        isForecast={modal?.isForecast}
      />
    </>
  )
}
