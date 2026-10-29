import { useEffect, useState } from 'react'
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
import { api } from '@/services/api'
import { toast } from 'sonner'
import pb from '@/lib/pocketbase/client'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { AlertTriangle, Loader2, Trash2 } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: any | null
  onDeleted: () => void
  checkSafety?: boolean
}

export function UserDeleteDialog({
  open,
  onOpenChange,
  user,
  onDeleted,
  checkSafety = false,
}: Props) {
  const [checking, setChecking] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [reasons, setReasons] = useState<string[]>([])

  useEffect(() => {
    if (!open || !user || !checkSafety) {
      setReasons([])
      return
    }
    setChecking(true)
    setReasons([])
    const run = async () => {
      const r: string[] = []
      try {
        if (user.contract_status === 'ativo') r.push('Cliente possui contrato ativo')
        const appts = await pb
          .collection('appointments')
          .getList(1, 1, { filter: `client_id = "${user.id}"` })
        if (appts.totalItems > 0) r.push(`${appts.totalItems} agendamento(s)`)
        const docs = await pb
          .collection('documents')
          .getList(1, 1, { filter: `client_id = "${user.id}"` })
        if (docs.totalItems > 0) r.push(`${docs.totalItems} documento(s)`)
        const tasks = await pb
          .collection('tasks')
          .getList(1, 1, { filter: `assignee_id = "${user.id}"` })
        if (tasks.totalItems > 0) r.push(`${tasks.totalItems} tarefa(s)`)
        const txs = await pb
          .collection('transactions')
          .getList(1, 1, { filter: `created_by = "${user.id}"` })
        if (txs.totalItems > 0) r.push(`${txs.totalItems} transação(ões)`)
      } catch {
        /* ignore check errors */
      }
      setReasons(r)
      setChecking(false)
    }
    run()
  }, [open, user, checkSafety])

  const { canDelete } = useAuth()

  const handleDelete = async () => {
    if (!user) return
    if (!canDelete) {
      toast.error('Apenas o Proprietário tem permissão para excluir usuários/clientes.')
      return
    }
    setDeleting(true)
    try {
      await api.deleteUser(user.id)
      toast.success('Registro excluído com sucesso')
      onOpenChange(false)
      onDeleted()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  const isSafe = reasons.length === 0
  const blocked = checkSafety && !checking && !isSafe

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            {blocked ? (
              <AlertTriangle className="w-5 h-5 text-amber-500" />
            ) : (
              <Trash2 className="w-5 h-5 text-red-500" />
            )}
            Excluir Registro
          </AlertDialogTitle>
          <AlertDialogDescription>
            {checking
              ? 'Verificando vínculos...'
              : blocked
                ? `Não é possível excluir ${user?.name || 'este registro'} — vínculos ativos: ${reasons.join(', ')}.`
                : `Tem certeza de que deseja excluir ${user?.name || 'este registro'}? Esta ação não pode ser desfeita.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
          {!blocked && (
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting || checking}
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
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
