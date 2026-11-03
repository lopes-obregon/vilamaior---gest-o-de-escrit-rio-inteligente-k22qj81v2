import { useState, useMemo, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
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
import { TransactionFormDialog } from '@/components/finance/transaction-form-dialog'
import { TransactionDeleteDialog } from '@/components/finance/transaction-delete-dialog'
import { CsvImportDialog } from '@/components/finance/csv-import-dialog'
import { BulkAccountTypeDialog } from '@/components/finance/bulk-account-type-dialog'
import { StickyTableContainer } from '@/components/finance/sticky-table-container'
import { type Transaction } from '@/services/transactions'
import { formatBRDate } from '@/lib/date-utils'
import { Plus, Upload, Pencil, Trash2, ArrowLeftRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import {
  deduplicateTransactions,
  applySmartMappingToTransactions,
} from '@/services/finance-mapping'
import { ExportDropdown } from '@/components/export-dropdown'
import { exportToCsv, exportToPrint, ExportColumn } from '@/lib/export-utils'

interface Props {
  transactions: Transaction[]
  userId?: string
  onReload: () => void
  initialType?: string
  initialPeriod?: string
  initialStatus?: string
  initialAccount?: string
}

export function BankingMovements({
  transactions,
  userId,
  onReload,
  initialType,
  initialPeriod,
  initialStatus,
  initialAccount,
}: Props) {
  const [createOpen, setCreateOpen] = useState(false)
  const [editTx, setEditTx] = useState<Transaction | null>(null)
  const [deleteTx, setDeleteTx] = useState<Transaction | null>(null)
  const [csvOpen, setCsvOpen] = useState(false)
  const [filterAccount, setFilterAccount] = useState(() =>
    initialAccount === 'pessoal' || initialAccount === 'pj' ? initialAccount : 'all',
  )
  const [filterType, setFilterType] = useState(() =>
    initialType === 'entrada' || initialType === 'saida' ? initialType : 'all',
  )
  const [filterStatus, setFilterStatus] = useState(() =>
    initialStatus === 'pendente' || initialStatus === 'pago' ? initialStatus : 'all',
  )
  const [filterPeriod, setFilterPeriod] = useState<string>(() =>
    initialPeriod === 'vencidas' || initialPeriod === 'futuras' ? initialPeriod : 'all',
  )
  const [filterStart, setFilterStart] = useState('')
  const [filterEnd, setFilterEnd] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [bulkAccountTypeOpen, setBulkAccountTypeOpen] = useState(false)

  // Atualiza filtros se os initialProps mudarem
  useEffect(() => {
    if (initialType === 'entrada' || initialType === 'saida') {
      setFilterType(initialType)
    }
    if (initialStatus === 'pendente' || initialStatus === 'pago') {
      setFilterStatus(initialStatus)
    }
    if (initialPeriod === 'vencidas' || initialPeriod === 'futuras') {
      setFilterPeriod(initialPeriod)
    }
    if (initialAccount === 'pessoal' || initialAccount === 'pj') {
      setFilterAccount(initialAccount)
    }
  }, [initialType, initialPeriod, initialStatus, initialAccount])

  const filtered = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10)
    const safeTx = Array.isArray(transactions) ? transactions : []
    const mappedList = applySmartMappingToTransactions(safeTx)
    const baseFiltered = mappedList.filter((t) => {
      if (!t || typeof t !== 'object') return false
      if (t.is_active === false) return false
      // Se não tem período especial selecionado, foca em banking
      // Se tem período vindo de Contas Pendentes ('vencidas' ou 'futuras'), inclui qualquer grupo pendente
      if (filterPeriod === 'all' && t.category_group !== 'banking') return false

      if (filterAccount !== 'all' && t.account_type !== filterAccount) return false
      if (filterType !== 'all' && t.type !== filterType) return false

      // Status pago/pendente
      if (filterStatus === 'pendente' && t.paid_date) return false
      if (filterStatus === 'pago' && !t.paid_date) return false

      // Período relativo (vencidas até hoje vs futuras)
      if (filterPeriod === 'vencidas') {
        const tDateStr = t.date ? String(t.date).slice(0, 10) : ''
        if (!tDateStr || tDateStr > todayStr) return false
      } else if (filterPeriod === 'futuras') {
        const tDateStr = t.date ? String(t.date).slice(0, 10) : ''
        if (!tDateStr || tDateStr <= todayStr) return false
      }

      if (filterStart) {
        const tDate = t.date ? new Date(t.date) : null
        const sDate = new Date(filterStart)
        if (!tDate || isNaN(tDate.getTime()) || isNaN(sDate.getTime()) || tDate < sDate) {
          return false
        }
      }
      if (filterEnd) {
        const tDate = t.date ? new Date(t.date) : null
        const eDate = new Date(filterEnd)
        if (!tDate || isNaN(tDate.getTime()) || isNaN(eDate.getTime()) || tDate > eDate) {
          return false
        }
      }
      return true
    })
    return deduplicateTransactions(baseFiltered)
  }, [transactions, filterAccount, filterType, filterStatus, filterPeriod, filterStart, filterEnd])

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  const allSelected = filtered.length > 0 && filtered.every((t) => selectedIds.has(t.id))
  const someSelected = filtered.some((t) => selectedIds.has(t.id))
  const selectedCount = selectedIds.size
  const selectedTransactions = filtered.filter((t) => selectedIds.has(t.id))

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(filtered.map((t) => t.id)))
    }
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const handleBulkDelete = () => {
    if (selectedCount === 0) {
      toast.error('Selecione pelo menos uma transação para excluir.')
      return
    }
    setBulkDeleteOpen(true)
  }

  const handleBulkDeleted = () => {
    setSelectedIds(new Set())
    onReload()
  }

  const handleBulkAccountType = () => {
    if (selectedCount === 0) {
      toast.error('Selecione pelo menos uma transação para alterar.')
      return
    }
    setBulkAccountTypeOpen(true)
  }

  const handleBulkAccountTypeUpdated = () => {
    setSelectedIds(new Set())
    onReload()
  }

  // Export Columns & Handlers for Banking Movements
  const exportColumns: ExportColumn<Transaction>[] = [
    {
      header: 'Data',
      format: (t) => formatBRDate(t.date),
    },
    {
      header: 'Descrição',
      format: (t) => t.description,
    },
    {
      header: 'Conta',
      format: (t) => (t.account_type === 'pessoal' ? 'Pessoal' : 'PJ'),
    },
    {
      header: 'Tipo',
      format: (t) => (t.type === 'entrada' ? 'Entrada' : 'Saída'),
    },
    {
      header: 'Valor',
      format: (t) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(t.amount),
    },
    {
      header: 'Categoria',
      format: (t) => t.category || '-',
    },
  ]

  const handleExportCsv = () => {
    exportToCsv('relatorio_transacoes_bancarias', exportColumns, filtered)
    toast.success('Planilha de transações exportada com sucesso!')
  }

  const handleExportPrint = () => {
    const totalEntradas = filtered
      .filter((t) => t.type === 'entrada')
      .reduce((sum, t) => sum + (t.amount || 0), 0)
    const totalSaidas = filtered
      .filter((t) => t.type === 'saida')
      .reduce((sum, t) => sum + (t.amount || 0), 0)
    const saldo = totalEntradas - totalSaidas

    const summary = `<span>Entradas: ${fmt(totalEntradas)}</span><span>Saídas: ${fmt(totalSaidas)}</span><span>Saldo do Período: ${fmt(saldo)}</span>`

    exportToPrint(
      'Extrato e Movimentações Financeiras',
      'Relatório de transações bancárias e conciliação',
      exportColumns,
      filtered,
      summary,
    )
    toast.success('Relatório gerado para impressão!')
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label className="text-xs text-slate-500">Conta</Label>
            <Select value={filterAccount} onValueChange={setFilterAccount}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="pessoal">Pessoal</SelectItem>
                <SelectItem value="pj">PJ</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-slate-500">Tipo</Label>
            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger className="w-32">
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
            <Label className="text-xs text-slate-500">Status</Label>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="pendente">Pendentes</SelectItem>
                <SelectItem value="pago">Pagas/Liquidadas</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-slate-500">Vencimento</Label>
            <Select value={filterPeriod} onValueChange={setFilterPeriod}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="vencidas">Vencidas (até hoje)</SelectItem>
                <SelectItem value="futuras">Parcelas Futuras</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-slate-500">De</Label>
            <Input
              type="date"
              value={filterStart}
              onChange={(e) => setFilterStart(e.target.value)}
              className="w-40"
            />
          </div>
          <div>
            <Label className="text-xs text-slate-500">Até</Label>
            <Input
              type="date"
              value={filterEnd}
              onChange={(e) => setFilterEnd(e.target.value)}
              className="w-40"
            />
          </div>
          <div className="flex items-center gap-2 ml-2">
            {selectedCount > 0 && (
              <Badge variant="secondary" className="bg-slate-800 text-white">
                {selectedCount} selecionada{selectedCount > 1 ? 's' : ''}
              </Badge>
            )}
            <Button variant="destructive" size="sm" onClick={handleBulkDelete}>
              <Trash2 className="w-4 h-4 mr-1" /> Excluir selecionados
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleBulkAccountType}
              className="border-blue-300 text-blue-700 hover:bg-blue-50"
            >
              <ArrowLeftRight className="w-4 h-4 mr-1" /> Alterar Tipo de Conta
            </Button>
          </div>
        </div>
        <div className="flex gap-2 items-center">
          <ExportDropdown
            onExportCsv={handleExportCsv}
            onExportPrint={handleExportPrint}
            disabled={filtered.length === 0}
          />
          <Button
            variant="outline"
            size="sm"
            className="h-9 text-xs"
            onClick={() => setCsvOpen(true)}
          >
            <Upload className="w-4 h-4 mr-1" /> Importar CSV
          </Button>
          <Button
            size="sm"
            className="h-9 text-xs bg-teal-600 hover:bg-teal-700 text-white"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="w-4 h-4 mr-1" /> Nova
          </Button>
        </div>
      </div>

      <StickyTableContainer className="bg-white rounded-xl shadow-sm border border-slate-200">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead className="w-12">
                <Checkbox
                  checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleSelectAll}
                  aria-label="Selecionar todas"
                />
              </TableHead>
              <TableHead>Data</TableHead>
              <TableHead>Descrição</TableHead>
              <TableHead>Conta</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead className="text-center">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((t) => {
              const isSelected = selectedIds.has(t.id)
              return (
                <TableRow
                  key={t.id}
                  className={cn(
                    'hover:bg-slate-50/50 transition-colors',
                    isSelected && 'bg-teal-50 hover:bg-teal-50',
                  )}
                >
                  <TableCell>
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => toggleSelect(t.id)}
                      aria-label={`Selecionar ${t.description}`}
                    />
                  </TableCell>
                  <TableCell className="text-slate-500">{formatBRDate(t.date)}</TableCell>
                  <TableCell className="font-medium text-slate-800">
                    {t.description && t.description.trim() ? t.description : 'Sem descrição'}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={t.account_type === 'pessoal' ? 'text-purple-700' : 'text-blue-700'}
                    >
                      {t.account_type === 'pessoal' ? 'Pessoal' : 'PJ'}
                    </Badge>
                  </TableCell>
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
              )
            })}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-slate-400 py-8">
                  Nenhuma movimentação encontrada.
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
        defaultCategoryGroup="banking"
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
      <TransactionDeleteDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        transaction={null}
        transactions={selectedTransactions}
        onDeleted={handleBulkDeleted}
      />
      <CsvImportDialog
        open={csvOpen}
        onOpenChange={setCsvOpen}
        userId={userId}
        onImported={onReload}
      />
      <BulkAccountTypeDialog
        open={bulkAccountTypeOpen}
        onOpenChange={setBulkAccountTypeOpen}
        selectedIds={Array.from(selectedIds)}
        onUpdated={handleBulkAccountTypeUpdated}
      />
    </div>
  )
}
