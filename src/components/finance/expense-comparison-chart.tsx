import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Legend, Cell } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { type Transaction } from '@/services/transactions'
import { ChartDetailModal, type ModalTransaction } from '@/components/finance/chart-detail-modal'
import { toYearMonth, toISODate, shortMonthLabel } from '@/lib/date-utils'

interface Props {
  transactions: Transaction[]
  accountType?: 'pj' | 'pessoal'
  selectedMonth?: string | null
  onMonthSelect?: (yearMonth: string) => void
}

const chartConfig = {
  entrada: { label: 'Entrada', color: 'hsl(var(--chart-1))' },
  saida: { label: 'Saída', color: 'hsl(var(--chart-4))' },
}

interface ModalState {
  monthLabel: string
  seriesLabel: string
  yearMonth: string
  type: 'entrada' | 'saida'
}

/**
 * Build a deduplicated, ascending list of YYYY-MM keys spanning from the
 * earliest transaction month up to (and including) the current month.
 * Timezone-safe: derived strictly from the YYYY-MM-DD stored in the DB via
 * `toYearMonth` — no `new Date(t.date)` conversions that shift the day.
 */
function buildMonthKeys(transactions: Transaction[], now: Date): string[] {
  const keys = new Set<string>()
  for (const t of transactions) {
    const ym = toYearMonth(t.date)
    if (ym) keys.add(ym)
  }
  const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  keys.add(currentYearMonth)
  return Array.from(keys).sort()
}

export function ExpenseComparisonChart({
  transactions,
  accountType,
  selectedMonth,
  onMonthSelect,
}: Props) {
  const isPersonal = accountType === 'pessoal'
  const [modal, setModal] = useState<ModalState | null>(null)

  const data = useMemo(() => {
    const now = new Date()
    const monthKeys = buildMonthKeys(transactions, now)

    // Aggregate totals per YYYY-MM (deduplicated)
    const entradaByMonth = new Map<string, number>()
    const saidaByMonth = new Map<string, number>()
    for (const t of transactions) {
      const ym = toYearMonth(t.date)
      if (!ym) continue
      const abs = Math.abs(t.amount)
      if (t.type === 'entrada') {
        entradaByMonth.set(ym, (entradaByMonth.get(ym) || 0) + abs)
      } else if (t.type === 'saida') {
        saidaByMonth.set(ym, (saidaByMonth.get(ym) || 0) + abs)
      }
    }

    return monthKeys.map((ym) => ({
      month: shortMonthLabel(ym),
      yearMonth: ym,
      entrada: entradaByMonth.get(ym) || 0,
      saida: saidaByMonth.get(ym) || 0,
    }))
  }, [transactions])

  const fmt = (v: any) => {
    const num = Number(v)
    const safe = isNaN(num) ? 0 : num
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(safe)
  }

  const handleBarClick = (payload: any, type: 'entrada' | 'saida') => {
    if (!payload) return
    const ym = payload.yearMonth
    if (ym && onMonthSelect) {
      onMonthSelect(ym)
    }
    setModal({
      monthLabel: payload.month,
      seriesLabel: type === 'entrada' ? 'Entradas' : 'Saídas',
      yearMonth: ym,
      type,
    })
  }

  const modalTransactions: ModalTransaction[] | undefined = modal
    ? transactions
        .filter((t) => t.type === modal.type && toYearMonth(t.date) === modal.yearMonth)
        .map((t) => ({
          id: t.id,
          description: t.description,
          category: t.category,
          type: t.type,
          date: toISODate(t.date),
          amount: Math.abs(t.amount),
        }))
        .sort((a, b) => a.date.localeCompare(b.date))
    : undefined

  return (
    <>
      <Card className="shadow-sm border border-slate-200">
        <CardHeader>
          <CardTitle>
            {isPersonal ? 'Entradas vs Saídas (Pessoal)' : 'Entradas vs Saídas (Empresa)'}
          </CardTitle>
          <CardDescription>
            Comparativo mensal de receitas e despesas (histórico completo). Clique nas barras para
            detalhes.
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
                dataKey="entrada"
                fill="var(--color-entrada)"
                radius={[4, 4, 0, 0]}
                onClick={(data: any) => handleBarClick(data?.payload ?? data, 'entrada')}
                style={{ cursor: 'pointer' }}
              >
                {data.map((entry) => (
                  <Cell
                    key={entry.yearMonth}
                    fill="var(--color-entrada)"
                    stroke={entry.yearMonth === selectedMonth ? 'hsl(var(--primary))' : 'none'}
                    strokeWidth={entry.yearMonth === selectedMonth ? 3 : 0}
                  />
                ))}
              </Bar>
              <Bar
                dataKey="saida"
                fill="var(--color-saida)"
                radius={[4, 4, 0, 0]}
                onClick={(data: any) => handleBarClick(data?.payload ?? data, 'saida')}
                style={{ cursor: 'pointer' }}
              >
                {data.map((entry) => (
                  <Cell
                    key={entry.yearMonth}
                    fill="var(--color-saida)"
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
        transactions={modalTransactions}
        isForecast={false}
      />
    </>
  )
}
