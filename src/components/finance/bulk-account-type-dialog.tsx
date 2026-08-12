import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Building2, User, Loader2 } from 'lucide-react'
import { bulkUpdateAccountType } from '@/services/transactions'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedIds: string[]
  onUpdated: () => void
}

export function BulkAccountTypeDialog({ open, onOpenChange, selectedIds, onUpdated }: Props) {
  const [updating, setUpdating] = useState(false)
  const count = selectedIds.length

  const handleUpdate = async (accountType: 'pj' | 'pessoal') => {
    if (updating) return
    setUpdating(true)
    try {
      const result = await bulkUpdateAccountType(selectedIds, accountType)
      const label = accountType === 'pj' ? 'PJ (Empresa)' : 'Pessoal (PF)'
      if (result.errors && result.errors.length > 0) {
        toast.warning(
          `${result.updated} transações alteradas para ${label}. ${result.errors.length} com erro.`,
        )
      } else {
        toast.success(`${result.updated} transações alteradas para ${label}`)
      }
      onOpenChange(false)
      onUpdated()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setUpdating(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Alterar Tipo de Conta</DialogTitle>
          <DialogDescription>
            Deseja alterar o tipo de conta de {count}{' '}
            {count > 1 ? 'itens selecionados' : 'item selecionado'}? Escolha o destino:
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-3 py-4">
          <Button
            variant="outline"
            className="flex-1 flex flex-col items-center gap-2 h-auto py-6 border-blue-300 hover:bg-blue-50"
            onClick={() => handleUpdate('pj')}
            disabled={updating}
          >
            {updating ? (
              <Loader2 className="w-6 h-6 animate-spin text-blue-700" />
            ) : (
              <Building2 className="w-6 h-6 text-blue-700" />
            )}
            <span className="text-sm font-semibold text-blue-900">Mudar para PJ (Empresa)</span>
          </Button>
          <Button
            variant="outline"
            className="flex-1 flex flex-col items-center gap-2 h-auto py-6 border-purple-300 hover:bg-purple-50"
            onClick={() => handleUpdate('pessoal')}
            disabled={updating}
          >
            {updating ? (
              <Loader2 className="w-6 h-6 animate-spin text-purple-700" />
            ) : (
              <User className="w-6 h-6 text-purple-700" />
            )}
            <span className="text-sm font-semibold text-purple-900">Mudar para Pessoal (PF)</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
