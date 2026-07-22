import { useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Loader2, AlertTriangle, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  resetAllFinancialData,
  deleteAllTransactions,
  deleteAllDocuments,
} from '@/services/data-reset'
import { getErrorMessage } from '@/lib/pocketbase/errors'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onReset: () => void
}

export function ResetDataDialog({ open, onOpenChange, onReset }: Props) {
  const [confirmText, setConfirmText] = useState('')
  const [resetTransactions, setResetTransactions] = useState(true)
  const [resetDocuments, setResetDocuments] = useState(true)
  const [loading, setLoading] = useState(false)

  const canSubmit =
    (resetTransactions || resetDocuments) && confirmText.trim().toUpperCase() === 'RESETAR'

  const handleReset = async () => {
    if (!canSubmit) return
    setLoading(true)
    try {
      let txCount = 0
      let docCount = 0

      if (resetTransactions && resetDocuments) {
        const result = await resetAllFinancialData()
        txCount = result.transactions
        docCount = result.documents
      } else if (resetTransactions) {
        const result = await deleteAllTransactions()
        txCount = result.deleted
      } else if (resetDocuments) {
        const result = await deleteAllDocuments()
        docCount = result.deleted
      }

      const parts: string[] = []
      if (txCount > 0) parts.push(`${txCount} transações`)
      if (docCount > 0) parts.push(`${docCount} documentos`)
      toast.success(
        parts.length > 0 ? `Excluídos: ${parts.join(', ')}` : 'Nenhum registro encontrado',
      )
      onOpenChange(false)
      onReset()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setLoading(false)
      setConfirmText('')
    }
  }

  const handleClose = (v: boolean) => {
    if (!v) {
      setConfirmText('')
      setResetTransactions(true)
      setResetDocuments(true)
    }
    onOpenChange(v)
  }

  return (
    <AlertDialog open={open} onOpenChange={handleClose}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-red-500" />
            Resetar Dados Financeiros
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              <p>
                Esta ação irá <strong className="text-red-600">excluir permanentemente</strong> os
                dados selecionados. Esta operação não pode ser desfeita.
              </p>
              <div className="space-y-2 pt-1">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="reset-tx"
                    checked={resetTransactions}
                    onCheckedChange={(v) => setResetTransactions(v === true)}
                  />
                  <Label htmlFor="reset-tx" className="text-sm cursor-pointer">
                    Excluir todas as transações
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="reset-docs"
                    checked={resetDocuments}
                    onCheckedChange={(v) => setResetDocuments(v === true)}
                  />
                  <Label htmlFor="reset-docs" className="text-sm cursor-pointer">
                    Excluir todos os documentos
                  </Label>
                </div>
              </div>
              <div className="pt-2">
                <Label className="text-sm text-slate-600">
                  Digite <strong className="text-slate-800">RESETAR</strong> para confirmar:
                </Label>
                <Input
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="RESETAR"
                  className="mt-1"
                  disabled={loading}
                />
              </div>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleReset}
            disabled={!canSubmit || loading}
            className="bg-red-600 hover:bg-red-700 text-white"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-1 animate-spin" /> Excluindo...
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4 mr-1" /> Resetar Dados
              </>
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
