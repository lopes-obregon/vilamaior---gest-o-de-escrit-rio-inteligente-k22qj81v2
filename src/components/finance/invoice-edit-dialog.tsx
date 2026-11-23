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
import { getContracts, type Contract } from '@/services/contracts'
import { getContractFinalValue } from '@/lib/contract-value'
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
  const [contracts, setContracts] = useState<Contract[]>([])
  const [loadingContracts, setLoadingContracts] = useState(false)
  const [form, setForm] = useState({
    invoice_number: '',
    amount: 0,
    due_date: '',
    paid_date: '',
    status: 'pendente',
    contract_id: '',
  })

  useEffect(() => {
    if (open) {
      setLoadingContracts(true)
      getContracts()
        .then((list) => setContracts(list))
        .catch(() => {})
        .finally(() => setLoadingContracts(false))
    }
  }, [open])

  useEffect(() => {
    if (invoice) {
      setForm({
        invoice_number: invoice.invoice_number || '',
        amount: invoice.amount || 0,
        due_date: invoice.due_date ? invoice.due_date.slice(0, 10) : '',
        paid_date: invoice.paid_date ? invoice.paid_date.slice(0, 10) : '',
        status: invoice.status || 'pendente',
        contract_id: invoice.contract_id || '',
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
        contract_id: form.contract_id || '',
        due_date: form.due_date,
        paid_date:
          form.status === 'pago' || form.status === 'paga'
            ? form.paid_date || new Date().toISOString().slice(0, 10)
            : form.paid_date || '',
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
            <Label>Contrato Vinculado</Label>
            <Select
              value={form.contract_id || 'none'}
              onValueChange={(v) => setForm({ ...form, contract_id: v === 'none' ? '' : v })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione o contrato..." />
              </SelectTrigger>
              <SelectContent className="max-h-60">
                <SelectItem value="none">Nenhum contrato (fatura avulsa)</SelectItem>
                {contracts
                  .filter((c) => !invoice?.client_id || c.client_id === invoice.client_id)
                  .map((c) => {
                    const fee = getContractFinalValue(c)
                    const fmtFee = new Intl.NumberFormat('pt-BR', {
                      style: 'currency',
                      currency: 'BRL',
                    }).format(fee)
                    return (
                      <SelectItem key={c.id} value={c.id}>
                        {c.title || 'Contrato'} — {fmtFee} ({c.billing_period || 'mensal'})
                      </SelectItem>
                    )
                  })}
                {contracts.some((c) => invoice?.client_id && c.client_id !== invoice.client_id) && (
                  <>
                    <div className="px-2 py-1 text-[10px] font-bold text-amber-600 uppercase border-t mt-1">
                      Contratos de outros clientes
                    </div>
                    {contracts
                      .filter((c) => invoice?.client_id && c.client_id !== invoice.client_id)
                      .slice(0, 20)
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id} className="text-xs">
                          ⚠️ {c.expand?.client_id?.name || 'Cliente'} — {c.title || 'Contrato'}
                        </SelectItem>
                      ))}
                  </>
                )}
              </SelectContent>
            </Select>
            <p className="text-xs text-slate-400 mt-1">
              Vincule ou altere o contrato desta fatura para manter os lançamentos organizados.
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
                <SelectItem value="parcial">Parcial</SelectItem>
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
