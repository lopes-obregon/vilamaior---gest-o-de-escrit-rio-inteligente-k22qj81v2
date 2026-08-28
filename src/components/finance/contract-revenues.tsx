import { useState, useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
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
import { StickyTableContainer } from '@/components/finance/sticky-table-container'
import { type Transaction } from '@/services/transactions'
import { Plus, Pencil, Trash2, Users, FileText } from 'lucide-react'
import { formatBRDate } from '@/lib/date-utils'

interface Props {
  transactions: Transaction[]
  users: any[]
  userId?: string
  onReload: () => void
}

export function ContractRevenues({ transactions, users, userId, onReload }: Props) {
  const [createOpen, setCreateOpen] = useState(false)
  const [editTx, setEditTx] = useState<Transaction | null>(null)
  const [deleteTx, setDeleteTx] = useState<Transaction | null>(null)

  const revenues = useMemo(
    () => transactions.filter((t) => t.category_group === 'contract_revenue'),
    [transactions],
  )

  const activeContracts = useMemo(
    () =>
      users.filter(
        (u) =>
          u.role === 'client' &&
          (u.contract_status === 'ativo' || !u.contract_status) &&
          (u.contract_value || 0) > 0,
      ),
    [users],
  )

  const totalMonthly = activeContracts.reduce((s, u) => {
    const val = u.contract_value || 0
    const period = u.billing_period || 'mensal'
    if (period === 'anual') return s + val / 12
    if (period === 'trimestral') return s + val / 3
    return s + val
  }, 0)
  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  return (
    <div className="space-y-4">
      {/* Section title */}
      <div className="flex items-center gap-2">
        <FileText className="w-5 h-5 text-teal-600" />
        <h2 className="text-lg font-bold text-slate-800">Contas e Receitas</h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="shadow-sm border border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-green-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Contratos Ativos</p>
              <p className="text-xl font-bold text-slate-800">{activeContracts.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-sm border border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
              <Plus className="w-5 h-5 text-blue-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Receita Mensal Prevista</p>
              <p className="text-xl font-bold text-blue-700">{fmt(totalMonthly)}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-sm border border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-teal-100 flex items-center justify-center shrink-0">
              <Plus className="w-5 h-5 text-teal-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Receitas Registradas</p>
              <p className="text-xl font-bold text-slate-800">{revenues.length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button
          className="bg-teal-600 hover:bg-teal-700 text-white"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="w-4 h-4 mr-1" /> Nova Receita
        </Button>
      </div>

      <StickyTableContainer className="bg-white rounded-xl shadow-sm border border-slate-200">
        <div className="px-4 py-3 border-b border-slate-100">
          <p className="text-sm font-semibold text-slate-700">Receitas Registradas</p>
        </div>
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Descrição</TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead className="text-center">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {revenues.map((t) => (
              <TableRow key={t.id} className="hover:bg-slate-50/50">
                <TableCell className="text-slate-500">{formatBRDate(t.date)}</TableCell>
                <TableCell className="font-medium text-slate-800">{t.description}</TableCell>
                <TableCell className="text-slate-500">{t.category || '-'}</TableCell>
                <TableCell className="text-right font-semibold text-green-700">
                  {fmt(t.amount)}
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex justify-center gap-1">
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
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {revenues.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-slate-400 py-8">
                  Nenhuma receita de contrato registrada.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </StickyTableContainer>

      {activeContracts.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200">
          <div className="px-4 py-3 border-b border-slate-100">
            <p className="text-sm font-semibold text-slate-700">Contratos de Clientes Ativos</p>
          </div>
          <StickyTableContainer>
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Periodicidade</TableHead>
                  <TableHead>Valor Contrato</TableHead>
                  <TableHead>Mensal Equiv.</TableHead>
                  <TableHead>Dia Faturamento</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeContracts.map((u) => {
                  const val = u.contract_value || 0
                  const period = u.billing_period || 'mensal'
                  const monthlyEquiv =
                    period === 'anual' ? val / 12 : period === 'trimestral' ? val / 3 : val
                  return (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium text-slate-800">{u.name}</TableCell>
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
                      <TableCell className="text-slate-600">{fmt(val)}</TableCell>
                      <TableCell className="text-green-700 font-semibold">
                        {fmt(monthlyEquiv)}
                      </TableCell>
                      <TableCell className="text-slate-500">
                        Dia {u.contract_billing_day || 5}
                      </TableCell>
                      <TableCell>
                        <Badge className="bg-green-100 text-green-800">Ativo</Badge>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </StickyTableContainer>
        </div>
      )}

      <TransactionFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        userId={userId}
        defaultCategoryGroup="contract_revenue"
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
