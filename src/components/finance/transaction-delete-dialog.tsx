import { useState } from 'react'
import { Button } from '@/components/ui/button'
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
import {
  deleteTransaction,
  bulkDeleteTransactions,
  type Transaction,
} from '@/services/transactions'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { useAuth } from '@/hooks/use-auth'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  transaction: Transaction | null
  transactions?: Transaction[]
  onDeleted: () => void
}

export function TransactionDeleteDialog({
  open,
  onOpenChange,
  transaction,
  transactions,
  onDeleted,
}: Props) {
  const { canDelete } = useAuth()
  const [deleting, setDeleting] = useState(false)
  const isBulk = !!transactions && transactions.length > 0
  const count = isBulk ? transactions!.length : 0

  const handleDelete = async () => {
    if (!canDelete) {
      toast.error('Exclusão restrita exclusivamente ao Proprietário do escritório.')
      return
    }
    if (deleting) return
    setDeleting(true)
    try {
      if (isBulk) {
        await bulkDeleteTransactions(transactions!.map((t) => t.id))
        toast.success(`${count} transações excluídas`)
      } else if (transaction) {
        await deleteTransaction(transaction.id)
        toast.success('Transação excluída')
      }
      onOpenChange(false)
      onDeleted()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  const title = isBulk ? 'Excluir Transações' : 'Excluir Transação'
  const description = isBulk
    ? `Deseja realmente excluir os ${count} itens selecionados? Esta ação não pode ser desfeita.`
    : 'Deseja realmente excluir esta transação? Esta ação não pode ser desfeita.'

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault()
              handleDelete()
            }}
            disabled={deleting}
            className="bg-red-600 hover:bg-red-700 text-white"
          >
            {deleting ? 'Excluindo...' : 'Excluir'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
