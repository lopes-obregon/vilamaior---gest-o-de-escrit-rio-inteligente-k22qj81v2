import pb from '@/lib/pocketbase/client'
import { OFFICE_TIMEZONE } from '@/lib/timezone'
import { toYearMonth } from '@/lib/date-utils'

export interface DateRange {
  start: string | null
  end: string | null
}

export interface ProductivityRow {
  userId: string
  name: string
  tasksCompleted: number
  appointmentsCompleted: number
  documentsCount: number
  total: number
  needsTraining: boolean
}

export interface CategoryRow {
  name: string
  tasks: number
  appointments: number
  documents: number
}

export interface ProductivityData {
  ranking: ProductivityRow[]
  teamAverage: number
  categoryBreakdown: CategoryRow[]
}

export interface TrendPoint {
  month: string
  score: number
}

function buildDateFilter(field: string, range: DateRange): string {
  let filter = ''
  if (range.start) filter += `${field} >= '${range.start}'`
  if (range.end) {
    const endDt = range.end + ' 23:59:59'
    filter += filter ? ` && ${field} <= '${endDt}'` : `${field} <= '${endDt}'`
  }
  return filter
}

export async function getProductivityData(range: DateRange): Promise<ProductivityData> {
  const taskDateFilter = buildDateFilter('created', range)
  const apptDateFilter = buildDateFilter('start_date', range)
  const docDateFilter = buildDateFilter('created', range)

  const taskFilter = `status = 'concluido'${taskDateFilter ? ' && ' + taskDateFilter : ''}`
  const apptFilter = `status = 'concluido'${apptDateFilter ? ' && ' + apptDateFilter : ''}`

  const [tasks, appointments, documents, users] = await Promise.all([
    pb.collection('tasks').getFullList({ filter: taskFilter }),
    pb.collection('appointments').getFullList({ filter: apptFilter }),
    pb.collection('documents').getFullList({ filter: docDateFilter || undefined }),
    pb.collection('users').getFullList(),
  ])

  const employees = users.filter((u: any) => u.role === 'admin' || u.role === 'employee')

  const ranking: ProductivityRow[] = employees.map((u: any) => ({
    userId: u.id,
    name: u.name || u.email,
    tasksCompleted: 0,
    appointmentsCompleted: 0,
    documentsCount: 0,
    total: 0,
    needsTraining: false,
  }))

  const userMap = new Map(ranking.map((r) => [r.userId, r]))

  tasks.forEach((t: any) => {
    const row = userMap.get(t.assignee_id)
    if (row) {
      row.tasksCompleted++
      row.total++
    }
  })

  appointments.forEach((a: any) => {
    const row = userMap.get(a.created_by)
    if (row) {
      row.appointmentsCompleted++
      row.total++
    }
  })

  documents.forEach((d: any) => {
    const row = userMap.get(d.created_by)
    if (row) {
      row.documentsCount++
      row.total++
    }
  })

  const totalScore = ranking.reduce((s, r) => s + r.total, 0)
  const teamAverage = employees.length > 0 ? totalScore / employees.length : 0

  ranking.forEach((r) => {
    r.needsTraining = teamAverage > 0 && r.total < teamAverage * 0.8
  })

  ranking.sort((a, b) => b.total - a.total)

  const categoryBreakdown: CategoryRow[] = ranking.map((r) => ({
    name: r.name,
    tasks: r.tasksCompleted,
    appointments: r.appointmentsCompleted,
    documents: r.documentsCount,
  }))

  return { ranking, teamAverage, categoryBreakdown }
}

export async function getTrendData(selectedUserId: string | 'team'): Promise<TrendPoint[]> {
  // Fuso do escritório (America/Campo_Grande) — nunca o fuso do dispositivo
  const nowParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: OFFICE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
  }).format(new Date())
  const [nowYear, nowMonth] = nowParts.split('-').map(Number)
  const months: Array<{ key: string; label: string }> = []
  for (let i = 5; i >= 0; i--) {
    const zeroBased = nowMonth - 1 - i
    const d = new Date(nowYear, zeroBased, 1)
    const year = d.getFullYear()
    const month = d.getMonth() + 1
    months.push({
      key: `${year}-${String(month).padStart(2, '0')}`,
      label: new Intl.DateTimeFormat('pt-BR', {
        month: 'short',
        timeZone: 'UTC',
      }).format(new Date(Date.UTC(year, month - 1, 15))),
    })
  }

  const startDate = months[0].key + '-01 00:00:00'
  const apptStartDate = months[0].key + '-01'

  const [tasks, appointments, documents] = await Promise.all([
    pb
      .collection('tasks')
      .getFullList({ filter: `status = 'concluido' && created >= '${startDate}'` }),
    pb
      .collection('appointments')
      .getFullList({ filter: `status = 'concluido' && start_date >= '${apptStartDate}'` }),
    pb.collection('documents').getFullList({ filter: `created >= '${startDate}'` }),
  ])

  const getMonthKey = (dateStr: string) => toYearMonth(dateStr)

  const scores = new Map(months.map((m) => [m.key, 0]))
  const isMatch = (record: any, field: string) =>
    selectedUserId === 'team' || record[field] === selectedUserId

  tasks.forEach((t: any) => {
    if (isMatch(t, 'assignee_id')) {
      const key = getMonthKey(t.created)
      if (scores.has(key)) scores.set(key, scores.get(key)! + 1)
    }
  })
  appointments.forEach((a: any) => {
    if (isMatch(a, 'created_by')) {
      const key = getMonthKey(a.start_date)
      if (scores.has(key)) scores.set(key, scores.get(key)! + 1)
    }
  })
  documents.forEach((d: any) => {
    if (isMatch(d, 'created_by')) {
      const key = getMonthKey(d.created)
      if (scores.has(key)) scores.set(key, scores.get(key)! + 1)
    }
  })

  return months.map((m) => ({ month: m.label, score: scores.get(m.key) || 0 }))
}
