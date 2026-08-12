import { useEffect, useState, useCallback, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  getInvoices,
  payInvoice,
  cancelInvoice,
  generateBilling,
  parseItems,
  updateInvoice,
  type Invoice,
  type InvoiceItem,
} from '@/services/invoices'
import { useRealtime } from '@/hooks/use-realtime'
import { ReconciliationPanel } from '@/components/finance/reconciliation-panel'
import { InvoiceEditDialog } from '@/components/finance/invoice-edit-dialog'
import { toast } from 'sonner'
import { Zap, Pencil, Ban, CheckCircle2, Eye, Loader2 } from 'lucide-react'

interface Props {
  onReload: () => void
}

const statusConfig: Record<string, { label: string; className: string }> = {
  pendente: { label: 'Pendente', className: 'bg-yellow-100 text-yellow-800' },
  pago: { label: 'Pago', className: 'bg-green-100 text-green-800' },
  cancelado: { label: 'Cancelado', className: 'bg-red-100 text-red-800' },
  em_atraso: { label: 'Em Atraso', className: 'bg-orange-100 text-orange-800' },
}

export function InvoicesSection({ onReload }: Props) {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [generating, setGenerating] = useState(false)
  const [paying, setPaying] = useState<string | null>(null)
  const [detailInv, setDetailInv] = useState<Invoice | null>(null)
  const [editInv, setEditInv] = useState<Invoice | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [showReconciliation, setShowReconciliation] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>()

  const load = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      getInvoices()
        .then(setInvoices)
        .catch(() => toast.error('Erro ao carregar faturas'))
    }, 300)
  }, [])

  useEffect(() => {
    load()
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [load])
  useRealtime('invoices', load)

  const handleGenerate = async () => {
    setGenerating(true)
    try {
      const res = await generateBilling()
      toast.success(res.message || 'Faturamento gerado')
      load()
      onReload()
    } catch {
      toast.error('Erro ao gerar faturamento')
    }
    setGenerating(false)
  }

  const handlePay = async (id: string) => {
    setPaying(id)
    try {
      await payInvoice(id)
      toast.success('Fatura paga! Receita registrada no contexto PJ')
      load()
      onReload()
    } catch {
      toast.error('Erro ao processar pagamento')
    }
    setPaying(null)
  }

  const handleCancel = async (id: string) => {
    try {
      await cancelInvoice(id)
      toast.success('Fatura cancelada')
      load()
    } catch {
      toast.error('Erro ao cancelar fatura')
    }
  }

  const handleStatusChange = async (id: string, status: string) => {
    try {
      await updateInvoice(id, { status } as Partial<Invoice>)
      toast.success('Status atualizado')
      load()
    } catch {
      toast.error('Erro ao atualizar status')
    }
  }

  const handleEdit = (inv: Invoice) => {
    setEditInv(inv)
    setEditOpen(true)
  }

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold text-slate-800">Faturas & Faturamento</h2>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowReconciliation(!showReconciliation)}>
            {showReconciliation ? 'Ocultar Conciliação' : 'Conciliação'}
          </Button>
          <Button
            onClick={handleGenerate}
            disabled={generating}
            className="bg-teal-600 hover:bg-teal-700"
          >
            {generating ? (
              <Loader2 className="w-4 h-4 mr-1 animate-spin" />
            ) : (
              <Zap className="w-4 h-4 mr-1" />
            )}
            Gerar Faturamento
          </Button>
        </div>
      </div>

      {showReconciliation && <ReconciliationPanel />}

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead>Número</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Grupo</TableHead>
              <TableHead>Vencimento</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-center">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoices.map((inv) => (
              <TableRow key={inv.id} className="hover:bg-slate-50/50">
                <TableCell className="font-mono text-xs text-slate-600">
                  {inv.invoice_number}
                </TableCell>
                <TableCell className="font-medium text-slate-800">
                  {inv.expand?.client_id?.name || '-'}
                </TableCell>
                <TableCell className="text-slate-500">
                  {inv.expand?.group_id?.name || 'Individual'}
                </TableCell>
                <TableCell className="text-slate-500">
                  {new Date(inv.due_date).toLocaleDateString('pt-BR')}
                </TableCell>
                <TableCell className="text-right font-semibold text-slate-800">
                  {fmt(inv.amount)}
                </TableCell>
                <TableCell>
                  <Select value={inv.status} onValueChange={(v) => handleStatusChange(inv.id, v)}>
                    <SelectTrigger className="h-7 w-32 text-xs border-0 p-0">
                      <Badge className={statusConfig[inv.status]?.className || ''}>
                        {statusConfig[inv.status]?.label || inv.status}
                      </Badge>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pendente">Pendente</SelectItem>
                      <SelectItem value="pago">Pago</SelectItem>
                      <SelectItem value="cancelado">Cancelado</SelectItem>
                      <SelectItem value="em_atraso">Em Atraso</SelectItem>
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex justify-center gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => setDetailInv(inv)}
                    >
                      <Eye className="w-4 h-4 text-slate-500" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => handleEdit(inv)}
                    >
                      <Pencil className="w-4 h-4 text-slate-500" />
                    </Button>
                    {inv.status === 'pendente' && (
                      <>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          onClick={() => handlePay(inv.id)}
                          disabled={paying === inv.id}
                        >
                          {paying === inv.id ? (
                            <Loader2 className="w-4 h-4 animate-spin text-green-600" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 text-green-600" />
                          )}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          onClick={() => handleCancel(inv.id)}
                        >
                          <Ban className="w-4 h-4 text-red-500" />
                        </Button>
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {invoices.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-slate-400 py-8">
                  Nenhuma fatura gerada. Clique em "Gerar Faturamento" para criar.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!detailInv} onOpenChange={(v) => !v && setDetailInv(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Detalhes da Fatura</DialogTitle>
          </DialogHeader>
          {detailInv && (
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Número:</span>
                <span className="font-mono font-medium">{detailInv.invoice_number}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Cliente:</span>
                <span className="font-medium">{detailInv.expand?.client_id?.name || '-'}</span>
              </div>
              {detailInv.expand?.group_id && (
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Grupo:</span>
                  <span className="font-medium">{detailInv.expand.group_id.name}</span>
                </div>
              )}
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Status:</span>
                <Badge className={statusConfig[detailInv.status]?.className || ''}>
                  {statusConfig[detailInv.status]?.label}
                </Badge>
              </div>
              {detailInv.paid_date && (
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Pago em:</span>
                  <span>{new Date(detailInv.paid_date).toLocaleDateString('pt-BR')}</span>
                </div>
              )}
              <div className="border-t border-slate-200 pt-3">
                <p className="text-sm font-semibold text-slate-700 mb-2">Itens da Fatura</p>
                <div className="space-y-2">
                  {parseItems(detailInv.items).map((item: InvoiceItem, idx: number) => (
                    <div
                      key={idx}
                      className="flex justify-between text-sm bg-slate-50 rounded px-3 py-2"
                    >
                      <div>
                        <p className="font-medium text-slate-800">{item.name}</p>
                        <p className="text-xs text-slate-500">{item.description}</p>
                      </div>
                      <span className="font-semibold text-slate-700">{fmt(item.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3">
                <span className="font-bold text-slate-800">Total</span>
                <span className="font-bold text-teal-700">{fmt(detailInv.amount)}</span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <InvoiceEditDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        invoice={editInv}
        onSaved={load}
      />
    </div>
  )
}
