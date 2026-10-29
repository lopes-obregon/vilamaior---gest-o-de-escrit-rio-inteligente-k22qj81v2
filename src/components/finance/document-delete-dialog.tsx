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
import pb from '@/lib/pocketbase/client'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { Loader2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '@/hooks/use-auth'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  docId: string | null
  docName: string
  onDeleted: () => void
}

export function DocumentDeleteDialog({ open, onOpenChange, docId, docName, onDeleted }: Props) {
  const { canDelete } = useAuth()
  const [deleting, setDeleting] = useState(false)

  const handleDelete = async () => {
    if (!docId) return
    if (!canDelete) {
      toast.error('Apenas o Proprietário tem permissão para excluir documentos.')
      return
    }
    setDeleting(true)
    try {
      await pb.collection('documents').delete(docId)
      toast.success('Documento excluído com sucesso')
      onOpenChange(false)
      onDeleted()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-red-500" />
            Excluir Documento
          </AlertDialogTitle>
          <AlertDialogDescription>
            Tem certeza de que deseja excluir o arquivo{' '}
            <strong className="text-slate-700">{docName}</strong>? Esta ação não pode ser desfeita.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            disabled={deleting}
            className="bg-red-600 hover:bg-red-700 text-white"
          >
            {deleting ? (
              <>
                <Loader2 className="w-4 h-4 mr-1 animate-spin" /> Excluindo...
              </>
            ) : (
              'Excluir'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
