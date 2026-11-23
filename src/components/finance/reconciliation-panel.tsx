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
import { getTransactions } from '@/services/transactions'
import {
  autoLiquidateMatchingExpenses,
  applySmartMappingToTransactions,
  previewLiquidationMatches,
  isReconciliationInProgress,
} from '@/services/finance-mapping'
import {
  BulkLiquidationConfirmDialog,
  type BulkLiquidationMatchItem,
} from '@/components/finance/bulk-liquidation-confirm-dialog'
import { useRealtime } from '@/hooks/use-realtime'
import { formatBRDate } from '@/lib/date-utils'
import { CheckCircle2, Clock, AlertTriangle, RefreshCw, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'

const statusLabel: Record<string, string> = {
  pendente: 'Pendente',
  pago: 'Pago',
  cancelado: 'Cancelado',
  em_atraso: 'Em Atraso',
  parcial: 'Parcial',
}

export function ReconciliationPanel() {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [runningAuto, setRunningAuto] = useState(false)
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [pendingMatches, setPendingMatches] = useState<BulkLiquidationMatchItem[]>([])
  const [cachedTransactions, setCachedTransactions] = useState<any[]>([])
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const load = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      getInvoices()
        .then(setInvoices)
        .catch(() => {})
    }, 300)
  }, [])

  const handleRunReconciliation = async () => {
    if (runningAuto || isReconciliationInProgress()) {
      toast.info('Conciliação já em processamento.')
      return
    }
    setRunningAuto(true)
    try {
      const txs = await getTransactions()
      const mapped = applySmartMappingToTransactions(txs || [])
      const matches = previewLiquidationMatches(mapped)

      if (matches.length === 0) {
        toast.info('Nenhuma nova despesa pendente correspondente foi encontrada.')
        setRunningAuto(false)
        return
      }

      // Preparar itens para o modal de confirmação humana obrigatória
      const items: BulkLiquidationMatchItem[] = matches.map((m) => ({
        id: `${m.fixedExpense.id}_${m.bankingMovement.id}`,
        description: m.fixedExpense.description,
        amount: Math.abs(Number(m.fixedExpense.amount) || Number(m.bankingMovement.amount) || 0),
        date: m.suggestedPaidDate || m.bankingMovement.date,
        targetId: m.fixedExpense.id,
        targetDescription: m.fixedExpense.description,
        sourceId: m.bankingMovement.id,
        sourceDescription: m.bankingMovement.description,
        sourceDate: m.bankingMovement.date,
        matchType: m.matchedByFuzzy ? 'similaridade_ia' : 'regra_fixa',
      }))

      setPendingMatches(items)
      setCachedTransactions(mapped)
      setConfirmDialogOpen(true)
    } catch (err: any) {
      toast.error('Erro ao mapear conciliações: ' + (err.message || 'Falha ao conciliar.'))
    } finally {
      setRunningAuto(false)
    }
  }

  const handleConfirmBulkLiquidation = async () => {
    setRunningAuto(true)
    try {
      const { liquidatedCount } = await autoLiquidateMatchingExpenses(cachedTransactions)
      if (liquidatedCount > 0) {
        toast.success(
          `Conciliação confirmada! ${liquidatedCount} despesa(s) fixa(s) liquidada(s) com sucesso.`,
        )
      } else {
        toast.info('Nenhuma alteração foi realizada.')
      }
      setConfirmDialogOpen(false)
      setPendingMatches([])
      setCachedTransactions([])
      load()
    } catch (err: any) {
      toast.error('Erro ao executar conciliação: ' + (err.message || 'Falha ao conciliar.'))
    } finally {
      setRunningAuto(false)
    }
  }

  useEffect(() => {
    load()
  }, [load])
  useRealtime('invoices', load)

  const safeInvoices = Array.isArray(invoices) ? invoices : []
  const paid = safeInvoices.filter((i) => i && i.status === 'pago')
  const pending = safeInvoices.filter(
    (i) => i && (i.status === 'pendente' || i.status === 'parcial'),
  )
  const overdue = safeInvoices.filter((i) => i && i.status === 'em_atraso')
  const totalPaid = paid.reduce((s, i) => s + (Number(i?.amount) || 0), 0)
  const totalPending = pending.reduce((s, i) => s + (Number(i?.amount) || 0), 0)
  const totalOverdue = overdue.reduce((s, i) => s + (Number(i?.amount) || 0), 0)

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
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
          <p className="text-sm font-semibold text-slate-700">
            Conciliação de Pagamentos Confirmados
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={handleRunReconciliation}
            disabled={runningAuto}
            className="text-xs border-teal-200 text-teal-700 hover:bg-teal-50 gap-1.5 h-8"
            title="Conciliar extratos bancários com contas fixas pendentes (ENERGISA, SANESUL, etc)"
          >
            {runningAuto ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Wand2 className="w-3.5 h-3.5" />
            )}
            <span>{runningAuto ? 'Conciliando...' : 'Conciliar Contas Fixas com Extrato'}</span>
          </Button>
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
                <TableCell className="text-slate-500">{formatBRDate(inv.due_date)}</TableCell>
                <TableCell className="text-green-700">
                  {inv.paid_date ? formatBRDate(inv.paid_date) : '-'}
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

      {/* Modal de confirmação humana com lista obrigatória antes de qualquer baixa em lote */}
      <BulkLiquidationConfirmDialog
        open={confirmDialogOpen}
        onOpenChange={(v) => {
          setConfirmDialogOpen(v)
          if (!v) {
            setPendingMatches([])
            setCachedTransactions([])
          }
        }}
        title="Confirmar Conciliação e Baixa em Lote"
        description="Abaixo estão listadas as despesas fixas pendentes e as movimentações bancárias correspondentes identificadas. Revise cuidadosamente antes de confirmar."
        actionOriginLabel="Painel de Conciliação"
        items={pendingMatches}
        confirming={runningAuto}
        onConfirm={handleConfirmBulkLiquidation}
      />
    </div>
  )
}
