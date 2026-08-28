import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { TrendingUp, TrendingDown, Info } from 'lucide-react'
import { deduplicateTransactions } from '@/services/finance-mapping'
import { formatBRDate } from '@/lib/date-utils'

export interface ModalTransaction {
  id: string
  description: string
  category: string
  type: string
  date: string
  amount: number
}

export interface ModalForecastItem {
  id: string
  name: string
  contract_value: number
  contract_billing_day: number
  billing_period?: string
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  monthLabel: string
  seriesLabel: string
  transactions?: ModalTransaction[]
  forecastItems?: ModalForecastItem[]
  isForecast?: boolean
}

export function ChartDetailModal({
  open,
  onOpenChange,
  monthLabel,
  seriesLabel,
  transactions,
  forecastItems,
  isForecast,
}: Props) {
  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  const displayTransactions = transactions ? deduplicateTransactions(transactions) : []

  const total = isForecast
    ? (forecastItems?.reduce((s, i) => {
        const val = i.contract_value || 0
        const period = i.billing_period || 'mensal'
        if (period === 'anual') return s + val / 12
        if (period === 'trimestral') return s + val / 3
        return s + val
      }, 0) ?? 0)
    : (displayTransactions.reduce((s, t) => s + t.amount, 0) ?? 0)

  const isEmpty = isForecast
    ? !forecastItems || forecastItems.length === 0
    : displayTransactions.length === 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-800">
            {seriesLabel} – {monthLabel}
          </DialogTitle>
          <DialogDescription>
            {isForecast
              ? 'Projeção baseada em contratos ativos (valores previstos, não realizados)'
              : 'Lançamentos registrados para este mês'}
          </DialogDescription>
        </DialogHeader>

        {isEmpty ? (
          <div className="py-12 text-center">
            <Info className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <p className="text-slate-400">Nenhum lançamento para este mês</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="max-h-[400px] overflow-auto rounded-lg border border-slate-200">
              <Table>
                <TableHeader className="bg-slate-50 sticky top-0">
                  <TableRow>
                    {isForecast ? (
                      <>
                        <TableHead>Cliente / Contrato</TableHead>
                        <TableHead>Periodicidade</TableHead>
                        <TableHead>Dia Faturamento</TableHead>
                        <TableHead className="text-right">Valor Contrato</TableHead>
                        <TableHead className="text-right">Mensal Equiv.</TableHead>
                      </>
                    ) : (
                      <>
                        <TableHead>Data</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>Categoria</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead className="text-right">Valor</TableHead>
                      </>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isForecast &&
                    forecastItems?.map((item) => {
                      const val = item.contract_value || 0
                      const period = item.billing_period || 'mensal'
                      const monthlyEquiv =
                        period === 'anual' ? val / 12 : period === 'trimestral' ? val / 3 : val
                      return (
                        <TableRow key={item.id} className="hover:bg-slate-50/50">
                          <TableCell className="font-medium text-slate-800">{item.name}</TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                period === 'anual'
                                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                                  : period === 'trimestral'
                                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                                    : 'bg-blue-50 text-blue-700 border-blue-200'
                              }
                            >
                              {period.charAt(0).toUpperCase() + period.slice(1)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-slate-500">
                            Dia {item.contract_billing_day || 5}
                          </TableCell>
                          <TableCell className="text-right text-slate-600">{fmt(val)}</TableCell>
                          <TableCell className="text-right font-semibold text-green-700">
                            {fmt(monthlyEquiv)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  {!isForecast &&
                    displayTransactions.map((t) => (
                      <TableRow key={t.id} className="hover:bg-slate-50/50">
                        <TableCell className="text-slate-500">{formatBRDate(t.date)}</TableCell>
                        <TableCell className="font-medium text-slate-800">
                          {t.description}
                        </TableCell>
                        <TableCell className="text-slate-500">{t.category || '-'}</TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              t.type === 'entrada'
                                ? 'text-green-700 border-green-300 bg-green-50'
                                : 'text-red-700 border-red-300 bg-red-50'
                            }
                          >
                            {t.type === 'entrada' ? (
                              <TrendingUp className="w-3 h-3 mr-1" />
                            ) : (
                              <TrendingDown className="w-3 h-3 mr-1" />
                            )}
                            {t.type === 'entrada' ? 'Entrada' : 'Saída'}
                          </Badge>
                        </TableCell>
                        <TableCell
                          className={`text-right font-semibold ${
                            t.type === 'entrada' ? 'text-green-700' : 'text-red-700'
                          }`}
                        >
                          {fmt(t.amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex justify-between items-center px-3 py-2 bg-slate-50 rounded-lg">
              <span className="text-sm font-medium text-slate-600">
                {isForecast ? 'Total previsto' : 'Total realizado'}
              </span>
              <span
                className={`text-lg font-bold ${isForecast ? 'text-blue-700' : 'text-slate-800'}`}
              >
                {fmt(total)}
              </span>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
