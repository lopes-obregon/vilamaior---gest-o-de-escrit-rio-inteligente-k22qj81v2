import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Legend, Cell } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { type Transaction } from '@/services/transactions'
import { ChartDetailModal, type ModalTransaction } from '@/components/finance/chart-detail-modal'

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

function getYearMonth(dateStr?: string): string {
  if (!dateStr) return ''
  if (dateStr.includes('/')) {
    const parts = dateStr.split('/')
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1].padStart(2, '0')}`
    }
  }
  return dateStr.slice(0, 7)
}

function parseDateSafe(dateStr?: string): Date | null {
  if (!dateStr) return null
  if (dateStr.includes('/')) {
    const [day, month, year] = dateStr.split('/')
    const d = new Date(Number(year), Number(month) - 1, Number(day))
    return isNaN(d.getTime()) ? null : d
  }
  const d = new Date(dateStr.slice(0, 10) + 'T00:00:00')
  return isNaN(d.getTime()) ? null : d
}

function buildMonthRange(transactions: Transaction[], now: Date) {
  const dates = transactions.map((t) => parseDateSafe(t.date)).filter((d): d is Date => d !== null)
  const earliest =
    dates.length > 0
      ? new Date(Math.min(...dates.map((d) => d.getTime())))
      : new Date(now.getFullYear(), now.getMonth() - 5, 1)
  return { earliest, endMonth: new Date(now.getFullYear(), now.getMonth(), 1) }
}

interface ModalState {
  monthLabel: string
  seriesLabel: string
  yearMonth: string
  type: 'entrada' | 'saida'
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
    const { earliest, endMonth } = buildMonthRange(transactions, now)
    const months: Array<{ month: string; yearMonth: string; entrada: number; saida: number }> = []
    let d = new Date(earliest.getFullYear(), earliest.getMonth(), 1)

    while (d <= endMonth) {
      const yyyy = d.getFullYear()
      const mm = String(d.getMonth() + 1).padStart(2, '0')
      const targetYearMonth = `${yyyy}-${mm}`

      const entradaTotal = transactions
        .filter((t) => t.type === 'entrada' && getYearMonth(t.date) === targetYearMonth)
        .reduce((s, t) => s + Math.abs(t.amount), 0)

      const saidaTotal = transactions
        .filter((t) => t.type === 'saida' && getYearMonth(t.date) === targetYearMonth)
        .reduce((s, t) => s + Math.abs(t.amount), 0)

      months.push({
        month: `${monthNames[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`,
        yearMonth: targetYearMonth,
        entrada: entradaTotal,
        saida: saidaTotal,
      })
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1)
    }
    return months
  }, [transactions])

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(v)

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
        .filter((t) => t.type === modal.type && getYearMonth(t.date) === modal.yearMonth)
        .map((t) => ({
          id: t.id,
          description: t.description,
          category: t.category,
          type: t.type,
          date: t.date,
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
