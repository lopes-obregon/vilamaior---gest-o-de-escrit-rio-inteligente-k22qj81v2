import pb from '@/lib/pocketbase/client'
import { formatBRDate } from '@/lib/date-utils'

export type SearchEntityType =
  | 'clients'
  | 'contracts'
  | 'documents'
  | 'tasks'
  | 'transactions'
  | 'knowledge_base'

export interface SearchResultItem {
  id: string
  entityType: SearchEntityType
  title: string
  subtitle?: string
  badge?: string
  url: string
}

export interface GroupedSearchResults {
  clients: SearchResultItem[]
  contracts: SearchResultItem[]
  documents: SearchResultItem[]
  tasks: SearchResultItem[]
  transactions: SearchResultItem[]
  knowledge_base: SearchResultItem[]
}

function sanitizeFilterString(str: string): string {
  return str.replace(/['"\\]/g, '')
}

export async function searchGlobal(query: string): Promise<GroupedSearchResults> {
  const clean = sanitizeFilterString(query.trim())
  if (!clean || clean.length < 2) {
    return {
      clients: [],
      contracts: [],
      documents: [],
      tasks: [],
      transactions: [],
      knowledge_base: [],
    }
  }

  // PocketBase filter strings
  // clients (users with role = client or any role matching user data)
  const clientFilter = `name ~ "${clean}" || tax_id ~ "${clean}" || email ~ "${clean}" || phone ~ "${clean}" || description ~ "${clean}"`
  // contracts (title or clauses)
  const contractFilter = `title ~ "${clean}" || clauses ~ "${clean}"`
  // documents (name or type)
  const documentFilter = `name ~ "${clean}" || type ~ "${clean}"`
  // tasks (title or description or task_type)
  const taskFilter = `title ~ "${clean}" || description ~ "${clean}" || task_type ~ "${clean}"`
  // transactions (description or category)
  const transactionFilter = `description ~ "${clean}" || category ~ "${clean}"`
  // knowledge_base (title or content)
  const kbFilter = `title ~ "${clean}" || content ~ "${clean}"`

  const [clientsRes, contractsRes, documentsRes, tasksRes, transactionsRes, kbRes] =
    await Promise.allSettled([
      pb.collection('users').getList(1, 8, {
        filter: clientFilter,
        sort: '-created',
      }),
      pb.collection('contracts').getList(1, 8, {
        filter: contractFilter,
        expand: 'client_id',
        sort: '-created',
      }),
      pb.collection('documents').getList(1, 8, {
        filter: documentFilter,
        expand: 'client_id',
        sort: '-created',
      }),
      pb.collection('tasks').getList(1, 8, {
        filter: taskFilter,
        expand: 'client_id,assignee_id',
        sort: '-created',
      }),
      pb.collection('transactions').getList(1, 8, {
        filter: transactionFilter,
        sort: '-date',
      }),
      pb.collection('knowledge_base').getList(1, 8, {
        filter: kbFilter,
        sort: '-created',
      }),
    ])

  const results: GroupedSearchResults = {
    clients: [],
    contracts: [],
    documents: [],
    tasks: [],
    transactions: [],
    knowledge_base: [],
  }

  // 1. Clients
  if (clientsRes.status === 'fulfilled') {
    results.clients = clientsRes.value.items.map((u: any) => ({
      id: u.id,
      entityType: 'clients',
      title: u.name || u.email || 'Cliente sem nome',
      subtitle: [u.tax_id, u.phone, u.email].filter(Boolean).join(' • '),
      badge: u.classification || (u.role === 'client' ? 'Cliente' : u.role),
      url: '/usuarios',
    }))
  }

  // 2. Contracts
  if (contractsRes.status === 'fulfilled') {
    results.contracts = contractsRes.value.items.map((c: any) => {
      const clientName = c.expand?.client_id?.name
      return {
        id: c.id,
        entityType: 'contracts',
        title: c.title || 'Contrato de Prestação de Serviços',
        subtitle: clientName ? `Cliente: ${clientName}` : undefined,
        badge: c.status || 'rascunho',
        url: `/contratos/${c.id}`,
      }
    })
  }

  // 3. Documents
  if (documentsRes.status === 'fulfilled') {
    results.documents = documentsRes.value.items.map((d: any) => {
      const clientName = d.expand?.client_id?.name
      return {
        id: d.id,
        entityType: 'documents',
        title: d.name || 'Documento sem nome',
        subtitle: clientName ? `Cliente: ${clientName} • ${d.type || 'Geral'}` : d.type || 'Geral',
        badge: d.status || 'ativo',
        url: '/documentos',
      }
    })
  }

  // 4. Tasks
  if (tasksRes.status === 'fulfilled') {
    results.tasks = tasksRes.value.items.map((t: any) => {
      const assigneeName = t.expand?.assignee_id?.name
      const clientName = t.expand?.client_id?.name
      const subParts = []
      if (clientName) subParts.push(`Cliente: ${clientName}`)
      if (assigneeName) subParts.push(`Resp: ${assigneeName}`)
      return {
        id: t.id,
        entityType: 'tasks',
        title: t.title || 'Tarefa sem título',
        subtitle: subParts.join(' • ') || t.description?.slice(0, 50),
        badge: t.task_type || t.status || 'pendente',
        url: '/tarefas',
      }
    })
  }

  // 5. Transactions
  if (transactionsRes.status === 'fulfilled') {
    results.transactions = transactionsRes.value.items.map((t: any) => {
      const fmtVal = new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
      }).format(t.amount || 0)
      return {
        id: t.id,
        entityType: 'transactions',
        title: t.description || 'Movimentação',
        subtitle: `${t.category || 'Geral'} • ${t.date ? formatBRDate(t.date) : ''}`,
        badge: `${t.type === 'entrada' ? '+' : '-'} ${fmtVal}`,
        url: '/financeiro',
      }
    })
  }

  // 6. Knowledge Base
  if (kbRes.status === 'fulfilled') {
    results.knowledge_base = kbRes.value.items.map((k: any) => ({
      id: k.id,
      entityType: 'knowledge_base',
      title: k.title || 'Artigo de Conhecimento',
      subtitle: k.content ? k.content.slice(0, 80) + '...' : undefined,
      badge: 'Base de Conhecimento',
      url: '/conhecimento',
    }))
  }

  return results
}
