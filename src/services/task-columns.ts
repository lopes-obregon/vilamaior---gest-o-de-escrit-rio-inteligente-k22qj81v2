import pb from '@/lib/pocketbase/client'

export interface TaskColumn {
  id: string
  title: string
  slug: string
  order: number
  is_default?: boolean
  color?: string
  created?: string
  updated?: string
}

export async function getTaskColumns(): Promise<TaskColumn[]> {
  try {
    const list = await pb.collection('task_columns').getFullList<TaskColumn>({
      sort: 'order,created',
    })
    if (list.length > 0) return list
  } catch (err) {
    console.warn('Could not fetch task_columns:', err)
  }

  // Fallback defaults if empty or collection pending
  return [
    {
      id: 'pendente',
      title: 'A-fazer',
      slug: 'pendente',
      order: 0,
      is_default: true,
      color: 'slate',
    },
    {
      id: 'em_progresso',
      title: 'Em-andamento',
      slug: 'em_progresso',
      order: 1,
      is_default: true,
      color: 'blue',
    },
    {
      id: 'aguardando_cliente',
      title: 'Aguardando cliente',
      slug: 'aguardando_cliente',
      order: 2,
      is_default: true,
      color: 'amber',
    },
    {
      id: 'concluido',
      title: 'Concluída',
      slug: 'concluido',
      order: 3,
      is_default: true,
      color: 'emerald',
    },
  ]
}

export async function createTaskColumn(data: {
  title: string
  color?: string
  order?: number
}): Promise<TaskColumn> {
  const slug =
    data.title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || `col_${Date.now()}`

  return pb.collection('task_columns').create<TaskColumn>({
    title: data.title,
    slug: slug + '_' + Math.random().toString(36).substring(2, 6),
    order: data.order ?? 99,
    is_default: false,
    color: data.color || 'slate',
  })
}

export async function updateTaskColumn(id: string, data: Partial<TaskColumn>): Promise<TaskColumn> {
  return pb.collection('task_columns').update<TaskColumn>(id, data)
}

export async function deleteTaskColumn(id: string): Promise<boolean> {
  return pb.collection('task_columns').delete(id)
}

export async function reorderTaskColumns(
  columns: Array<{ id: string; order: number }>,
): Promise<void> {
  await Promise.all(
    columns.map((col) => pb.collection('task_columns').update(col.id, { order: col.order })),
  )
}
