import { useState, useMemo, useRef, useEffect } from 'react'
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
import { PayFixedExpenseDialog } from '@/components/finance/pay-fixed-expense-dialog'
import { StickyTableContainer } from '@/components/finance/sticky-table-container'
import { type Transaction } from '@/services/transactions'
import { getTransactionFileUrl } from '@/services/finance-settings'
import { useRealtime } from '@/hooks/use-realtime'
import { formatBRDate, toISODate, toYearMonth, shortMonthLabel } from '@/lib/date-utils'
import {
  deduplicateTransactions,
  applySmartMappingToTransactions,
} from '@/services/finance-mapping'
import {
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  DollarSign,
  RefreshCw,
  Calendar,
  Sparkles,
  Paperclip,
} from 'lucide-react'
import { toast } from 'sonner'

interface Props {
  transactions: Transaction[]
  userId?: string
  onReload: () => void
  initialStatus?: string
  initialPeriod?: string
}

const FREQ_LABELS: Record<string, string> = {
  mensal: 'Mensal',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
}

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

function currentYearMonth(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function FixedExpenses({
  transactions,
  userId,
  onReload,
  initialStatus,
  initialPeriod,
}: Props) {
  const [createOpen, setCreateOpen] = useState(false)
  const [editTx, setEditTx] = useState<Transaction | null>(null)
  const [deleteTx, setDeleteTx] = useState<Transaction | null>(null)
  const [payTx, setPayTx] = useState<Transaction | null>(null)
  const [filterFreq, setFilterFreq] = useState('all')
  const [filterStatus, setFilterStatus] = useState(() =>
    initialStatus === 'pendente' || initialStatus === 'pago' ? initialStatus : 'all',
  )
  const [filterMonth, setFilterMonth] = useState<string>('') // '' => current month
  const [editAmountId, setEditAmountId] = useState<string | null>(null)
  const [editAmountValue, setEditAmountValue] = useState('')

  useEffect(() => {
    if (initialStatus === 'pendente' || initialStatus === 'pago') {
      setFilterStatus(initialStatus)
    }
  }, [initialStatus])

  useRealtime('transactions', onReload)

  // Build month options from the available fixed-expense transactions
  const safeTransactions = useMemo(
    () => (Array.isArray(transactions) ? transactions : []),
    [transactions],
  )

  const monthOptions = useMemo(() => {
    const set = new Set<string>()
    safeTransactions
      .filter((t) => t && t.category_group === 'fixed_expense' && t.is_active !== false)
      .forEach((t) => {
        const ym = toYearMonth(t.date)
        if (ym) set.add(ym)
      })
    set.add(currentYearMonth())
    return Array.from(set).sort().reverse()
  }, [safeTransactions])

  const activeMonth = filterMonth || currentYearMonth()
  const usingCurrentMonth = filterMonth === ''

  // All fixed expenses (across all months) — used for summary when no filter
  const allFixed = useMemo(() => {
    const mapped = applySmartMappingToTransactions(safeTransactions)
    return (Array.isArray(mapped) ? mapped : [])
      .filter((t) => t && t.category_group === 'fixed_expense')
      .filter((t) => t.is_active !== false)
  }, [safeTransactions])

  // Month-filtered list — FixedExpenses now honors the selected month so the
  // Resumo Geral and the table stay in sync.
  const filtered = useMemo(() => {
    const list = allFixed
      .filter((t) => toYearMonth(t.date) === activeMonth)
      .filter((t) => filterFreq === 'all' || t.frequency === filterFreq)
      .filter((t) => {
        if (filterStatus === 'pendente') return !t.paid_date
        if (filterStatus === 'pago') return !!t.paid_date
        return true
      })
      .sort((a, b) => toISODate(a.date).localeCompare(toISODate(b.date)))
    return deduplicateTransactions(list)
  }, [allFixed, activeMonth, filterFreq, filterStatus])

  // Summary always reflects the active month (current or selected)
  const pendingCount = useMemo(() => filtered.filter((t) => !t.paid_date).length, [filtered])
  const paidCount = useMemo(() => filtered.filter((t) => !!t.paid_date).length, [filtered])
  const totalPendingAmount = useMemo(
    () => filtered.filter((t) => !t.paid_date).reduce((sum, t) => sum + (t.amount || 0), 0),
    [filtered],
  )

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  const handleSaveAmount = async (id: string) => {
    const val = Number(editAmountValue)
    if (isNaN(val) || val < 0) {
      toast.error('Informe um valor válido')
      return
    }
    try {
      const { updateTransaction } = await import('@/services/transactions')
      await updateTransaction(id, { amount: val })
      toast.success('Valor ajustado para este ciclo!')
      setEditAmountId(null)
      onReload()
    } catch {
      toast.error('Erro ao atualizar valor')
    }
  }

  const monthLabel = (() => {
    const [y, m] = activeMonth.split('-')
    const mi = parseInt(m, 10) - 1
    return `${MONTH_NAMES[mi] || m}/${y}`
  })()

  return (
    <div className="space-y-4">
      {/* Section title */}
      <div className="flex items-center gap-2">
        <Calendar className="w-5 h-5 text-teal-600" />
        <h2 className="text-lg font-bold text-slate-800">Contas Fixas & Pagamentos</h2>
      </div>

      {/* Top summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium">Contas Pendentes</p>
            <p className="text-2xl font-bold text-amber-600">{pendingCount}</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center text-amber-600">
            <RefreshCw className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium">Total a Pagar (Pendentes)</p>
            <p className="text-2xl font-bold text-red-600">{fmt(totalPendingAmount)}</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center text-red-600">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium">Parcelas Liquidadas</p>
            <p className="text-2xl font-bold text-emerald-600">{paidCount}</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Month warning when no explicit month selected */}
      {usingCurrentMonth && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-center gap-2">
          <Calendar className="w-4 h-4 shrink-0" />
          <span>
            <strong>Exibindo dados do Mês Atual</strong> — {monthLabel}. Selecione um mês específico
            no filtro para visualizar outro período.
          </span>
        </div>
      )}

      <div className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label className="text-xs text-slate-500">Mês</Label>
            <Select
              value={filterMonth}
              onValueChange={(v) => setFilterMonth(v === '__all__' ? '' : v)}
            >
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Mês Atual" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Mês Atual</SelectItem>
                {monthOptions.map((ym) => (
                  <SelectItem key={ym} value={ym}>
                    {shortMonthLabel(ym)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-slate-500">Status</Label>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os Status</SelectItem>
                <SelectItem value="pendente">Pendentes</SelectItem>
                <SelectItem value="pago">Liquidadas (Pagas)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-slate-500">Frequência</Label>
            <Select value={filterFreq} onValueChange={setFilterFreq}>
              <SelectTrigger className="w-36">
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
        </div>
        <Button
          className="bg-teal-600 hover:bg-teal-700 text-white"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="w-4 h-4 mr-1" /> Nova Conta Fixa
        </Button>
      </div>

      <StickyTableContainer className="bg-white rounded-xl shadow-sm border border-slate-200">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead>Descrição</TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead>Recorrência</TableHead>
              <TableHead>Vencimento</TableHead>
              <TableHead className="text-right">Valor do Ciclo</TableHead>
              <TableHead>Status / Liquidação</TableHead>
              <TableHead>Comprovante</TableHead>
              <TableHead className="text-center">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((t) => {
              const isPaid = !!t.paid_date
              const freqText = FREQ_LABELS[t.frequency || 'mensal'] || 'Mensal'
              const comprovante = t.comprovante || ''

              return (
                <TableRow
                  key={t.id}
                  className={isPaid ? 'bg-emerald-50/40' : 'hover:bg-slate-50/50'}
                >
                  <TableCell className="font-medium text-slate-800">
                    <div className="flex flex-col">
                      <span>{t.description}</span>
                      {t.parent_transaction_id && (
                        <span className="text-[11px] text-slate-400 flex items-center gap-0.5">
                          <Sparkles className="w-3 h-3 text-teal-600 inline" /> Renovado
                          automaticamente
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-slate-500">{t.category || '-'}</TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className="text-purple-700 border-purple-200 bg-purple-50"
                    >
                      <RefreshCw className="w-3 h-3 mr-1" />
                      {freqText}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-slate-600 font-medium">
                    <div className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {formatBRDate(t.date)}
                    </div>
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
                          autoFocus
                        />
                        <Button
                          size="sm"
                          className="h-7 px-2 text-xs bg-teal-600 hover:bg-teal-700"
                          onClick={() => handleSaveAmount(t.id)}
                        >
                          OK
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-1 text-xs"
                          onClick={() => setEditAmountId(null)}
                        >
                          ✕
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end gap-1">
                        <span className="font-semibold text-slate-800">{fmt(t.amount)}</span>
                        {!isPaid && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-slate-400 hover:text-slate-700"
                            title="Ajustar valor variável deste ciclo"
                            onClick={() => {
                              setEditAmountId(t.id)
                              setEditAmountValue(String(t.amount))
                            }}
                          >
                            <Pencil className="w-3 h-3" />
                          </Button>
                        )}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    {isPaid ? (
                      <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        Pago em {formatBRDate(t.paid_date)}
                      </Badge>
                    ) : (
                      <Button
                        size="sm"
                        className="bg-emerald-600 hover:bg-emerald-700 text-white h-7 text-xs shadow-none"
                        onClick={() => setPayTx(t)}
                      >
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        Liquidar e Renovar
                      </Button>
                    )}
                  </TableCell>
                  <TableCell>
                    {comprovante ? (
                      <a
                        href={getTransactionFileUrl(t.id, comprovante)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline"
                        title="Ver comprovante"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        Anexo
                      </a>
                    ) : (
                      <span className="text-xs text-slate-300">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="flex justify-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        title="Editar conta fixa"
                        onClick={() => setEditTx(t)}
                      >
                        <Pencil className="w-4 h-4 text-slate-500" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                        title="Excluir"
                        onClick={() => setDeleteTx(t)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="text-center text-slate-400 py-8">
                  Nenhuma conta fixa encontrada para os filtros selecionados.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </StickyTableContainer>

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
      <PayFixedExpenseDialog
        open={!!payTx}
        onOpenChange={(v) => !v && setPayTx(null)}
        transaction={payTx}
        onPaid={onReload}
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
