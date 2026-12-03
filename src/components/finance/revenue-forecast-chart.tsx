import { useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell } from 'recharts'
import {
  ChartDetailModal,
  type ModalForecastItem,
  type ModalTransaction,
} from './chart-detail-modal'
import type { Transaction } from '@/services/transactions'
import type { Invoice } from '@/services/invoices'
import type { Contract } from '@/services/contracts'
import { DEFAULT_DUE_DAY } from '@/services/contract-billing-defaults'

interface Props {
  users: any[]
  contracts?: Contract[]
  transactions: Transaction[]
  invoices?: Invoice[]
  selectedMonth?: string | null
  onMonthSelect?: (month: string | null) => void
}

const chartConfig = {
  realizado: { label: 'Receita Realizada', color: 'hsl(var(--chart-1))' },
  previsto: { label: 'Receita Prevista', color: 'hsl(var(--chart-2))' },
}

function formatMonthLabel(ym: string): string {
  if (!ym || typeof ym !== 'string' || !ym.includes('-')) return ym || ''
  const [y, m] = ym.split('-')
  const months = [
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
  const idx = parseInt(m || '', 10) - 1
  const shortYear = y && y.length >= 4 ? y.slice(2) : y || ''
  return `${months[idx] || m || ''}/${shortYear}`
}

function formatCurrency(val: any) {
  const num = Number(val)
  const safeVal = isNaN(num) ? 0 : num
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(safeVal)
}

function isInvoicePaid(status: string): boolean {
  return status === 'pago' || status === 'paga'
}

function getInvoicePaymentDate(inv: Invoice): string {
  if (!inv) return ''
  if (inv.paid_date && typeof inv.paid_date === 'string' && inv.paid_date.length >= 7)
    return inv.paid_date
  if (inv.due_date && typeof inv.due_date === 'string' && inv.due_date.length >= 7)
    return inv.due_date
  if (inv.created && typeof inv.created === 'string' && inv.created.length >= 7) return inv.created
  return ''
}

function buildMonthKeys(
  transactions: Transaction[],
  invoices: Invoice[],
  currentYearMonth: string,
  forecastAhead = 6,
): string[] {
  const set = new Set<string>()

  // 1. All past months with active contract revenue transactions
  for (const t of transactions || []) {
    if (!t || t.is_active === false) continue
    if (t.type !== 'entrada') continue
    if (t.category_group !== 'contract_revenue') continue
    if (!t.date || typeof t.date !== 'string') continue
    const cleanDate = t.date.trim()
    if (cleanDate.length >= 7) {
      const ym = cleanDate.slice(0, 7)
      if (/^\d{4}-\d{2}$/.test(ym)) set.add(ym)
    }
  }

  // 2. All months with paid invoices
  for (const inv of invoices || []) {
    if (!inv || !isInvoicePaid(inv.status || '')) continue
    const dt = getInvoicePaymentDate(inv)
    if (dt && typeof dt === 'string' && dt.length >= 7) {
      const ym = dt.slice(0, 7)
      if (/^\d{4}-\d{2}$/.test(ym)) set.add(ym)
    }
  }

  // 3. Current month is always included
  const safeCurrent = /^\d{4}-\d{2}$/.test(currentYearMonth)
    ? currentYearMonth
    : new Date().toISOString().slice(0, 7)
  set.add(safeCurrent)

  // 4. Exactly `forecastAhead` months ahead from now
  const [cy, cm] = safeCurrent.split('-').map(Number)
  const safeCy = isNaN(cy) ? new Date().getFullYear() : cy
  const safeCm = isNaN(cm) ? new Date().getMonth() + 1 : cm

  for (let i = 1; i <= forecastAhead; i++) {
    const d = new Date(safeCy, safeCm - 1 + i, 1)
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    set.add(ym)
  }

  return Array.from(set).sort()
}

export function RevenueForecastChart({
  users,
  contracts = [],
  transactions,
  invoices = [],
  selectedMonth,
  onMonthSelect,
}: Props) {
  const [drilldown, setDrilldown] = useState<{
    yearMonth: string
    isForecast: boolean
  } | null>(null)

  const contractByClientId = useMemo(() => {
    const map = new Map<string, Contract>()
    for (const c of contracts || []) {
      if (!c?.client_id) continue
      const existing = map.get(c.client_id)
      if (!existing || c.status === 'ativo' || existing.status !== 'ativo') {
        map.set(c.client_id, c)
      }
    }
    return map
  }, [contracts])

  const activeContracts = useMemo(
    () =>
      (Array.isArray(users) ? users : []).filter((u) => {
        if (!u || u.role !== 'client') return false
        const linkedContract = contractByClientId.get(u.id)
        const effectiveStatus = linkedContract
          ? linkedContract.status || 'rascunho'
          : u.contract_status || 'ativo'
        if (effectiveStatus !== 'ativo') return false
        const contractVal =
          Number(linkedContract?.value) || Number(linkedContract?.monthly_fee) || 0
        const val = Number(u.contract_value) || contractVal
        return val > 0
      }),
    [users, contractByClientId],
  )

  const data = useMemo(() => {
    const now = new Date()
    const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

    const getProjectedForMonthKey = (ym: string) => {
      const parts = (ym || '').split('-')
      const monthNum = parseInt(parts[1] || '1', 10) || 1
      return (activeContracts || []).reduce((s, u) => {
        const linkedContract = contractByClientId.get(u.id)
        const contractVal =
          Number(linkedContract?.value) || Number(linkedContract?.monthly_fee) || 0
        const val = Number(u?.contract_value) || contractVal
        const period = u?.billing_period || 'mensal'

        if (period === 'mensal') {
          return s + val
        }

        let startMonth = 1
        if (
          u?.contract_start_date &&
          typeof u.contract_start_date === 'string' &&
          u.contract_start_date.length >= 7
        ) {
          const parsed = parseInt(u.contract_start_date.substring(5, 7), 10)
          if (!isNaN(parsed) && parsed >= 1 && parsed <= 12) {
            startMonth = parsed
          }
        }

        if (period === 'trimestral') {
          const diff = (monthNum - startMonth + 12) % 3
          return diff === 0 ? s + val : s
        }

        if (period === 'anual') {
          return monthNum === startMonth ? s + val : s
        }

        return s + val
      }, 0)
    }

    const safeTx = Array.isArray(transactions) ? transactions : []
    const safeInv = Array.isArray(invoices) ? invoices : []
    const monthKeys = buildMonthKeys(safeTx, safeInv, currentYearMonth, 6)

    // Aggregate realized revenue per YYYY-MM
    // 1. From active contract_revenue transactions
    const realizedByMonth = new Map<string, number>()
    const linkedTxIds = new Set<string>()

    for (const t of safeTx) {
      if (!t || t.is_active === false) continue
      if (t.type !== 'entrada') continue
      if (t.category_group !== 'contract_revenue') continue
      if (!t.date || typeof t.date !== 'string') continue
      const cleanDate = t.date.trim()
      if (cleanDate.length >= 7) {
        const ym = cleanDate.slice(0, 7)
        if (/^\d{4}-\d{2}$/.test(ym)) {
          realizedByMonth.set(ym, (realizedByMonth.get(ym) || 0) + (Number(t.amount) || 0))
        }
      }
    }

    // 2. Also track transaction IDs linked to paid invoices to avoid double counting
    for (const inv of safeInv) {
      if (inv && isInvoicePaid(inv.status || '') && inv.transaction_id) {
        linkedTxIds.add(inv.transaction_id)
      }
    }

    // 3. Include any paid invoices that do NOT have an active linked transaction in `transactions`
    for (const inv of safeInv) {
      if (!inv || !isInvoicePaid(inv.status || '')) continue
      const hasLinkedTx =
        inv.transaction_id &&
        safeTx.some((t) => t && t.id === inv.transaction_id && t.is_active !== false)
      if (!hasLinkedTx) {
        const dt = getInvoicePaymentDate(inv)
        const ym = (dt || '').slice(0, 7)
        if (ym && ym.length === 7 && /^\d{4}-\d{2}$/.test(ym)) {
          realizedByMonth.set(ym, (realizedByMonth.get(ym) || 0) + (Number(inv.amount) || 0))
        }
      }
    }

    return monthKeys.map((ym) => ({
      yearMonth: ym,
      label: formatMonthLabel(ym),
      realizado: realizedByMonth.get(ym) || 0,
      previsto: ym >= currentYearMonth ? getProjectedForMonthKey(ym) : 0,
    }))
  }, [users, transactions, invoices, activeContracts])

  const handleBarClick = (payload: any, series: 'realizado' | 'previsto') => {
    const ym = payload?.yearMonth
    if (!ym) return

    // Notify parent for cross-filtering
    if (onMonthSelect) {
      onMonthSelect(selectedMonth === ym ? null : ym)
    }

    // Open drilldown modal
    setDrilldown({
      yearMonth: ym,
      isForecast: series === 'previsto',
    })
  }

  // Build items for drilldown modal
  const drilldownTransactions = useMemo(() => {
    if (!drilldown || drilldown.isForecast) return []
    const ym = drilldown.yearMonth
    const list: ModalTransaction[] = []
    const linkedTxIds = new Set<string>()

    // Transactions from contract_revenue
    for (const t of transactions || []) {
      if (!t || t.is_active === false) continue
      if (t.type !== 'entrada') continue
      if (t.category_group !== 'contract_revenue') continue
      const tDate = typeof t.date === 'string' ? t.date.trim() : ''
      if (tDate.length >= 7 && tDate.slice(0, 7) === ym) {
        list.push({
          id: t.id,
          description: t.description || 'Receita de contrato',
          category: t.category || '',
          type: 'entrada',
          date: t.date,
          amount: Number(t.amount) || 0,
        })
      }
    }

    // Check paid invoices
    for (const inv of invoices || []) {
      if (inv && isInvoicePaid(inv.status || '') && inv.transaction_id) {
        linkedTxIds.add(inv.transaction_id)
      }
    }

    for (const inv of invoices || []) {
      if (!inv || !isInvoicePaid(inv.status || '')) continue
      const hasLinkedTx =
        inv.transaction_id &&
        (transactions || []).some((t) => t && t.id === inv.transaction_id && t.is_active !== false)
      if (!hasLinkedTx) {
        const dt = getInvoicePaymentDate(inv)
        if (dt && typeof dt === 'string' && dt.length >= 7 && dt.slice(0, 7) === ym) {
          const clientName = inv.expand?.client_id?.name || 'Cliente'
          const contractInfo =
            (inv.expand?.contract_id as any)?.identifier ||
            (inv.expand?.contract_id as any)?.title ||
            inv.contract_id ||
            'Sem vínculo'
          list.push({
            id: inv.id,
            description: `Fatura ${inv.invoice_number || inv.id} (${clientName}) - ${contractInfo}`,
            category: 'Faturamento',
            type: 'entrada',
            amount: Number(inv.amount) || 0,
            date: dt,
          })
        }
      }
    }

    return list
  }, [drilldown, transactions, invoices])

  const drilldownData = drilldown?.isForecast
    ? activeContracts
        .filter((u) => {
          if (!drilldown?.yearMonth) return true
          const parts = drilldown.yearMonth.split('-')
          const monthNum = parseInt(parts[1], 10) || 1
          const period = u?.billing_period || 'mensal'
          if (period === 'mensal') return true

          let startMonth = 1
          if (
            u?.contract_start_date &&
            typeof u.contract_start_date === 'string' &&
            u.contract_start_date.length >= 7
          ) {
            const parsed = parseInt(u.contract_start_date.substring(5, 7), 10)
            if (!isNaN(parsed) && parsed >= 1 && parsed <= 12) {
              startMonth = parsed
            }
          }

          if (period === 'trimestral') {
            return (monthNum - startMonth + 12) % 3 === 0
          }
          if (period === 'anual') {
            return monthNum === startMonth
          }
          return true
        })
        .map((u) => {
          const linkedContract = contractByClientId.get(u.id)
          const contractVal =
            Number(linkedContract?.value) || Number(linkedContract?.monthly_fee) || 0
          const val = Number(u?.contract_value) || contractVal
          return {
            id: u?.id || Math.random().toString(),
            name: `${u?.name || 'Cliente'} (${u?.billing_period || 'mensal'})`,
            contract_value: val,
            contract_billing_day:
              Number(linkedContract?.due_day) ||
              DEFAULT_DUE_DAY /* dia 10 — fallback de contract-billing-defaults */,
            billing_period: (u?.billing_period || 'mensal') as string,
          }
        })
    : []

  return (
    <>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold text-slate-800">
            Receita Realizada vs. Prevista
          </CardTitle>
          <p className="text-xs text-slate-500">
            Histórico real e projeção dos próximos 6 meses com base nos contratos ativos e sua
            periodicidade (clique na barra para detalhes)
          </p>
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  tickFormatter={(v) => `${v / 1000}k`}
                />
                <ChartTooltip
                  content={<ChartTooltipContent formatter={(val) => formatCurrency(Number(val))} />}
                />
                <Bar
                  dataKey="realizado"
                  fill="var(--color-realizado)"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  onClick={(data: any) => handleBarClick(data?.payload ?? data, 'realizado')}
                >
                  {data.map((entry) => (
                    <Cell
                      key={`real-${entry.yearMonth}`}
                      fill="var(--color-realizado)"
                      stroke={entry.yearMonth === selectedMonth ? 'hsl(var(--primary))' : 'none'}
                      strokeWidth={entry.yearMonth === selectedMonth ? 3 : 0}
                    />
                  ))}
                </Bar>
                <Bar
                  dataKey="previsto"
                  fill="var(--color-previsto)"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  onClick={(data: any) => handleBarClick(data?.payload ?? data, 'previsto')}
                >
                  {data.map((entry) => (
                    <Cell
                      key={`prev-${entry.yearMonth}`}
                      fill="var(--color-previsto)"
                      fillOpacity={0.7}
                      stroke={entry.yearMonth === selectedMonth ? 'hsl(var(--primary))' : 'none'}
                      strokeWidth={entry.yearMonth === selectedMonth ? 3 : 0}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartContainer>

          <div className="flex items-center justify-center gap-6 mt-3 text-xs text-slate-500">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-sm bg-[hsl(var(--chart-1))]" />
              <span>Realizado</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-sm bg-[hsl(var(--chart-2))] opacity-70" />
              <span>Previsto (contratos ativos)</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <ChartDetailModal
        open={drilldown !== null}
        onOpenChange={(open) => !open && setDrilldown(null)}
        monthLabel={drilldown ? formatMonthLabel(drilldown.yearMonth) : ''}
        seriesLabel={drilldown?.isForecast ? 'Receita Prevista' : 'Receita Realizada'}
        isForecast={drilldown?.isForecast}
        transactions={drilldownTransactions as ModalTransaction[]}
        forecastItems={drilldownData as ModalForecastItem[]}
      />
    </>
  )
}
