import { useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { AlertTriangle, TrendingUp, ArrowUpRight, ArrowDownRight, Wallet } from 'lucide-react'
import type { Transaction } from '@/services/transactions'
import type { Invoice } from '@/services/invoices'
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts'

interface CashFlowPanelProps {
  transactions: Transaction[]
  invoices: Invoice[]
}

export function CashFlowPanel({ transactions = [], invoices = [] }: CashFlowPanelProps) {
  // 1. Filtrar movimentações dos últimos 90 dias e agrupar por dia / semana
  const { chartData, categoryBreakdown, totals90Days, forecast7Days } = useMemo(() => {
    const now = new Date()
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
    const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)

    // Agrupamento por semana/intervalo dos últimos 90 dias
    const intervalsMap = new Map<string, { dateKey: string; receitas: number; despesas: number }>()

    let totalReceitas = 0
    let totalDespesas = 0

    // Categorias de despesas e receitas
    const catReceitasMap: Record<string, number> = {}
    const catDespesasMap: Record<string, number> = {}

    // Transações passadas e registradas
    const safeTxList = Array.isArray(transactions) ? transactions : []
    safeTxList.forEach((tx) => {
      if (!tx?.date || typeof tx.date !== 'string' || tx.date.trim() === '') return
      const txDate = new Date(tx.date)
      if (isNaN(txDate.getTime())) return

      const amt = Number(tx.amount) || 0
      if (txDate >= ninetyDaysAgo && txDate <= now) {
        // Agrupar por semana ou a cada 5 dias para visualização limpa
        const rawDate = String(tx.date).trim()
        const dateKey = rawDate.slice(0, 10)
        if (dateKey.length < 10) return
        const monthPart = dateKey.slice(5, 7) || '00'
        const dayPart = dateKey.slice(8, 10) || '00'
        const weekKey = `${monthPart}/${dayPart}`

        const curr = intervalsMap.get(weekKey) || { dateKey: weekKey, receitas: 0, despesas: 0 }
        const catName = (tx.category && tx.category.trim()) || 'Outros'

        if (tx.type === 'entrada') {
          curr.receitas += amt
          totalReceitas += amt
          catReceitasMap[catName] = (catReceitasMap[catName] || 0) + amt
        } else {
          curr.despesas += amt
          totalDespesas += amt
          catDespesasMap[catName] = (catDespesasMap[catName] || 0) + amt
        }
        intervalsMap.set(weekKey, curr)
      }
    })

    // Invoices recebidas nos últimos 90 dias
    const safeInvList = Array.isArray(invoices) ? invoices : []
    safeInvList.forEach((inv) => {
      const invDateStr = inv?.paid_date || inv?.due_date
      if (!invDateStr || typeof invDateStr !== 'string' || invDateStr.trim() === '') return
      const invDate = new Date(invDateStr)
      if (isNaN(invDate.getTime())) return

      if (invDate >= ninetyDaysAgo && invDate <= now && inv.status === 'pago') {
        const amt = Number(inv.amount) || 0
        const rawDate = String(invDateStr).trim()
        const dateKey = rawDate.slice(0, 10)
        if (dateKey.length < 10) return
        const monthPart = dateKey.slice(5, 7) || '00'
        const dayPart = dateKey.slice(8, 10) || '00'
        const weekKey = `${monthPart}/${dayPart}`
        const curr = intervalsMap.get(weekKey) || { dateKey: weekKey, receitas: 0, despesas: 0 }
        curr.receitas += amt
        totalReceitas += amt
        catReceitasMap['Honorários & Faturas'] = (catReceitasMap['Honorários & Faturas'] || 0) + amt
        intervalsMap.set(weekKey, curr)
      }
    })

    // Ordenar timeline e calcular saldo acumulado (Recharts)
    const sortedKeys = Array.from(intervalsMap.keys()).slice(-15) // últimos 15 pontos de dados
    let acumulado = 0
    const series = sortedKeys.map((k) => {
      const data = intervalsMap.get(k)!
      acumulado += data.receitas - data.despesas
      return {
        data: k,
        Receitas: Math.round(data.receitas),
        Despesas: Math.round(data.despesas),
        SaldoAcumulado: Math.round(acumulado),
      }
    })

    // Previsão próximos 7 dias
    let previsto7 = 0
    safeInvList.forEach((inv) => {
      if (
        inv?.status === 'pendente' &&
        inv?.due_date &&
        typeof inv.due_date === 'string' &&
        inv.due_date.trim()
      ) {
        const d = new Date(inv.due_date)
        if (!isNaN(d.getTime()) && d >= now && d <= sevenDaysAhead) {
          previsto7 += Number(inv.amount) || 0
        }
      }
    })
    safeTxList.forEach((tx) => {
      if (tx?.date && typeof tx.date === 'string' && tx.date.trim()) {
        const d = new Date(tx.date)
        if (!isNaN(d.getTime()) && d >= now && d <= sevenDaysAhead) {
          const amt = Number(tx.amount) || 0
          if (tx.type === 'entrada') previsto7 += amt
          else previsto7 -= amt
        }
      }
    })

    return {
      chartData: series,
      categoryBreakdown: {
        receitas: Object.entries(catReceitasMap).sort((a, b) => b[1] - a[1]),
        despesas: Object.entries(catDespesasMap).sort((a, b) => b[1] - a[1]),
      },
      totals90Days: {
        totalReceitas,
        totalDespesas,
        saldo: totalReceitas - totalDespesas,
      },
      forecast7Days: previsto7,
    }
  }, [transactions, invoices])

  const formatBRL = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

  return (
    <div className="space-y-4">
      {/* Alerta in-app se o saldo previsto dos próximos 7 dias for inferior a R$ 5.000,00 */}
      {forecast7Days < 5000 && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-3 text-amber-900 animate-fade-in shadow-xs">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-semibold text-sm text-amber-950 flex items-center gap-2">
              ⚠️ Alerta de Fluxo de Caixa: Saldo Previsto Crítico (&lt; R$ 5.000,00)
              <Badge
                variant="outline"
                className="bg-amber-100 text-amber-800 border-amber-300 text-[10px]"
              >
                Próximos 7 dias
              </Badge>
            </h4>
            <p className="text-xs text-amber-800 leading-relaxed">
              O saldo projetado para os próximos 7 dias é de{' '}
              <strong>{formatBRL(forecast7Days)}</strong>. Recomenda-se antecipar a cobrança de
              honorários em aberto ou postergar saídas não essenciais para resguardar a liquidez
              operacional.
            </p>
          </div>
        </div>
      )}

      {/* Cards de Métricas Consolidadas dos 90 Dias */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardHeader className="p-4 pb-1">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Receitas (Últimos 90 dias)</span>
              <ArrowUpRight className="w-4 h-4 text-emerald-600" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <div className="text-xl font-bold text-emerald-700">
              {formatBRL(totals90Days.totalReceitas)}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-xs">
          <CardHeader className="p-4 pb-1">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Despesas (Últimos 90 dias)</span>
              <ArrowDownRight className="w-4 h-4 text-rose-600" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <div className="text-xl font-bold text-rose-700">
              {formatBRL(totals90Days.totalDespesas)}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-xs">
          <CardHeader className="p-4 pb-1">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Resultado Acumulado</span>
              <TrendingUp className="w-4 h-4 text-blue-600" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <div
              className={`text-xl font-bold ${
                totals90Days.saldo >= 0 ? 'text-blue-900' : 'text-rose-600'
              }`}
            >
              {formatBRL(totals90Days.saldo)}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-xs">
          <CardHeader className="p-4 pb-1">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Saldo Previsto (7 Dias)</span>
              <Wallet className="w-4 h-4 text-indigo-600" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <div
              className={`text-xl font-bold ${
                forecast7Days < 5000 ? 'text-amber-600' : 'text-indigo-900'
              }`}
            >
              {formatBRL(forecast7Days)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Gráfico de Linha + Barra: Receitas vs Despesas e Saldo Acumulado */}
      <Card className="border-slate-200 shadow-xs bg-white">
        <CardHeader className="p-4 pb-2 border-b border-slate-100 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-600" />
              Evolução do Fluxo de Caixa (Últimos 90 Dias & Saldo Acumulado)
            </CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Comparativo de receitas e despesas por período com curva contínua de saldo líquido.
            </p>
          </div>
          <Badge variant="outline" className="text-[11px] font-medium bg-slate-50">
            90 Dias
          </Badge>
        </CardHeader>
        <CardContent className="p-4 pt-6">
          {chartData.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Nenhuma movimentação identificada no intervalo dos últimos 90 dias.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={chartData}
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="data" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    tickFormatter={(val) => `R$${(Number(val || 0) / 1000).toFixed(0)}k`}
                  />
                  <Tooltip
                    formatter={(val: any) => formatBRL(Number(val) || 0)}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                  <Bar dataKey="Receitas" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="Despesas" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Line
                    type="monotone"
                    dataKey="SaldoAcumulado"
                    name="Saldo Acumulado"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#2563eb' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Agrupamento por Categoria (Receitas x Despesas) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Receitas por Categoria */}
        <Card className="border-slate-200 shadow-xs bg-white">
          <CardHeader className="p-4 pb-2 border-b border-slate-100">
            <h4 className="text-xs font-bold text-emerald-800 uppercase tracking-wide flex items-center justify-between">
              <span>Receitas por Categoria</span>
              <span className="text-[11px] font-normal text-slate-500">Últimos 90 dias</span>
            </h4>
          </CardHeader>
          <CardContent className="p-4 space-y-2.5">
            {categoryBreakdown.receitas.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center">Nenhuma receita computada.</p>
            ) : (
              categoryBreakdown.receitas.slice(0, 5).map(([cat, val], idx) => (
                <div key={idx} className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium truncate max-w-[200px]">{cat}</span>
                  <span className="font-semibold text-emerald-700">{formatBRL(val)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Despesas por Categoria */}
        <Card className="border-slate-200 shadow-xs bg-white">
          <CardHeader className="p-4 pb-2 border-b border-slate-100">
            <h4 className="text-xs font-bold text-rose-800 uppercase tracking-wide flex items-center justify-between">
              <span>Despesas por Categoria</span>
              <span className="text-[11px] font-normal text-slate-500">Últimos 90 dias</span>
            </h4>
          </CardHeader>
          <CardContent className="p-4 space-y-2.5">
            {categoryBreakdown.despesas.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center">Nenhuma despesa computada.</p>
            ) : (
              categoryBreakdown.despesas.slice(0, 5).map(([cat, val], idx) => (
                <div key={idx} className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium truncate max-w-[200px]">{cat}</span>
                  <span className="font-semibold text-rose-700">{formatBRL(val)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
