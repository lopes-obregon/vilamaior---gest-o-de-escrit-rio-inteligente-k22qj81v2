import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Task, createTask, updateTask, deleteTask } from '@/services/tasks'
import { TaskColumn } from '@/services/task-columns'
import { api } from '@/services/api'
import { toast } from 'sonner'
import { Trash2, DollarSign, Calendar, User, Building2 } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'

interface TaskDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  task: Task | null
  columns: TaskColumn[]
  initialColumnId?: string
  onSaved: () => void
}

export function TaskDialog({
  open,
  onOpenChange,
  task,
  columns,
  initialColumnId,
  onSaved,
}: TaskDialogProps) {
  const isEdit = !!task
  const { isOperacional, canDelete } = useAuth()
  const [users, setUsers] = useState<any[]>([])
  const [clients, setClients] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  const [form, setForm] = useState({
    title: '',
    description: '',
    assignee_id: '',
    client_id: '',
    column_id: '',
    due_date: '',
    recurrence: 'nenhuma' as 'nenhuma' | 'diaria' | 'semanal' | 'mensal',
    task_type: 'geral',
    tags: '',
  })

  useEffect(() => {
    if (open) {
      api.getUsers().then((res) => {
        setUsers(res.filter((u: any) => u.role === 'admin' || u.role === 'employee'))
        setClients(res.filter((u: any) => u.role === 'client'))
      })
    }
  }, [open])

  useEffect(() => {
    if (task) {
      setForm({
        title: task.title || '',
        description: task.description || '',
        assignee_id: task.assignee_id || '',
        client_id: task.client_id || '',
        column_id: task.column_id || initialColumnId || columns[0]?.id || '',
        due_date: task.due_date ? String(task.due_date).slice(0, 10) : '',
        recurrence: task.recurrence || 'nenhuma',
        task_type:
          task.task_type ||
          (task.title?.toLowerCase().includes('faturamento') ? 'faturamento' : 'geral'),
        tags: task.tags || '',
      })
    } else {
      setForm({
        title: '',
        description: '',
        assignee_id: '',
        client_id: '',
        column_id: initialColumnId || columns[0]?.id || '',
        due_date: '',
        recurrence: 'nenhuma',
        task_type: 'geral',
        tags: '',
      })
    }
  }, [task, open, initialColumnId, columns])

  const handleClientChange = (clientId: string) => {
    const selected = clients.find((c) => c.id === clientId)
    setForm((prev) => {
      let newTitle = prev.title
      let newType = prev.task_type
      if (prev.task_type === 'faturamento' && selected) {
        newTitle = `Faturamento — ${selected.name}`
      }
      return {
        ...prev,
        client_id: clientId,
        title: newTitle,
        task_type: newType,
      }
    })
  }

  const handleTypeChange = (type: string) => {
    setForm((prev) => {
      let newTitle = prev.title
      if (type === 'faturamento' && prev.client_id) {
        const client = clients.find((c) => c.id === prev.client_id)
        if (client) newTitle = `Faturamento — ${client.name}`
      }
      return {
        ...prev,
        task_type: type,
        title: newTitle,
      }
    })
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) {
      toast.error('Informe o título da tarefa')
      return
    }

    if (isOperacional) {
      const targetCol = columns.find((c) => c.id === form.column_id)
      if (targetCol?.slug === 'concluido' || targetCol?.title?.toLowerCase().includes('conclu')) {
        toast.error(
          'Ô Vila Operacional só pode criar rascunhos e não pode definir status como Concluído/Entregue.',
        )
        return
      }
    }

    try {
      setLoading(true)

      // Find status slug from column_id
      const targetCol = columns.find((c) => c.id === form.column_id)
      const mappedStatus =
        targetCol?.slug === 'em_progresso'
          ? 'em_progresso'
          : targetCol?.slug === 'concluido'
            ? 'concluido'
            : 'pendente'

      const payload: Partial<Task> = {
        title: form.title.trim(),
        description: form.description.trim(),
        assignee_id: form.assignee_id || '',
        client_id: form.client_id || '',
        column_id: form.column_id || '',
        status: mappedStatus,
        due_date: form.due_date ? `${form.due_date} 00:00:00.000Z` : '',
        recurrence: form.recurrence,
        task_type: form.task_type || 'geral',
        tags: form.tags.trim(),
      }

      if (isEdit && task) {
        await updateTask(task.id, payload)
        toast.success('Tarefa atualizada com sucesso')
      } else {
        await createTask(payload)
        toast.success('Tarefa criada com sucesso')
      }

      onOpenChange(false)
      onSaved()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar tarefa')
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async () => {
    if (!task) return
    if (!canDelete) {
      toast.error('Apenas o Proprietário tem permissão para excluir registros.')
      return
    }

    try {
      setDeleting(true)
      await deleteTask(task.id)
      toast.success('Tarefa excluída com sucesso')
      setConfirmDeleteOpen(false)
      onOpenChange(false)
      onSaved()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao excluir tarefa')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>{isEdit ? 'Editar Tarefa' : 'Nova Tarefa'}</span>
            {form.task_type === 'faturamento' && (
              <span className="text-xs bg-emerald-100 text-emerald-800 font-medium px-2 py-0.5 rounded-full flex items-center gap-1">
                <DollarSign className="w-3 h-3" /> Faturamento
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4 py-2">
          <div>
            <Label htmlFor="task-title">Título *</Label>
            <Input
              id="task-title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Ex: Faturamento mensal, Enviar guia DAS..."
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Tipo de Tarefa</Label>
              <Select value={form.task_type} onValueChange={handleTypeChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="geral">Geral</SelectItem>
                  <SelectItem value="faturamento">Faturamento (Gera Fatura)</SelectItem>
                  <SelectItem value="contabil">Contábil / Fiscal</SelectItem>
                  <SelectItem value="departamento_pessoal">Departamento Pessoal</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Coluna / Quadro</Label>
              <Select
                value={form.column_id}
                onValueChange={(val) => setForm({ ...form, column_id: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o quadro" />
                </SelectTrigger>
                <SelectContent>
                  {columns.map((col) => (
                    <SelectItem key={col.id} value={col.id}>
                      {col.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-slate-500" /> Cliente Vinculado
              </Label>
              <Select
                value={form.client_id || 'none'}
                onValueChange={(val) => handleClientChange(val === 'none' ? '' : val)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Nenhum (avulso)" />
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  <SelectItem value="none">Nenhum (avulso)</SelectItem>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {isOperacional
                        ? `Cliente #${c.id.slice(0, 8).toUpperCase()}`
                        : c.name || c.email}
                    </SelectItem>
                  ))}{' '}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-500" /> Responsável
              </Label>
              <Select
                value={form.assignee_id || 'none'}
                onValueChange={(val) =>
                  setForm({ ...form, assignee_id: val === 'none' ? '' : val })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Não atribuído" />
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  <SelectItem value="none">Não atribuído</SelectItem>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name || u.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-500" /> Vencimento
              </Label>
              <Input
                type="date"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
              />
            </div>

            <div>
              <Label>Recorrência</Label>
              <Select
                value={form.recurrence}
                onValueChange={(val: any) => setForm({ ...form, recurrence: val })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nenhuma">Nenhuma</SelectItem>
                  <SelectItem value="diaria">Diária</SelectItem>
                  <SelectItem value="semanal">Semanal</SelectItem>
                  <SelectItem value="mensal">Mensal</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="task-tags">Tags (Categorização & SLA)</Label>
            <Input
              id="task-tags"
              value={form.tags}
              onChange={(e) => setForm({ ...form, tags: e.target.value })}
              placeholder="Ex: #urgente, #contabil, #financeiro, #fiscal"
            />
            <div className="flex gap-1.5 flex-wrap mt-1.5">
              {['#urgente', '#contabil', '#financeiro', '#fiscal', '#atendimento'].map((tg) => (
                <button
                  key={tg}
                  type="button"
                  onClick={() => {
                    const current = form.tags ? form.tags.split(',').map((s) => s.trim()) : []
                    if (!current.includes(tg)) {
                      setForm({ ...form, tags: current.concat(tg).join(', ') })
                    }
                  }}
                  className="text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded border border-slate-200 transition-colors"
                >
                  +{tg}
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label htmlFor="task-desc">Descrição / Detalhes</Label>
            <Textarea
              id="task-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Instruções, anotações ou detalhes sobre a tarefa..."
            />
          </div>

          {form.task_type === 'faturamento' && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-blue-600" /> Automação de Faturamento
              </p>
              <p>
                Ao mover esta tarefa para a coluna <strong>Concluído</strong>, o sistema gerará
                automaticamente a fatura do cliente vinculado para o mês atual e registrará o
                pagamento na receita PJ!
              </p>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0 pt-4 border-t">
            {isEdit && canDelete && (
              <Button
                type="button"
                variant="destructive"
                onClick={() => setConfirmDeleteOpen(true)}
                disabled={deleting || loading}
                className="mr-auto"
              >
                <Trash2 className="w-4 h-4 mr-1.5" /> Excluir
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="bg-blue-900 hover:bg-blue-800 text-white"
            >
              {loading ? 'Salvando...' : isEdit ? 'Salvar Alterações' : 'Criar Tarefa'}
            </Button>
          </DialogFooter>
        </form>

        {/* Modal de confirmação de exclusão para o Proprietário */}
        <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-red-700 flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-red-600" /> Confirmar Exclusão (Proprietário)
              </DialogTitle>
            </DialogHeader>
            <p className="text-sm text-slate-600 py-2">
              Tem certeza que deseja excluir permanentemente a tarefa{' '}
              <strong>"{form.title}"</strong>? Esta ação é irreversível e ficará registrada na
              auditoria.
            </p>
            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                onClick={() => setConfirmDeleteOpen(false)}
                disabled={deleting}
              >
                Cancelar
              </Button>
              <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
                {deleting ? 'Excluindo...' : 'Confirmar e Excluir'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  )
}
