import { useEffect, useState, useMemo, useCallback } from 'react'
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useRealtime } from '@/hooks/use-realtime'
import { useAuth } from '@/hooks/use-auth'
import { WhatsAppButton } from '@/components/whatsapp-button'
import {
  TaskColumn,
  getTaskColumns,
  deleteTaskColumn,
  updateTaskColumn,
  reorderTaskColumns,
} from '@/services/task-columns'
import { Task, getTasks, updateTask, triggerTaskBillingCompletion } from '@/services/tasks'
import { TaskDialog } from '@/components/task-dialog'
import { ColumnDialog } from '@/components/column-dialog'
import { toast } from 'sonner'
import { toISODate } from '@/lib/date-utils'
import {
  Plus,
  MoreVertical,
  Trash2,
  Edit2,
  DollarSign,
  Calendar,
  User,
  GripVertical,
  Search,
  Filter,
  CheckCircle2,
  Sparkles,
  Layers,
} from 'lucide-react'

const COLUMN_COLOR_MAP: Record<
  string,
  { bg: string; border: string; badge: string; header: string }
> = {
  slate: {
    bg: 'bg-slate-100/90',
    border: 'border-slate-200',
    badge: 'bg-slate-200 text-slate-700',
    header: 'text-slate-800',
  },
  blue: {
    bg: 'bg-blue-50/80',
    border: 'border-blue-200',
    badge: 'bg-blue-200 text-blue-800',
    header: 'text-blue-900',
  },
  emerald: {
    bg: 'bg-emerald-50/80',
    border: 'border-emerald-200',
    badge: 'bg-emerald-200 text-emerald-800',
    header: 'text-emerald-900',
  },
  amber: {
    bg: 'bg-amber-50/80',
    border: 'border-amber-200',
    badge: 'bg-amber-200 text-amber-800',
    header: 'text-amber-900',
  },
  purple: {
    bg: 'bg-purple-50/80',
    border: 'border-purple-200',
    badge: 'bg-purple-200 text-purple-800',
    header: 'text-purple-900',
  },
  rose: {
    bg: 'bg-rose-50/80',
    border: 'border-rose-200',
    badge: 'bg-rose-200 text-rose-800',
    header: 'text-rose-900',
  },
  cyan: {
    bg: 'bg-cyan-50/80',
    border: 'border-cyan-200',
    badge: 'bg-cyan-200 text-cyan-800',
    header: 'text-cyan-900',
  },
}

export default function Tarefas() {
  const { canWrite, isOperacional, canDelete } = useAuth()
  const [columns, setColumns] = useState<TaskColumn[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('')
  const [filterType, setFilterType] = useState<string>('all')
  const [selectedTag, setSelectedTag] = useState<string>('all')

  // Modals state
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [columnModalOpen, setColumnModalOpen] = useState(false)
  const [targetColumnId, setTargetColumnId] = useState<string>('')

  // Column edit title inline/dialog
  const [editingColumnId, setEditingColumnId] = useState<string | null>(null)
  const [editingColumnTitle, setEditingColumnTitle] = useState<string>('')

  // Load columns and tasks
  const loadData = useCallback(async () => {
    try {
      const [fetchedCols, fetchedTasks] = await Promise.all([getTaskColumns(), getTasks()])
      setColumns(fetchedCols)
      setTasks(fetchedTasks)
    } catch (err) {
      console.error('Erro ao carregar dados do Kanban:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  useRealtime('tasks', loadData)
  useRealtime('task_columns', loadData)

  // Group tasks by column
  const tasksByColumn = useMemo(() => {
    const map: Record<string, Task[]> = {}
    columns.forEach((c) => {
      map[c.id] = []
    })

    const filtered = tasks.filter((task) => {
      if (searchQuery) {
        const query = searchQuery.toLowerCase()
        const matchTitle = task.title?.toLowerCase().includes(query)
        const matchDesc = task.description?.toLowerCase().includes(query)
        const matchAssignee = task.expand?.assignee_id?.name?.toLowerCase().includes(query)
        const matchClient = task.expand?.client_id?.name?.toLowerCase().includes(query)
        const matchTags = task.tags?.toLowerCase().includes(query)
        if (!matchTitle && !matchDesc && !matchAssignee && !matchClient && !matchTags) return false
      }
      if (filterType !== 'all') {
        const isFat =
          task.task_type === 'faturamento' || task.title?.toLowerCase().includes('faturamento')
        if (filterType === 'faturamento' && !isFat) return false
        if (filterType === 'geral' && isFat) return false
      }
      if (selectedTag !== 'all') {
        const tLower = (task.tags || '').toLowerCase()
        const normTag = selectedTag.toLowerCase().replace('#', '')
        if (!tLower.includes(normTag)) return false
      }
      return true
    })

    filtered.forEach((task) => {
      let colId = task.column_id
      if (!colId || !map[colId]) {
        // Fallback by status or first column
        const matchedCol = columns.find((c) => c.slug === task.status)
        colId = matchedCol ? matchedCol.id : columns[0]?.id
      }
      if (colId && map[colId]) {
        map[colId].push(task)
      }
    })

    // Sort tasks in each column by order
    Object.keys(map).forEach((colId) => {
      map[colId].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    })

    return map
  }, [columns, tasks, searchQuery, filterType, selectedTag])

  // SLA Calculation Helper (48h for duvida/atendimento, 72h for analise/outros)
  const getTaskSLA = (task: Task) => {
    if (task.status === 'concluido') return null
    const createdTime = new Date(task.created).getTime()
    if (isNaN(createdTime)) return null
    const text = `${task.title} ${task.description || ''} ${task.tags || ''}`.toLowerCase()
    const isAtendimento =
      text.includes('duvida') ||
      text.includes('dúvida') ||
      text.includes('atendimento') ||
      text.includes('suporte') ||
      text.includes('whatsapp')
    const limitHours = isAtendimento ? 48 : 72
    const deadlineTime = createdTime + limitHours * 60 * 60 * 1000
    const now = Date.now()
    const isOverdue = now > deadlineTime
    const hoursLeft = Math.round((deadlineTime - now) / (1000 * 60 * 60))

    return {
      limitHours,
      isOverdue,
      hoursLeft,
      label: isAtendimento ? 'SLA 48h (Dúvida)' : 'SLA 72h (Análise)',
    }
  }

  // Drag and drop handler
  const onDragEnd = async (result: DropResult) => {
    const { destination, source, draggableId, type } = result

    if (!destination) return
    if (destination.droppableId === source.droppableId && destination.index === source.index) {
      return
    }

    // 1. Column reordering
    if (type === 'COLUMN') {
      const reorderedCols = Array.from(columns)
      const [movedCol] = reorderedCols.splice(source.index, 1)
      reorderedCols.splice(destination.index, 0, movedCol)

      const updatedCols = reorderedCols.map((c, idx) => ({
        ...c,
        order: idx,
      }))

      setColumns(updatedCols)

      try {
        await reorderTaskColumns(updatedCols.map((c) => ({ id: c.id, order: c.order })))
      } catch (err: any) {
        toast.error('Erro ao salvar nova ordem das colunas')
        loadData()
      }
      return
    }

    // 2. Task reordering between or within columns
    const sourceColId = source.droppableId
    const destColId = destination.droppableId

    const targetColumn = columns.find((c) => c.id === destColId)
    const task = tasks.find((t) => t.id === draggableId)

    if (!targetColumn || !task) return

    // Se perfil for Ô Vila Operacional: não pode mover para "concluido" nem status "entregue"
    if (
      isOperacional &&
      (targetColumn.slug === 'concluido' || targetColumn.title.toLowerCase().includes('conclu'))
    ) {
      toast.error(
        'Ô Vila Operacional não tem permissão para alterar status para "Entregue" ou "Concluído". Apenas rascunhos.',
      )
      return
    }

    // Calculate updated status for compatibility
    let newStatus = task.status
    if (targetColumn.slug === 'em_progresso') newStatus = 'em_progresso'
    else if (targetColumn.slug === 'concluido') newStatus = 'concluido'
    else if (targetColumn.slug === 'pendente') newStatus = 'pendente'

    // Optimistic UI update
    const updatedTasks = tasks.map((t) => {
      if (t.id === draggableId) {
        return {
          ...t,
          column_id: destColId,
          status: newStatus,
          order: destination.index,
        }
      }
      return t
    })
    setTasks(updatedTasks)

    try {
      await updateTask(draggableId, {
        column_id: destColId,
        status: newStatus,
        order: destination.index,
      })

      // If moved to completed and task is "faturamento", trigger backend billing workflow
      const isCompleted =
        targetColumn.slug === 'concluido' || targetColumn.title.toLowerCase().includes('conclu')
      const isBillingTask =
        task.task_type === 'faturamento' || task.title?.toLowerCase().includes('faturamento')

      if (isCompleted && isBillingTask) {
        const billingResult = await triggerTaskBillingCompletion(task.id)
        if (billingResult.success) {
          toast.success(billingResult.message, {
            duration: 6000,
            icon: <Sparkles className="w-5 h-5 text-emerald-500" />,
          })
        } else if (!billingResult.skipped) {
          toast.info(billingResult.message || 'Tarefa concluída')
        }
      } else {
        toast.success(`Tarefa movida para "${targetColumn.title}"`, {
          duration: 2000,
        })
      }
    } catch (err: any) {
      toast.error('Erro ao mover tarefa: ' + (err?.message || 'Tente novamente'))
      loadData()
    }
  }

  // Quick Column Delete
  const handleDeleteColumn = async (column: TaskColumn) => {
    if (!canDelete) {
      toast.error('Apenas o Proprietário tem permissão para excluir quadros.')
      return
    }
    if (column.is_default) {
      toast.error('Colunas padrão do sistema não podem ser excluídas.')
      return
    }
    const colTasks = tasksByColumn[column.id] || []
    if (colTasks.length > 0) {
      if (
        !confirm(
          `Esta coluna possui ${colTasks.length} tarefa(s). Ao excluí-la, as tarefas serão movidas para o primeiro quadro disponível. Deseja continuar?`,
        )
      ) {
        return
      }
      // Reassign tasks to default column
      const fallbackCol = columns.find((c) => c.id !== column.id)
      if (fallbackCol) {
        await Promise.all(
          colTasks.map((t) =>
            updateTask(t.id, {
              column_id: fallbackCol.id,
              status: fallbackCol.slug,
            }),
          ),
        )
      }
    } else {
      if (!confirm(`Deseja excluir a coluna "${column.title}"?`)) return
    }

    try {
      await deleteTaskColumn(column.id)
      toast.success('Coluna excluída')
      setColumns(columns.filter((c) => c.id !== column.id))
      loadData()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao excluir coluna')
    }
  }

  // Rename column
  const handleSaveColumnRename = async (colId: string) => {
    if (!editingColumnTitle.trim()) return
    try {
      await updateTaskColumn(colId, { title: editingColumnTitle.trim() })
      toast.success('Coluna renomeada')
      setColumns((prev) =>
        prev.map((c) => (c.id === colId ? { ...c, title: editingColumnTitle.trim() } : c)),
      )
      setEditingColumnId(null)
    } catch (err: any) {
      toast.error('Erro ao renomear coluna')
    }
  }

  const openNewTaskInColumn = (columnId: string) => {
    setSelectedTask(null)
    setTargetColumnId(columnId)
    setTaskModalOpen(true)
  }

  const openEditTask = (task: Task) => {
    setSelectedTask(task)
    setTargetColumnId(task.column_id || '')
    setTaskModalOpen(true)
  }

  const formatRecurrence = (rec: string) => {
    switch (rec) {
      case 'diaria':
        return 'Diária'
      case 'semanal':
        return 'Semanal'
      case 'mensal':
        return 'Mensal'
      default:
        return 'Única'
    }
  }

  const formatDueDate = (dateStr?: string) => {
    if (!dateStr) return null
    try {
      // Extrair data pura YYYY-MM-DD sem conversão UTC para evitar perda de 1 dia em fusos negativos
      const iso = toISODate(dateStr)
      if (!iso) return null
      const parts = iso.split('-')
      if (parts.length >= 3) {
        return `${parts[2]}/${parts[1]}`
      }
      return null
    } catch {
      return null
    }
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
            <Layers className="w-8 h-8 text-blue-900" />
            Quadro Kanban de Tarefas
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Arraste tarefas e colunas, gerencie fluxos de trabalho e automatize faturamentos com
            facilidade.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            onClick={() => setColumnModalOpen(true)}
            variant="outline"
            className="border-slate-300 hover:bg-slate-50 text-slate-700 shadow-sm"
          >
            <Plus className="w-4 h-4 mr-1.5 text-slate-600" />
            Novo Quadro
          </Button>

          {canWrite && (
            <Button
              onClick={() => openNewTaskInColumn(columns[0]?.id || '')}
              className="bg-blue-900 hover:bg-blue-800 text-white shadow-sm"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Nova Tarefa
            </Button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Buscar por tarefa, cliente, responsável..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-sm bg-slate-50 border-slate-200 focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <div className="flex gap-1.5 overflow-x-auto">
            <button
              onClick={() => {
                setFilterType('all')
                setSelectedTag('all')
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                filterType === 'all' && selectedTag === 'all'
                  ? 'bg-blue-900 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Todas ({tasks.length})
            </button>
            <button
              onClick={() => setFilterType('faturamento')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 transition-all ${
                filterType === 'faturamento'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              <DollarSign className="w-3 h-3" /> Faturamento
            </button>
          </div>

          {/* Quick Tag Filters */}
          <div className="flex items-center gap-1 flex-wrap pl-2 border-l border-slate-200">
            {['#urgente', '#contábil', '#financeiro', '#fiscal'].map((tag) => (
              <button
                key={tag}
                onClick={() => setSelectedTag((prev) => (prev === tag ? 'all' : tag))}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
                  selectedTag === tag
                    ? 'bg-slate-800 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Kanban Board with Drag & Drop */}
      <DragDropContext onDragEnd={onDragEnd}>
        <Droppable droppableId="board" direction="horizontal" type="COLUMN">
          {(provided) => (
            <div
              {...provided.droppableProps}
              ref={provided.innerRef}
              className="flex items-start gap-5 overflow-x-auto pb-6 pt-1 min-h-[calc(100vh-280px)] scrollbar-thin scrollbar-thumb-slate-300"
            >
              {columns.map((column, columnIndex) => {
                const colTasks = tasksByColumn[column.id] || []
                const colorConfig =
                  COLUMN_COLOR_MAP[column.color || 'slate'] || COLUMN_COLOR_MAP.slate

                return (
                  <Draggable key={column.id} draggableId={column.id} index={columnIndex}>
                    {(providedColumn, snapshotColumn) => (
                      <div
                        ref={providedColumn.innerRef}
                        {...providedColumn.draggableProps}
                        style={providedColumn.draggableProps.style as React.CSSProperties}
                        className={`w-80 shrink-0 flex flex-col rounded-xl border transition-all duration-200 ${
                          colorConfig.bg
                        } ${colorConfig.border} ${
                          snapshotColumn.isDragging
                            ? 'shadow-2xl ring-2 ring-blue-500/50 rotate-1 scale-[1.02] z-50'
                            : 'shadow-sm hover:shadow'
                        }`}
                      >
                        {/* Column Header */}
                        <div
                          {...providedColumn.dragHandleProps}
                          className="p-3.5 pb-2.5 flex items-center justify-between cursor-grab active:cursor-grabbing border-b border-slate-200/60"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />
                            {editingColumnId === column.id ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault()
                                  handleSaveColumnRename(column.id)
                                }}
                                className="flex items-center gap-1"
                              >
                                <Input
                                  value={editingColumnTitle}
                                  onChange={(e) => setEditingColumnTitle(e.target.value)}
                                  onBlur={() => handleSaveColumnRename(column.id)}
                                  autoFocus
                                  className="h-7 text-xs px-1.5 py-0.5 bg-white"
                                />
                              </form>
                            ) : (
                              <h2
                                className={`font-semibold text-sm truncate ${colorConfig.header}`}
                                title={column.title}
                              >
                                {column.title}
                              </h2>
                            )}
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${colorConfig.badge}`}
                            >
                              {colTasks.length}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openNewTaskInColumn(column.id)}
                              className="h-7 w-7 text-slate-500 hover:text-slate-900 hover:bg-white/60"
                              title="Adicionar tarefa neste quadro"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </Button>

                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-slate-500 hover:text-slate-900 hover:bg-white/60"
                                >
                                  <MoreVertical className="w-3.5 h-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={() => {
                                    setEditingColumnId(column.id)
                                    setEditingColumnTitle(column.title)
                                  }}
                                >
                                  <Edit2 className="w-3.5 h-3.5 mr-2" />
                                  Renomear
                                </DropdownMenuItem>
                                {!column.is_default && canDelete && (
                                  <DropdownMenuItem
                                    onClick={() => handleDeleteColumn(column)}
                                    className="text-red-600 focus:text-red-700"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 mr-2" />
                                    Excluir Coluna
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>

                        {/* Droppable Task Cards Container */}
                        <Droppable droppableId={column.id} type="TASK">
                          {(providedTaskDrop, snapshotTaskDrop) => (
                            <div
                              ref={providedTaskDrop.innerRef}
                              {...providedTaskDrop.droppableProps}
                              className={`p-3 space-y-3 min-h-[160px] flex-1 transition-colors rounded-b-xl ${
                                snapshotTaskDrop.isDraggingOver ? 'bg-blue-100/40' : ''
                              }`}
                            >
                              {colTasks.map((task, taskIndex) => {
                                const isBilling =
                                  task.task_type === 'faturamento' ||
                                  task.title?.toLowerCase().includes('faturamento')

                                return (
                                  <Draggable key={task.id} draggableId={task.id} index={taskIndex}>
                                    {(providedTask, snapshotTask) => (
                                      <Card
                                        ref={providedTask.innerRef}
                                        {...providedTask.draggableProps}
                                        {...providedTask.dragHandleProps}
                                        style={
                                          providedTask.draggableProps.style as React.CSSProperties
                                        }
                                        onClick={() => openEditTask(task)}
                                        className={`cursor-pointer group select-none border bg-white transition-all duration-150 relative ${
                                          isBilling
                                            ? 'border-l-4 border-l-emerald-500 border-slate-200'
                                            : 'border-slate-200'
                                        } ${
                                          snapshotTask.isDragging
                                            ? 'shadow-xl ring-2 ring-blue-600 rotate-2 scale-[1.03] z-50 opacity-95'
                                            : 'shadow-xs hover:shadow-md hover:border-slate-300'
                                        }`}
                                      >
                                        <CardHeader className="p-3.5 pb-1.5 space-y-1">
                                          <div className="flex items-start justify-between gap-2">
                                            <CardTitle className="text-sm font-semibold text-slate-800 leading-snug group-hover:text-blue-900 transition-colors">
                                              {task.title}
                                            </CardTitle>
                                          </div>

                                          {isBilling && (
                                            <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 w-fit px-2 py-0.5 rounded border border-emerald-100">
                                              <DollarSign className="w-3 h-3 text-emerald-600" />
                                              Faturamento Automático
                                            </div>
                                          )}

                                          {/* Task Tags Badges */}
                                          {task.tags && (
                                            <div className="flex flex-wrap gap-1 pt-1">
                                              {task.tags
                                                .split(',')
                                                .map((t) => t.trim())
                                                .filter(Boolean)
                                                .map((tag, tIdx) => {
                                                  const isUrgent = tag
                                                    .toLowerCase()
                                                    .includes('urgente')
                                                  return (
                                                    <Badge
                                                      key={tIdx}
                                                      variant="outline"
                                                      className={`text-[10px] px-1.5 py-0 font-medium ${
                                                        isUrgent
                                                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                                                          : 'bg-blue-50 text-blue-700 border-blue-200'
                                                      }`}
                                                    >
                                                      {tag.startsWith('#') ? tag : `#${tag}`}
                                                    </Badge>
                                                  )
                                                })}
                                            </div>
                                          )}
                                        </CardHeader>

                                        <CardContent className="p-3.5 pt-1.5 space-y-3">
                                          {task.description && (
                                            <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                                              {task.description}
                                            </p>
                                          )}

                                          {/* SLA indicator */}
                                          {(() => {
                                            const sla = getTaskSLA(task)
                                            if (!sla) return null
                                            return (
                                              <div
                                                className={`text-[10px] font-semibold px-2 py-1 rounded flex items-center justify-between ${
                                                  sla.isOverdue
                                                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                                    : 'bg-slate-100 text-slate-600'
                                                }`}
                                              >
                                                <span>{sla.label}</span>
                                                <span>
                                                  {sla.isOverdue
                                                    ? '🚨 Fora do SLA'
                                                    : `${sla.hoursLeft}h restantes`}
                                                </span>
                                              </div>
                                            )
                                          })()}

                                          {/* Client & Assignee Info */}
                                          <div className="space-y-1.5 pt-1 border-t border-slate-100">
                                            {task.expand?.assignee_id && (
                                              <div className="flex items-center justify-between text-xs text-slate-600">
                                                <span className="flex items-center gap-1.5 truncate">
                                                  <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                  <span className="truncate">
                                                    {task.expand.assignee_id.name ||
                                                      task.expand.assignee_id.email}
                                                  </span>
                                                </span>
                                                {!isOperacional && (
                                                  <div
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="shrink-0"
                                                  >
                                                    <WhatsAppButton
                                                      client={task.expand.assignee_id}
                                                      variant="icon"
                                                    />
                                                  </div>
                                                )}
                                              </div>
                                            )}

                                            {task.expand?.client_id &&
                                              (!task.expand.assignee_id ||
                                                task.expand.client_id.id !==
                                                  task.expand.assignee_id.id) && (
                                                <div className="flex items-center justify-between text-xs text-slate-600">
                                                  <span className="flex items-center gap-1.5 truncate text-[11px] text-slate-500">
                                                    <span className="font-medium text-slate-700">
                                                      Cliente:
                                                    </span>
                                                    <span className="truncate font-mono">
                                                      {isOperacional
                                                        ? `COD-${task.expand.client_id.id.slice(0, 8).toUpperCase()}`
                                                        : task.expand.client_id.name}
                                                    </span>
                                                  </span>
                                                  {!isOperacional && (
                                                    <div
                                                      onClick={(e) => e.stopPropagation()}
                                                      className="shrink-0"
                                                    >
                                                      <WhatsAppButton
                                                        client={task.expand.client_id}
                                                        variant="icon"
                                                      />
                                                    </div>
                                                  )}
                                                </div>
                                              )}
                                          </div>

                                          {/* Footer Badges */}
                                          <div className="flex items-center justify-between gap-2 pt-0.5">
                                            <div className="flex items-center gap-1.5">
                                              <Badge
                                                variant="secondary"
                                                className="text-[10px] font-normal px-2 py-0.5 bg-slate-100 text-slate-600"
                                              >
                                                {formatRecurrence(task.recurrence)}
                                              </Badge>

                                              {task.due_date && (
                                                <span className="text-[11px] text-slate-500 flex items-center gap-1">
                                                  <Calendar className="w-3 h-3 text-slate-400" />
                                                  {formatDueDate(task.due_date)}
                                                </span>
                                              )}
                                            </div>

                                            {column.slug === 'concluido' && (
                                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                            )}
                                          </div>
                                        </CardContent>
                                      </Card>
                                    )}
                                  </Draggable>
                                )
                              })}
                              {providedTaskDrop.placeholder}

                              {colTasks.length === 0 && (
                                <div className="h-28 flex flex-col items-center justify-center text-xs text-slate-400 border-2 border-dashed border-slate-200/80 rounded-xl p-4 text-center">
                                  <span>Nenhuma tarefa aqui</span>
                                  <Button
                                    variant="link"
                                    size="sm"
                                    onClick={() => openNewTaskInColumn(column.id)}
                                    className="text-xs text-blue-700 h-auto p-0 mt-1"
                                  >
                                    + Adicionar
                                  </Button>
                                </div>
                              )}
                            </div>
                          )}
                        </Droppable>
                      </div>
                    )}
                  </Draggable>
                )
              })}
              {provided.placeholder}

              {/* Add New Column Tile */}
              <div className="w-80 shrink-0">
                <button
                  onClick={() => setColumnModalOpen(true)}
                  className="w-full h-36 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/50 flex flex-col items-center justify-center gap-2 text-slate-500 hover:text-blue-900 transition-all group"
                >
                  <div className="w-10 h-10 rounded-full bg-slate-100 group-hover:bg-blue-100 flex items-center justify-center transition-colors">
                    <Plus className="w-5 h-5 text-slate-600 group-hover:text-blue-700" />
                  </div>
                  <span className="text-sm font-semibold">Novo Quadro</span>
                  <span className="text-xs text-slate-400">Personalize seu fluxo</span>
                </button>
              </div>
            </div>
          )}
        </Droppable>
      </DragDropContext>

      {/* Task Creation & Edit Modal */}
      <TaskDialog
        open={taskModalOpen}
        onOpenChange={setTaskModalOpen}
        task={selectedTask}
        columns={columns}
        initialColumnId={targetColumnId}
        onSaved={loadData}
      />

      {/* Column Creation Modal */}
      <ColumnDialog
        open={columnModalOpen}
        onOpenChange={setColumnModalOpen}
        currentColumnsCount={columns.length}
        onSaved={loadData}
      />
    </div>
  )
}
