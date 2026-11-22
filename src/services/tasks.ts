import pb from '@/lib/pocketbase/client'
import { getErrorMessage } from '@/lib/pocketbase/errors'

export interface Task {
  id: string
  title: string
  description?: string
  assignee_id?: string
  client_id?: string
  column_id?: string
  due_date?: string
  recurrence: 'nenhuma' | 'diaria' | 'semanal' | 'mensal'
  status: 'pendente' | 'em_progresso' | 'concluido' | string
  order?: number
  task_type?: string
  tags?: string
  created: string
  updated: string
  expand?: {
    assignee_id?: {
      id: string
      name: string
      email: string
      phone?: string
      avatar?: string
    }
    client_id?: {
      id: string
      name: string
      email: string
      phone?: string
      tax_id?: string
      contract_value?: number
    }
    column_id?: {
      id: string
      title: string
      slug: string
      color?: string
    }
  }
}

export async function getTasks(): Promise<Task[]> {
  return pb.collection('tasks').getFullList<Task>({
    sort: 'order,created',
    expand: 'assignee_id,client_id,column_id',
  })
}

export async function createTask(data: Partial<Task>): Promise<Task> {
  try {
    return await pb.collection('tasks').create<Task>(data)
  } catch (err) {
    // P10.2 (D27): mensagem real do servidor na tela
    throw new Error(getErrorMessage(err))
  }
}

export async function updateTask(id: string, data: Partial<Task>): Promise<Task> {
  return pb.collection('tasks').update<Task>(id, data)
}

export async function deleteTask(id: string): Promise<boolean> {
  return pb.collection('tasks').delete(id)
}

export interface CompleteBillingResult {
  success: boolean
  skipped?: boolean
  alreadyPaid?: boolean
  created?: boolean
  paid?: boolean
  invoiceNumber?: string
  clientName?: string
  amount?: number
  message: string
}

export async function triggerTaskBillingCompletion(taskId: string): Promise<CompleteBillingResult> {
  try {
    return await pb.send<CompleteBillingResult>(`/backend/v1/tasks/${taskId}/complete-billing`, {
      method: 'POST',
    })
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Erro ao comunicar com o servidor para faturamento.',
    }
  }
}
