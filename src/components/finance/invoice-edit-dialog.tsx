import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { type Invoice, updateInvoice } from '@/services/invoices'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  invoice: Invoice | null
  /** Chamado quando a fatura é salva. Como o dialog edita a fatura (incl. seu
   * status), o backend pode ativar/desativar a transação de receita vinculada
   * — o chamador deve recarregar também as transações do Resumo Geral. */
  onSaved: () => void
}

export function InvoiceEditDialog({ open, onOpenChange, invoice, onSaved }: Props) {
  const [form, setForm] = useState({
    invoice_number: '',
    amount: 0,
    due_date: '',
    paid_date: '',
    status: 'pendente',
  })

  useEffect(() => {
    if (invoice) {
      setForm({
        invoice_number: invoice.invoice_number || '',
        amount: invoice.amount || 0,
        due_date: invoice.due_date ? invoice.due_date.slice(0, 10) : '',
        paid_date: invoice.paid_date ? invoice.paid_date.slice(0, 10) : '',
        status: invoice.status || 'pendente',
      })
    }
  }, [invoice, open])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!invoice) return
    try {
      await updateInvoice(invoice.id, {
        invoice_number: form.invoice_number,
        amount: Number(form.amount),
        due_date: form.due_date,
        paid_date:
          form.status === 'pago'
            ? form.paid_date || new Date().toISOString().slice(0, 10)
            : form.paid_date,
        status: form.status as Invoice['status'],
      })
      toast.success('Fatura atualizada')
      onOpenChange(false)
      onSaved()
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar Fatura</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div>
            <Label>Número da Fatura</Label>
            <Input
              value={form.invoice_number}
              onChange={(e) => setForm({ ...form, invoice_number: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Valor (R$)</Label>
              <Input
                type="number"
                step="0.01"
                required
                value={form.amount || ''}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>Vencimento</Label>
              <Input
                type="date"
                required
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Data do Pagamento</Label>
            <Input
              type="date"
              value={form.paid_date}
              onChange={(e) => setForm({ ...form, paid_date: e.target.value })}
            />
            <p className="text-xs text-slate-400 mt-1">
              Informe a data real em que a fatura foi paga para manter o histórico consistente.
            </p>
          </div>
          <div>
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
                <SelectItem value="cancelado">Cancelado</SelectItem>
                <SelectItem value="em_atraso">Em Atraso</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" className="w-full bg-blue-900 hover:bg-blue-800">
            Salvar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
