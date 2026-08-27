import { useState } from 'react'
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
import { createTaskColumn, TaskColumn } from '@/services/task-columns'
import { toast } from 'sonner'

interface ColumnDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentColumnsCount: number
  onSaved: (column: TaskColumn) => void
}

const COLOR_OPTIONS = [
  { id: 'slate', name: 'Cinza (Padrão)', bgClass: 'bg-slate-100', borderClass: 'border-slate-300' },
  { id: 'blue', name: 'Azul', bgClass: 'bg-blue-50', borderClass: 'border-blue-300' },
  { id: 'emerald', name: 'Verde', bgClass: 'bg-emerald-50', borderClass: 'border-emerald-300' },
  { id: 'amber', name: 'Amarelo', bgClass: 'bg-amber-50', borderClass: 'border-amber-300' },
  { id: 'purple', name: 'Roxo', bgClass: 'bg-purple-50', borderClass: 'border-purple-300' },
  { id: 'rose', name: 'Rosa', bgClass: 'bg-rose-50', borderClass: 'border-rose-300' },
  { id: 'cyan', name: 'Ciano', bgClass: 'bg-cyan-50', borderClass: 'border-cyan-300' },
]

export function ColumnDialog({
  open,
  onOpenChange,
  currentColumnsCount,
  onSaved,
}: ColumnDialogProps) {
  const [title, setTitle] = useState('')
  const [color, setColor] = useState('slate')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast.error('Informe o nome da nova coluna/quadro')
      return
    }

    try {
      setLoading(true)
      const created = await createTaskColumn({
        title: title.trim(),
        color,
        order: currentColumnsCount,
      })
      toast.success(`Quadro "${created.title}" criado com sucesso!`)
      setTitle('')
      setColor('slate')
      onOpenChange(false)
      onSaved(created)
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao criar quadro')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Novo Quadro / Coluna Kanban</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div>
            <Label htmlFor="col-title">Nome do Quadro *</Label>
            <Input
              id="col-title"
              placeholder="Ex: Em Revisão, Aguardando Documento, etc."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div>
            <Label className="mb-2 block">Tema de Cor</Label>
            <div className="grid grid-cols-2 gap-2">
              {COLOR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setColor(opt.id)}
                  className={`flex items-center gap-2 p-2 rounded-lg border text-xs font-medium text-left transition-all ${
                    color === opt.id
                      ? 'border-blue-600 ring-2 ring-blue-500/20 shadow-sm bg-white'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full ${opt.bgClass} border ${opt.borderClass}`}
                  />
                  <span className="truncate">{opt.name}</span>
                </button>
              ))}
            </div>
          </div>

          <DialogFooter className="pt-2">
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
              {loading ? 'Criando...' : 'Adicionar Quadro'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
