import { useEffect, useState, useMemo } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import { getTransactions, type Transaction } from '@/services/transactions'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { TransactionFormDialog } from '@/components/finance/transaction-form-dialog'
import { TransactionDeleteDialog } from '@/components/finance/transaction-delete-dialog'
import { CsvImportDialog } from '@/components/finance/csv-import-dialog'
import { DocumentUploadCenter } from '@/components/finance/document-upload-center'
import { InvoiceUploadDialog } from '@/components/finance/invoice-upload-dialog'
import { ResetDataDialog } from '@/components/finance/reset-data-dialog'
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Plus,
  Upload,
  Pencil,
  Trash2,
  FileText,
  RotateCcw,
} from 'lucide-react'

export default function Financeiro() {
  const { user } = useAuth()
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [createOpen, setCreateOpen] = useState(false)
  const [editTx, setEditTx] = useState<Transaction | null>(null)
  const [deleteTx, setDeleteTx] = useState<Transaction | null>(null)
  const [csvOpen, setCsvOpen] = useState(false)
  const [invoiceOpen, setInvoiceOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [filterType, setFilterType] = useState('all')
  const [filterStart, setFilterStart] = useState('')
  const [filterEnd, setFilterEnd] = useState('')

  const load = () => getTransactions().then(setTransactions)
  useEffect(() => {
    load()
  }, [])
  useRealtime('transactions', load)

  const filtered = useMemo(
    () =>
      transactions.filter((t) => {
        if (filterType !== 'all' && t.type !== filterType) return false
        if (filterStart && new Date(t.date) < new Date(filterStart)) return false
        if (filterEnd && new Date(t.date) > new Date(filterEnd)) return false
        return true
      }),
    [transactions, filterType, filterStart, filterEnd],
  )

  const totals = useMemo(() => {
    const entradas = filtered.filter((t) => t.type === 'entrada').reduce((s, t) => s + t.amount, 0)
    const saidas = filtered.filter((t) => t.type === 'saida').reduce((s, t) => s + t.amount, 0)
    return { entradas, saidas, saldo: entradas - saidas }
  }, [filtered])

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  const cards = [
    {
      label: 'Saldo Total',
      value: totals.saldo,
      icon: Wallet,
      bg: 'bg-blue-100',
      color: 'text-blue-700',
    },
    {
      label: 'Total Entradas',
      value: totals.entradas,
      icon: TrendingUp,
      bg: 'bg-green-100',
      color: 'text-green-700',
    },
    {
      label: 'Total Saídas',
      value: totals.saidas,
      icon: TrendingDown,
      bg: 'bg-red-100',
      color: 'text-red-700',
    },
  ]

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-slate-800">Financeiro</h1>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700"
            onClick={() => setResetOpen(true)}
          >
            <RotateCcw className="w-4 h-4 mr-1" /> Resetar Dados
          </Button>
          <Button variant="outline" onClick={() => setCsvOpen(true)}>
            <Upload className="w-4 h-4 mr-1" /> Importar Dados Reais
          </Button>
          <Button variant="outline" onClick={() => setInvoiceOpen(true)}>
            <FileText className="w-4 h-4 mr-1" /> Processar Fatura
          </Button>
          <Button
            className="bg-teal-600 hover:bg-teal-700 text-white shadow-sm"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="w-4 h-4 mr-1" /> Nova Transação
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {cards.map((c) => (
          <Card key={c.label} className="shadow-sm border border-slate-200">
            <CardContent className="p-5 flex items-center gap-4">
              <div className={`w-12 h-12 rounded-xl ${c.bg} flex items-center justify-center`}>
                <c.icon className={`w-6 h-6 ${c.color}`} />
              </div>
              <div>
                <p className="text-sm text-slate-500">{c.label}</p>
                <p className={`text-2xl font-bold ${c.color}`}>{fmt(c.value)}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
            <div className="flex flex-wrap items-end gap-4">
              <div>
                <Label className="text-xs text-slate-500">Tipo</Label>
                <Select value={filterType} onValueChange={setFilterType}>
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    <SelectItem value="entrada">Entradas</SelectItem>
                    <SelectItem value="saida">Saídas</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-slate-500">De</Label>
                <Input
                  type="date"
                  value={filterStart}
                  onChange={(e) => setFilterStart(e.target.value)}
                  className="w-44"
                />
              </div>
              <div>
                <Label className="text-xs text-slate-500">Até</Label>
                <Input
                  type="date"
                  value={filterEnd}
                  onChange={(e) => setFilterEnd(e.target.value)}
                  className="w-44"
                />
              </div>
              {(filterType !== 'all' || filterStart || filterEnd) && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setFilterType('all')
                    setFilterStart('')
                    setFilterEnd('')
                  }}
                >
                  Limpar
                </Button>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Categoria</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-center">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((t) => (
                  <TableRow key={t.id} className="hover:bg-slate-50/50">
                    <TableCell className="text-slate-500">
                      {new Date(t.date).toLocaleDateString('pt-BR')}
                    </TableCell>
                    <TableCell className="font-medium text-slate-800">{t.description}</TableCell>
                    <TableCell className="text-slate-500">{t.category || '-'}</TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={
                          t.type === 'entrada'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-red-100 text-red-800'
                        }
                      >
                        {t.type === 'entrada' ? 'Entrada' : 'Saída'}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold ${t.type === 'entrada' ? 'text-green-700' : 'text-red-700'}`}
                    >
                      {t.type === 'entrada' ? '+' : '-'} {fmt(t.amount)}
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
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-slate-400 py-8">
                      Nenhuma transação encontrada.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        <div className="lg:col-span-1">
          <DocumentUploadCenter />
        </div>
      </div>

      <TransactionFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        userId={user?.id}
        onSaved={load}
      />
      <TransactionFormDialog
        open={!!editTx}
        onOpenChange={(v) => !v && setEditTx(null)}
        transaction={editTx}
        userId={user?.id}
        onSaved={load}
      />
      <TransactionDeleteDialog
        open={!!deleteTx}
        onOpenChange={(v) => !v && setDeleteTx(null)}
        transaction={deleteTx}
        onDeleted={load}
      />
      <CsvImportDialog
        open={csvOpen}
        onOpenChange={setCsvOpen}
        userId={user?.id}
        onImported={load}
      />
      <InvoiceUploadDialog
        open={invoiceOpen}
        onOpenChange={setInvoiceOpen}
        userId={user?.id}
        onSaved={load}
      />
      <ResetDataDialog open={resetOpen} onOpenChange={setResetOpen} onReset={load} />
    </div>
  )
}
