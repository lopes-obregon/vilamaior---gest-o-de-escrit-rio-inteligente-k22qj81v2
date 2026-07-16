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
import {
  createTransaction,
  updateTransaction,
  type Transaction,
  type TransactionFormData,
} from '@/services/transactions'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  transaction?: Transaction | null
  userId?: string
  onSaved: () => void
}

const emptyForm: TransactionFormData = {
  description: '',
  amount: 0,
  type: 'entrada',
  date: new Date().toISOString().slice(0, 10),
  category: '',
}

export function TransactionFormDialog({ open, onOpenChange, transaction, userId, onSaved }: Props) {
  const isEdit = !!transaction
  const [form, setForm] = useState<TransactionFormData>(emptyForm)

  useEffect(() => {
    if (transaction) {
      setForm({
        description: transaction.description,
        amount: transaction.amount,
        type: transaction.type,
        date: transaction.date.slice(0, 10),
        category: transaction.category || '',
      })
    } else {
      setForm({ ...emptyForm, date: new Date().toISOString().slice(0, 10) })
    }
  }, [transaction, open])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const payload: TransactionFormData = {
        description: form.description,
        amount: Number(form.amount),
        type: form.type,
        date: form.date,
        category: form.category,
      }
      if (isEdit && transaction) {
        await updateTransaction(transaction.id, payload)
        toast.success('Transação atualizada!')
      } else {
        await createTransaction({ ...payload, created_by: userId || '' })
        toast.success('Transação registrada!')
      }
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
          <DialogTitle>{isEdit ? 'Editar Transação' : 'Registrar Transação'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div>
            <Label>Descrição</Label>
            <Input
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Valor (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.amount || ''}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>Tipo</Label>
              <Select
                value={form.type}
                onValueChange={(v) => setForm({ ...form, type: v as 'entrada' | 'saida' })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="entrada">Entrada</SelectItem>
                  <SelectItem value="saida">Saída</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Data</Label>
              <Input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </div>
            <div>
              <Label>Categoria</Label>
              <Input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              />
            </div>
          </div>
          <Button type="submit" className="w-full bg-blue-900 hover:bg-blue-800">
            Salvar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
