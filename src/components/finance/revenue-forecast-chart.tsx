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
import { toYearMonth, toISODate, shortMonthLabel, MONTH_NAMES } from '@/lib/date-utils'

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

interface ModalState {
  monthLabel: string
  seriesLabel: string
  yearMonth: string
  isForecast: boolean
}

/**
 * Build a deduplicated, ordered list of YYYY-MM keys spanning from the earliest
 * transaction month up to (and including) `endMonth`, plus the projected months
 * following it. Timezone-safe: derived strictly from the YYYY-MM-DD stored in
 * the database via `toYearMonth` — no `new Date(t.date)` conversions.
 */
function buildMonthKeys(
  transactions: Transaction[],
  currentYearMonth: string,
  projectedCount: number,
): string[] {
  const keys = new Set<string>()
  for (const t of transactions) {
    const ym = toYearMonth(t.date)
    if (ym) keys.add(ym)
  }
  keys.add(currentYearMonth)

  const sorted = Array.from(keys).sort()
  const [cy, cm] = currentYearMonth.split('-').map((n) => parseInt(n, 10))

  for (let i = 1; i <= projectedCount; i++) {
    const d = new Date(cy, cm - 1 + i, 1)
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    sorted.push(ym)
  }
  // Ensure strictly ascending and unique (dedupe after projecting forward)
  return Array.from(new Set(sorted)).sort()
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
    const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const monthlyProjected = activeContracts.reduce((s, u) => s + (u.contract_value || 0), 0)

    const monthKeys = buildMonthKeys(transactions, currentYearMonth, 6)

    // Aggregate realized revenue per YYYY-MM (deduplicated — Set of keys)
    const realizedByMonth = new Map<string, number>()
    for (const t of transactions) {
      if (t.type !== 'entrada') continue
      const ym = toYearMonth(t.date)
      if (!ym) continue
      realizedByMonth.set(ym, (realizedByMonth.get(ym) || 0) + (t.amount || 0))
    }

    return monthKeys.map((ym) => ({
      month: shortMonthLabel(ym),
      yearMonth: ym,
      realizado: ym <= currentYearMonth ? realizedByMonth.get(ym) || 0 : 0,
      previsto: ym >= currentYearMonth ? monthlyProjected : 0,
    }))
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
        .filter((t) => t.type === 'entrada' && toYearMonth(t.date) === modal.yearMonth)
        .map((t) => ({
          id: t.id,
          description: t.description,
          category: t.category,
          type: t.type,
          date: toISODate(t.date),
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
