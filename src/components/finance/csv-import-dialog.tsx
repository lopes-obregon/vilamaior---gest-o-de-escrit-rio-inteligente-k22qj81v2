import { useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { upsertTransaction, getTransactions } from '@/services/transactions'
import {
  autoLiquidateMatchingExpenses,
  applySmartMappingToTransactions,
  previewLiquidationMatches,
} from '@/services/finance-mapping'
import {
  BulkLiquidationConfirmDialog,
  type BulkLiquidationMatchItem,
} from '@/components/finance/bulk-liquidation-confirm-dialog'
import { parseTransactionsCSV, type ParsedCSVResult } from '@/lib/csv-parser'
import { toast } from 'sonner'
import { Upload, FileSpreadsheet, CheckCircle2, XCircle, Building2 } from 'lucide-react'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  userId?: string
  onImported: () => void
}

export function CsvImportDialog({ open, onOpenChange, userId, onImported }: Props) {
  const [result, setResult] = useState<ParsedCSVResult | null>(null)
  const [importing, setImporting] = useState(false)
  const [accountType, setAccountType] = useState<'pessoal' | 'pj'>('pj')
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [pendingMatches, setPendingMatches] = useState<BulkLiquidationMatchItem[]>([])
  const [cachedTransactions, setCachedTransactions] = useState<any[]>([])
  const [liquidating, setLiquidating] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result || '')
      const parsed = parseTransactionsCSV(text)
      setResult(parsed)
      if (parsed.rows.length === 0) toast.error('CSV vazio ou inválido')
      else if (parsed.validCount === 0) toast.error('Nenhuma linha válida encontrada no CSV')
    }
    reader.readAsText(file)
  }

  const handleImport = async () => {
    if (!result) return
    const validRows = result.rows.filter((r) => r.valid)
    if (validRows.length === 0) {
      toast.error('Nenhuma linha válida para importar')
      return
    }
    setImporting(true)
    try {
      const results = await Promise.allSettled(
        validRows.map((row) =>
          upsertTransaction({
            description: row.data.description,
            amount: Number(row.data.amount),
            type: row.data.type as 'entrada' | 'saida',
            date: row.data.date,
            category: row.data.category,
            category_group: 'banking',
            account_type: accountType,
            created_by: userId || '',
          }),
        ),
      )
      const success = results.filter((r) => r.status === 'fulfilled').length
      const failed = results.filter((r) => r.status === 'rejected').length
      toast.success(`${success} transações importadas${failed > 0 ? `, ${failed} falharam` : ''}`)

      // Conciliação pós-importação de extrato PJ: validação humana obrigatória com lista prévia
      if (success > 0 && accountType === 'pj') {
        try {
          const fresh = await getTransactions()
          const mapped = applySmartMappingToTransactions(fresh || [])
          const matches = previewLiquidationMatches(mapped)

          if (matches.length > 0) {
            const items: BulkLiquidationMatchItem[] = matches.map((m) => ({
              id: `${m.fixedExpense.id}_${m.bankingMovement.id}`,
              description: m.fixedExpense.description,
              amount: Math.abs(
                Number(m.fixedExpense.amount) || Number(m.bankingMovement.amount) || 0,
              ),
              date: m.suggestedPaidDate || m.bankingMovement.date,
              targetId: m.fixedExpense.id,
              targetDescription: m.fixedExpense.description,
              sourceId: m.bankingMovement.id,
              sourceDescription: m.bankingMovement.description,
              sourceDate: m.bankingMovement.date,
              matchType: m.matchedByFuzzy ? 'similaridade_ia' : 'regra_fixa',
            }))

            setPendingMatches(items)
            setCachedTransactions(mapped)
            setConfirmDialogOpen(true)
            // Mantém os dados da importação salvos e fecha o modal CSV apenas após a etapa de conciliação
            setImporting(false)
            setResult(null)
            if (inputRef.current) inputRef.current.value = ''
            onImported()
            return
          }
        } catch (err) {
          console.warn('Erro ao mapear despesas fixas pós-importação:', err)
        }
      }
    } catch {
      toast.error('Erro ao importar transações')
    }
    setImporting(false)
    setResult(null)
    if (inputRef.current) inputRef.current.value = ''
    onOpenChange(false)
    onImported()
  }

  const handleConfirmLiquidation = async () => {
    setLiquidating(true)
    try {
      const { liquidatedCount } = await autoLiquidateMatchingExpenses(cachedTransactions)
      if (liquidatedCount > 0) {
        toast.success(
          `Conciliação confirmada: ${liquidatedCount} despesa(s) fixa(s) liquidada(s) com sucesso!`,
        )
      }
    } catch (err) {
      console.warn('Erro ao liquidar despesas fixas pós-importação:', err)
      toast.error('Erro ao processar baixa em lote.')
    } finally {
      setLiquidating(false)
      setConfirmDialogOpen(false)
      setPendingMatches([])
      setCachedTransactions([])
      onOpenChange(false)
      onImported()
    }
  }

  const handleClose = (v: boolean) => {
    if (!v) {
      setResult(null)
      if (inputRef.current) inputRef.current.value = ''
    }
    onOpenChange(v)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Importar CSV — Movimentações Bancárias</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-xs text-slate-500 mb-1 block">Tipo de Conta</Label>
              <Select
                value={accountType}
                onValueChange={(v) => setAccountType(v as 'pessoal' | 'pj')}
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pessoal">Pessoal</SelectItem>
                  <SelectItem value="pj">PJ (Empresa)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div
              className="border-2 border-dashed border-slate-300 rounded-lg p-8 text-center cursor-pointer hover:border-teal-500 transition-colors"
              onClick={() => inputRef.current?.click()}
            >
              <FileSpreadsheet className="w-10 h-10 mx-auto text-slate-400 mb-2" />
              <p className="text-sm text-slate-600">Clique para selecionar um arquivo CSV</p>
              <p className="text-xs text-slate-400 mt-1">
                Colunas: data, valor, descrição/histórico, tipo, categoria
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Compatível com Banco do Brasil e extratos genéricos
              </p>
              <input
                ref={inputRef}
                type="file"
                accept=".csv"
                className="hidden"
                onChange={handleFile}
              />
            </div>
            {result && (
              <>
                <div className="flex gap-4 text-sm items-center">
                  <span className="flex items-center gap-1 text-slate-500">
                    <Building2 className="w-4 h-4" /> Formato:{' '}
                    {result.detectedFormat === 'banco_do_brasil'
                      ? 'Banco do Brasil'
                      : result.detectedFormat === 'generic_brazilian'
                        ? 'Extrato Brasileiro'
                        : result.detectedFormat === 'generic_en'
                          ? 'Padrão Internacional'
                          : 'Desconhecido'}
                  </span>
                  <span className="flex items-center gap-1 text-green-600">
                    <CheckCircle2 className="w-4 h-4" /> {result.validCount} válidas
                  </span>
                  {result.invalidCount > 0 && (
                    <span className="flex items-center gap-1 text-red-600">
                      <XCircle className="w-4 h-4" /> {result.invalidCount} inválidas
                    </span>
                  )}
                </div>
                <div className="border border-slate-200 rounded-lg overflow-hidden max-h-64 overflow-y-auto">
                  <Table>
                    <TableHeader className="bg-slate-50 sticky top-0">
                      <TableRow>
                        <TableHead className="w-8">#</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>Valor</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Data</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.rows.map((row) => (
                        <TableRow key={row.rowIndex}>
                          <TableCell className="text-slate-400">{row.rowIndex}</TableCell>
                          <TableCell>{row.data.description || '-'}</TableCell>
                          <TableCell>{row.data.amount || '-'}</TableCell>
                          <TableCell>{row.data.type || '-'}</TableCell>
                          <TableCell>{row.data.date || '-'}</TableCell>
                          <TableCell>
                            {row.valid ? (
                              <Badge className="bg-green-100 text-green-800">Válida</Badge>
                            ) : (
                              <Badge
                                className="bg-red-100 text-red-800"
                                title={row.errors.join(', ')}
                              >
                                {row.errors[0]}
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <Button
                  onClick={handleImport}
                  disabled={importing || result.validCount === 0}
                  className="w-full bg-teal-600 hover:bg-teal-700 text-white"
                >
                  <Upload className="w-4 h-4 mr-1" />
                  {importing ? 'Importando...' : `Importar ${result.validCount} transações`}
                </Button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal de confirmação humana com lista antes de liquidar/baixar em lote via CSV */}
      <BulkLiquidationConfirmDialog
        open={confirmDialogOpen}
        onOpenChange={(v) => {
          setConfirmDialogOpen(v)
          if (!v) {
            setPendingMatches([])
            setCachedTransactions([])
            onOpenChange(false)
          }
        }}
        title="Confirmar Liquidação das Despesas com o Extrato Importado"
        description="O extrato importado possui lançamentos que correspondem a despesas fixas pendentes no sistema. Revise a lista abaixo antes de autorizar a baixa em lote."
        actionOriginLabel="Importação de CSV"
        items={pendingMatches}
        confirming={liquidating}
        onConfirm={handleConfirmLiquidation}
      />
    </>
  )
}
