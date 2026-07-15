import pb from '@/lib/pocketbase/client'

export interface ProductivityRow {
  userId: string
  name: string
  tasksCompleted: number
  appointmentsCreated: number
  documentsCount: number
  total: number
}

export async function getProductivityRanking(): Promise<ProductivityRow[]> {
  const [tasks, appointments, documents, users] = await Promise.all([
    pb.collection('tasks').getFullList({ expand: 'assignee_id' }),
    pb.collection('appointments').getFullList({ expand: 'created_by' }),
    pb.collection('documents').getFullList({ expand: 'client_id' }),
    pb.collection('users').getFullList(),
  ])

  const employeeUsers = users.filter((u: any) => u.role === 'admin' || u.role === 'employee')

  const ranking: ProductivityRow[] = employeeUsers.map((u: any) => ({
    userId: u.id,
    name: u.name || u.email,
    tasksCompleted: 0,
    appointmentsCreated: 0,
    documentsCount: 0,
    total: 0,
  }))

  const userMap = new Map(ranking.map((r) => [r.userId, r]))

  tasks.forEach((t: any) => {
    if (t.status === 'concluido' && t.assignee_id) {
      const row = userMap.get(t.assignee_id)
      if (row) {
        row.tasksCompleted += 1
        row.total += 1
      }
    }
  })

  appointments.forEach((a: any) => {
    if (a.created_by) {
      const row = userMap.get(a.created_by)
      if (row) {
        row.appointmentsCreated += 1
        row.total += 1
      }
    }
  })

  documents.forEach((d: any) => {
    if (d.client_id) {
      const row = userMap.get(d.client_id)
      if (row && (row.tasksCompleted > 0 || row.appointmentsCreated > 0)) {
        row.documentsCount += 1
        row.total += 1
      }
    }
  })

  const totalDocs = documents.length
  if (totalDocs > 0) {
    ranking.forEach((r) => {
      if (r.total > 0) {
        r.documentsCount += 0
      }
    })
  }

  return ranking.sort((a, b) => b.total - a.total)
}

export async function getFinancialChart() {
  const transactions = await pb.collection('transactions').getFullList({ sort: 'date' })
  const byMonth: Record<string, { month: string; entradas: number; saidas: number }> = {}

  transactions.forEach((t: any) => {
    const d = new Date(t.date)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    if (!byMonth[key]) {
      byMonth[key] = {
        month: d.toLocaleDateString('pt-BR', { month: 'short' }),
        entradas: 0,
        saidas: 0,
      }
    }
    if (t.type === 'entrada') byMonth[key].entradas += t.amount
    else byMonth[key].saidas += t.amount
  })

  return Object.values(byMonth).slice(-6)
}

export async function getOperationalChart() {
  const [tasks, appointments] = await Promise.all([
    pb.collection('tasks').getFullList(),
    pb.collection('appointments').getFullList(),
  ])

  const byMonth: Record<string, { month: string; tasks: number; appointments: number }> = {}

  tasks.forEach((t: any) => {
    const d = new Date(t.created)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    if (!byMonth[key]) {
      byMonth[key] = {
        month: d.toLocaleDateString('pt-BR', { month: 'short' }),
        tasks: 0,
        appointments: 0,
      }
    }
    byMonth[key].tasks += 1
  })

  appointments.forEach((a: any) => {
    const d = new Date(a.start_date)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    if (!byMonth[key]) {
      byMonth[key] = {
        month: d.toLocaleDateString('pt-BR', { month: 'short' }),
        tasks: 0,
        appointments: 0,
      }
    }
    byMonth[key].appointments += 1
  })

  return Object.values(byMonth).slice(-6)
}
