import { useEffect, useState, useCallback, useRef } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { getInvoices, type Invoice } from '@/services/invoices'
import { useRealtime } from '@/hooks/use-realtime'
import { CheckCircle2, Clock, AlertTriangle } from 'lucide-react'

const statusLabel: Record<string, string> = {
  pendente: 'Pendente',
  pago: 'Pago',
  cancelado: 'Cancelado',
  em_atraso: 'Em Atraso',
}

export function ReconciliationPanel() {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const load = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      getInvoices()
        .then(setInvoices)
        .catch(() => {})
    }, 300)
  }, [])

  useEffect(() => {
    load()
  }, [load])
  useRealtime('invoices', load)

  const paid = invoices.filter((i) => i.status === 'pago')
  const pending = invoices.filter((i) => i.status === 'pendente')
  const overdue = invoices.filter((i) => i.status === 'em_atraso')
  const totalPaid = paid.reduce((s, i) => s + i.amount, 0)
  const totalPending = pending.reduce((s, i) => s + i.amount, 0)
  const totalOverdue = overdue.reduce((s, i) => s + i.amount, 0)

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-green-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-green-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Pago</p>
              <p className="text-xl font-bold text-green-700">{fmt(totalPaid)}</p>
              <p className="text-xs text-slate-400">{paid.length} faturas</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-yellow-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-yellow-100 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 text-yellow-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Pendente</p>
              <p className="text-xl font-bold text-yellow-700">{fmt(totalPending)}</p>
              <p className="text-xs text-slate-400">{pending.length} faturas</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-orange-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-orange-100 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-orange-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Em Atraso</p>
              <p className="text-xl font-bold text-orange-700">{fmt(totalOverdue)}</p>
              <p className="text-xs text-slate-400">{overdue.length} faturas</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100">
          <p className="text-sm font-semibold text-slate-700">
            Conciliação de Pagamentos Confirmados
          </p>
        </div>
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead>Número</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Vencimento</TableHead>
              <TableHead>Pago em</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paid.map((inv) => (
              <TableRow key={inv.id} className="hover:bg-slate-50/50">
                <TableCell className="font-mono text-xs text-slate-600">
                  {inv.invoice_number}
                </TableCell>
                <TableCell className="font-medium text-slate-800">
                  {inv.expand?.client_id?.name || '-'}
                </TableCell>
                <TableCell className="text-slate-500">
                  {new Date(inv.due_date).toLocaleDateString('pt-BR')}
                </TableCell>
                <TableCell className="text-green-700">
                  {inv.paid_date ? new Date(inv.paid_date).toLocaleDateString('pt-BR') : '-'}
                </TableCell>
                <TableCell className="text-right font-semibold text-slate-800">
                  {fmt(inv.amount)}
                </TableCell>
                <TableCell>
                  <Badge className="bg-green-100 text-green-800">
                    {statusLabel[inv.status] || inv.status}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
            {paid.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-slate-400 py-8">
                  Nenhuma fatura paga para conciliar.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
