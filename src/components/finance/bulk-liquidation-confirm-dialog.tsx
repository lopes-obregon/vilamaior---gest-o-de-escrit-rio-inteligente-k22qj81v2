import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { formatBRDate } from '@/lib/date-utils'
import { AlertTriangle, CheckCircle2, Loader2, ArrowRight } from 'lucide-react'

export interface BulkLiquidationMatchItem {
  id: string // ID único do par
  description: string // Descrição do lançamento / despesa a ser liquidada
  amount: number // Valor monetário
  date: string // Data prevista / data da baixa
  targetId: string // ID da despesa fixa que será baixada
  targetDescription: string // Descrição da despesa fixa
  sourceId?: string // ID da transação bancária / extrato de origem
  sourceDescription: string // Descrição do extrato bancário
  sourceDate?: string
  matchType?: 'regra_fixa' | 'similaridade_ia' | 'vinculo_manual'
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title?: string
  description?: string
  items: BulkLiquidationMatchItem[]
  onConfirm: () => Promise<void> | void
  confirming?: boolean
  actionOriginLabel?: string
}

export function BulkLiquidationConfirmDialog({
  open,
  onOpenChange,
  title = 'Confirmação Humana — Liquidação e Baixa em Lote',
  description = 'Revise cada item que será baixado/conciliado antes de confirmar a execução. Nenhuma alteração é gravada sem a sua confirmação explícita.',
  items,
  onConfirm,
  confirming = false,
  actionOriginLabel,
}: Props) {
  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  const totalAmount = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)

  return (
    <Dialog open={open} onOpenChange={(v) => !confirming && onOpenChange(v)}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col">
        <DialogHeader className="space-y-1.5 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2 text-teal-800">
            <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
            <DialogTitle className="text-base font-bold text-slate-900">{title}</DialogTitle>
          </div>
          <DialogDescription className="text-xs text-slate-500 leading-relaxed">
            {description}
          </DialogDescription>
        </DialogHeader>

        {/* Resumo superior com contagem e totalizador */}
        <div className="flex items-center justify-between flex-wrap gap-2 py-2 px-3 bg-amber-50/80 border border-amber-200 rounded-lg text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>{items.length}</strong>{' '}
              {items.length === 1 ? 'item identificado' : 'itens identificados'} para baixa.
            </span>
            {actionOriginLabel && (
              <Badge
                variant="outline"
                className="bg-white/80 text-amber-800 border-amber-300 text-[11px]"
              >
                {actionOriginLabel}
              </Badge>
            )}
          </div>
          <div>
            Total a liquidar:{' '}
            <strong className="text-emerald-700 text-sm font-bold">{fmt(totalAmount)}</strong>
          </div>
        </div>

        {/* Lista com cada item detalhado: Lançamento, Valor, Data e Vínculo */}
        <div className="flex-1 overflow-y-auto border border-slate-200 rounded-lg max-h-[360px] my-2">
          <Table>
            <TableHeader className="bg-slate-50 sticky top-0 z-10">
              <TableRow className="text-xs">
                <TableHead className="w-10">#</TableHead>
                <TableHead>Lançamento (Despesa)</TableHead>
                <TableHead>Vínculo (Extrato Bancário)</TableHead>
                <TableHead className="w-24">Data Baixa</TableHead>
                <TableHead className="text-right w-28">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-xs">
              {items.map((item, idx) => (
                <TableRow key={item.id || idx} className="hover:bg-slate-50/70">
                  <TableCell className="font-mono text-slate-400">{idx + 1}</TableCell>
                  <TableCell>
                    <div className="font-semibold text-slate-800">
                      {item.description || item.targetDescription || 'Despesa Fixa'}
                    </div>
                    {item.targetDescription && item.targetDescription !== item.description && (
                      <div className="text-[11px] text-slate-400">
                        Alvo: {item.targetDescription}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <ArrowRight className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span
                        className="font-mono text-[11px] truncate max-w-[260px]"
                        title={item.sourceDescription}
                      >
                        {item.sourceDescription || 'Extrato Bancário'}
                      </span>
                    </div>
                    {item.matchType && (
                      <Badge
                        variant="outline"
                        className="text-[10px] py-0 px-1.5 mt-0.5 text-slate-500 border-slate-200 font-normal"
                      >
                        {item.matchType === 'regra_fixa' ? 'Regra Direta' : 'Similaridade'}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-slate-600 font-medium">
                    {formatBRDate(item.date)}
                  </TableCell>
                  <TableCell className="text-right font-bold text-slate-800">
                    {fmt(item.amount)}
                  </TableCell>
                </TableRow>
              ))}
              {items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-slate-400 py-8">
                    Nenhum item pendente de conciliação foi encontrado.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <DialogFooter className="pt-2 border-t border-slate-100 flex items-center justify-between sm:justify-between w-full">
          <p className="text-[11px] text-slate-400 italic">
            Cancelamento não realiza nenhuma alteração.
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={confirming}
              className="text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onConfirm}
              disabled={confirming || items.length === 0}
              className="bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold gap-1.5"
            >
              {confirming ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Liquidando {items.length} itens...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Confirmar Baixa em Lote ({items.length})
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
