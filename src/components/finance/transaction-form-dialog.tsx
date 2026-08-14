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
  type CategoryGroup,
  type AccountType,
  type Frequency,
} from '@/services/transactions'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { CategorySelect } from '@/components/finance/category-select'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  transaction?: Transaction | null
  userId?: string
  defaultCategoryGroup?: CategoryGroup
  onSaved: () => void
}

const emptyForm: TransactionFormData = {
  description: '',
  amount: 0,
  type: 'entrada',
  date: new Date().toISOString().slice(0, 10),
  category: '',
  category_group: 'banking',
  account_type: 'pj',
  frequency: 'mensal',
}

function getTodayDate(): string {
  return new Date().toISOString().slice(0, 10)
}

export function TransactionFormDialog({
  open,
  onOpenChange,
  transaction,
  userId,
  defaultCategoryGroup = 'banking',
  onSaved,
}: Props) {
  const isEdit = !!transaction
  const [form, setForm] = useState<TransactionFormData>({
    ...emptyForm,
    category_group: defaultCategoryGroup,
  })

  useEffect(() => {
    if (transaction) {
      setForm({
        description: transaction.description,
        amount: transaction.amount,
        type: transaction.type,
        date: transaction.date.slice(0, 10),
        category: transaction.category || '',
        category_group: transaction.category_group || defaultCategoryGroup,
        account_type: transaction.account_type || 'pj',
        frequency: transaction.frequency || 'mensal',
      })
    } else {
      setForm({
        ...emptyForm,
        date: getTodayDate(),
        category_group: defaultCategoryGroup,
        account_type: 'pj',
      })
    }
  }, [transaction, open, defaultCategoryGroup])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const payload: TransactionFormData = {
        description: form.description,
        amount: Number(form.amount),
        type: form.type,
        date: form.date,
        category: form.category,
        category_group: form.category_group,
        account_type: form.account_type || 'pj',
        frequency: form.category_group === 'fixed_expense' ? form.frequency : undefined,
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
              <Label>Categoria</Label>
              <CategorySelect
                value={form.category}
                onChange={(v) => setForm({ ...form, category: v })}
                type={form.type}
                categoryGroup={(form.category_group as CategoryGroup) || 'banking'}
              />
            </div>
            <div>
              <Label>Grupo</Label>
              <Select
                value={form.category_group}
                onValueChange={(v) => setForm({ ...form, category_group: v as CategoryGroup })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="banking">Movimentação Bancária</SelectItem>
                  <SelectItem value="fixed_expense">Conta Fixa</SelectItem>
                  <SelectItem value="contract_revenue">Contrato / Receita</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Tipo de Conta</Label>
            <Select
              value={form.account_type || 'pj'}
              onValueChange={(v) => setForm({ ...form, account_type: v as AccountType })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pessoal">Pessoal</SelectItem>
                <SelectItem value="pj">PJ (Empresa)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {form.category_group === 'fixed_expense' && (
            <div>
              <Label>Frequência</Label>
              <Select
                value={form.frequency || 'mensal'}
                onValueChange={(v) => setForm({ ...form, frequency: v as Frequency })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mensal">Mensal</SelectItem>
                  <SelectItem value="trimestral">Trimestral</SelectItem>
                  <SelectItem value="semestral">Semestral</SelectItem>
                  <SelectItem value="anual">Anual</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          <div>
            <Label>Data</Label>
            <Input
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
          </div>
          <Button type="submit" className="w-full bg-blue-900 hover:bg-blue-800">
            Salvar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
