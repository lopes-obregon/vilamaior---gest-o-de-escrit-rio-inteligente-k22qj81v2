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
    ? (forecastItems?.reduce((s, i) => s + (i.contract_value || 0), 0) ?? 0)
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
                        <TableHead>Dia Faturamento</TableHead>
                        <TableHead className="text-right">Valor Mensal</TableHead>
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
                    forecastItems?.map((item) => (
                      <TableRow key={item.id} className="hover:bg-slate-50/50">
                        <TableCell className="font-medium text-slate-800">{item.name}</TableCell>
                        <TableCell className="text-slate-500">
                          Dia {item.contract_billing_day || 5}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-green-700">
                          {fmt(item.contract_value || 0)}
                        </TableCell>
                      </TableRow>
                    ))}
                  {!isForecast &&
                    displayTransactions.map((t) => (
                      <TableRow key={t.id} className="hover:bg-slate-50/50">
                        <TableCell className="text-slate-500">
                          {new Date(t.date).toLocaleDateString('pt-BR')}
                        </TableCell>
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
