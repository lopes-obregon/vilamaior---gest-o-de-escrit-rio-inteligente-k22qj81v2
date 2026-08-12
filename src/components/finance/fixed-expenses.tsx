import { useState, useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { TransactionFormDialog } from '@/components/finance/transaction-form-dialog'
import { TransactionDeleteDialog } from '@/components/finance/transaction-delete-dialog'
import { type Transaction, updateTransaction, markTransactionAsPaid } from '@/services/transactions'
import { Plus, Pencil, Trash2, CheckCircle2, DollarSign } from 'lucide-react'
import { toast } from 'sonner'

interface Props {
  transactions: Transaction[]
  userId?: string
  onReload: () => void
}

const FREQ_LABELS: Record<string, string> = {
  mensal: 'Mensal',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
}

export function FixedExpenses({ transactions, userId, onReload }: Props) {
  const [createOpen, setCreateOpen] = useState(false)
  const [editTx, setEditTx] = useState<Transaction | null>(null)
  const [deleteTx, setDeleteTx] = useState<Transaction | null>(null)
  const [filterFreq, setFilterFreq] = useState('all')
  const [editAmountId, setEditAmountId] = useState<string | null>(null)
  const [editAmountValue, setEditAmountValue] = useState('')

  const filtered = useMemo(
    () =>
      transactions
        .filter((t) => t.category_group === 'fixed_expense')
        .filter((t) => filterFreq === 'all' || t.frequency === filterFreq)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
    [transactions, filterFreq],
  )

  const templates = filtered.filter((t) => !t.parent_transaction_id)
  const instances = filtered.filter((t) => t.parent_transaction_id)
  const paidCount = instances.filter((t) => t.paid_date).length
  const totalMensal = templates
    .filter((t) => t.frequency === 'mensal')
    .reduce((s, t) => s + t.amount, 0)

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  const handleMarkPaid = async (id: string) => {
    try {
      await markTransactionAsPaid(id, new Date().toISOString().slice(0, 10))
      toast.success('Despesa marcada como paga')
      onReload()
    } catch {
      toast.error('Erro ao marcar como paga')
    }
  }

  const handleSaveAmount = async (id: string) => {
    try {
      await updateTransaction(id, { amount: Number(editAmountValue) })
      toast.success('Valor atualizado')
      setEditAmountId(null)
      onReload()
    } catch {
      toast.error('Erro ao atualizar valor')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="flex items-end gap-3">
          <div>
            <Label className="text-xs text-slate-500">Frequência</Label>
            <Select value={filterFreq} onValueChange={setFilterFreq}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="mensal">Mensal</SelectItem>
                <SelectItem value="trimestral">Trimestral</SelectItem>
                <SelectItem value="semestral">Semestral</SelectItem>
                <SelectItem value="anual">Anual</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {totalMensal > 0 && (
            <div className="text-sm text-slate-500 pb-2">
              Total mensal fixo: <span className="font-bold text-red-600">{fmt(totalMensal)}</span>
            </div>
          )}
          {instances.length > 0 && (
            <div className="text-sm text-slate-500 pb-2">
              Instâncias: <span className="font-bold text-slate-700">{instances.length}</span> ·
              Pagas: <span className="font-bold text-green-600">{paidCount}</span>
            </div>
          )}
        </div>
        <Button
          className="bg-teal-600 hover:bg-teal-700 text-white"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="w-4 h-4 mr-1" /> Nova Conta Fixa
        </Button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead>Descrição</TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Frequência</TableHead>
              <TableHead>Data</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead>Pago em</TableHead>
              <TableHead className="text-center">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((t) => {
              const isInstance = !!t.parent_transaction_id
              const isPaid = !!t.paid_date
              return (
                <TableRow key={t.id} className={isPaid ? 'bg-green-50/50' : 'hover:bg-slate-50/50'}>
                  <TableCell className="font-medium text-slate-800">{t.description}</TableCell>
                  <TableCell className="text-slate-500">{t.category || '-'}</TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={isInstance ? 'text-blue-700' : 'text-purple-700'}
                    >
                      {isInstance ? 'Mensal' : 'Recorrente'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {!isInstance && (
                      <Badge variant="outline" className="text-orange-700">
                        {FREQ_LABELS[t.frequency || 'mensal'] || 'Mensal'}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-slate-500">
                    {new Date(t.date).toLocaleDateString('pt-BR')}
                  </TableCell>
                  <TableCell className="text-right">
                    {editAmountId === t.id ? (
                      <div className="flex items-center gap-1 justify-end">
                        <Input
                          type="number"
                          step="0.01"
                          value={editAmountValue}
                          onChange={(e) => setEditAmountValue(e.target.value)}
                          className="w-24 h-7 text-xs"
                        />
                        <Button
                          size="sm"
                          className="h-7 px-2"
                          onClick={() => handleSaveAmount(t.id)}
                        >
                          OK
                        </Button>
                      </div>
                    ) : (
                      <span
                        className="font-semibold text-red-700 cursor-pointer"
                        onClick={() => {
                          if (isInstance) {
                            setEditAmountId(t.id)
                            setEditAmountValue(String(t.amount))
                          }
                        }}
                      >
                        {fmt(t.amount)}
                        {isInstance && (
                          <DollarSign className="inline w-3 h-3 ml-1 text-slate-400" />
                        )}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {isPaid ? (
                      <Badge className="bg-green-100 text-green-800">
                        {new Date(t.paid_date!).toLocaleDateString('pt-BR')}
                      </Badge>
                    ) : isInstance ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => handleMarkPaid(t.id)}
                      >
                        <CheckCircle2 className="w-3 h-3 mr-1" /> Pagar
                      </Button>
                    ) : (
                      <span className="text-slate-300">-</span>
                    )}
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="flex justify-center gap-1">
                      {!isInstance && (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => setEditTx(t)}
                          >
                            <Pencil className="w-4 h-4 text-slate-500" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => setDeleteTx(t)}
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="text-center text-slate-400 py-8">
                  Nenhuma conta fixa cadastrada.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <TransactionFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        userId={userId}
        defaultCategoryGroup="fixed_expense"
        onSaved={onReload}
      />
      <TransactionFormDialog
        open={!!editTx}
        onOpenChange={(v) => !v && setEditTx(null)}
        transaction={editTx}
        userId={userId}
        onSaved={onReload}
      />
      <TransactionDeleteDialog
        open={!!deleteTx}
        onOpenChange={(v) => !v && setDeleteTx(null)}
        transaction={deleteTx}
        onDeleted={onReload}
      />
    </div>
  )
}
