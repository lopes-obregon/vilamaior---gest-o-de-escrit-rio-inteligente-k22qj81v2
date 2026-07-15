import { useEffect, useState, useMemo } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import {
  getTransactions,
  createTransaction,
  type Transaction,
  type TransactionFormData,
} from '@/services/transactions'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { TrendingUp, TrendingDown, Wallet, Plus } from 'lucide-react'

export default function Financeiro() {
  const { user } = useAuth()
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [open, setOpen] = useState(false)
  const [filterType, setFilterType] = useState<string>('all')
  const [filterStart, setFilterStart] = useState('')
  const [filterEnd, setFilterEnd] = useState('')
  const [form, setForm] = useState<TransactionFormData>({
    description: '',
    amount: 0,
    type: 'entrada',
    date: new Date().toISOString().slice(0, 10),
    category: '',
  })

  const load = () => getTransactions().then(setTransactions)
  useEffect(() => {
    load()
  }, [])
  useRealtime('transactions', load)

  const filtered = useMemo(() => {
    return transactions.filter((t) => {
      if (filterType !== 'all' && t.type !== filterType) return false
      if (filterStart && new Date(t.date) < new Date(filterStart)) return false
      if (filterEnd && new Date(t.date) > new Date(filterEnd)) return false
      return true
    })
  }, [transactions, filterType, filterStart, filterEnd])

  const totals = useMemo(() => {
    const entradas = filtered
      .filter((t) => t.type === 'entrada')
      .reduce((sum, t) => sum + t.amount, 0)
    const saidas = filtered.filter((t) => t.type === 'saida').reduce((sum, t) => sum + t.amount, 0)
    return { entradas, saidas, saldo: entradas - saidas }
  }, [filtered])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await createTransaction({
        ...form,
        amount: Number(form.amount),
        created_by: user?.id,
      } as TransactionFormData)
      toast.success('Transação registrada!')
      setOpen(false)
      setForm({
        description: '',
        amount: 0,
        type: 'entrada',
        date: new Date().toISOString().slice(0, 10),
        category: '',
      })
      load()
    } catch {
      toast.error('Erro ao registrar transação')
    }
  }

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-slate-800">Financeiro</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="bg-teal-600 hover:bg-teal-700 text-white shadow-sm">
              <Plus className="w-4 h-4 mr-1" /> Nova Transação
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Registrar Transação</DialogTitle>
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
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="shadow-sm border border-slate-200">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center">
              <Wallet className="w-6 h-6 text-blue-700" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Saldo Total</p>
              <p className="text-2xl font-bold text-slate-800">{formatCurrency(totals.saldo)}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-sm border border-slate-200">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-green-700" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Total Entradas</p>
              <p className="text-2xl font-bold text-green-700">{formatCurrency(totals.entradas)}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-sm border border-slate-200">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-red-100 flex items-center justify-center">
              <TrendingDown className="w-6 h-6 text-red-700" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Total Saídas</p>
              <p className="text-2xl font-bold text-red-700">{formatCurrency(totals.saidas)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 space-y-4">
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
                  {t.type === 'entrada' ? '+' : '-'} {formatCurrency(t.amount)}
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-slate-400 py-8">
                  Nenhuma transação encontrada.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
