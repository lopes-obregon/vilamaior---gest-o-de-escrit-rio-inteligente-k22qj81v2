import pb from '@/lib/pocketbase/client'
import { exportToCsv } from '@/lib/export-utils'
import { toast } from 'sonner'

export const BACKUP_COLLECTIONS = [
  { name: 'users', label: 'Usuários e Clientes' },
  { name: 'contracts', label: 'Contratos' },
  { name: 'invoices', label: 'Faturas de Honorários' },
  { name: 'transactions', label: 'Transações Financeiras' },
  { name: 'tasks', label: 'Tarefas e Obrigações' },
  { name: 'appointments', label: 'Agenda e Compromissos' },
  { name: 'documents', label: 'Documentos e Arquivos' },
  { name: 'categories', label: 'Categorias de Despesa/Receita' },
  { name: 'client_groups', label: 'Grupos Econômicos' },
  { name: 'teams', label: 'Equipes Internas' },
  { name: 'audit_logs', label: 'Trilha de Auditoria do Sistema' },
  { name: 'ai_usage_logs', label: 'Trilha de IA Ô Vila' },
  { name: 'office_settings', label: 'Parâmetros do Escritório' },
]

/**
 * Busca todos os registros de uma coleção do PocketBase paginando de 500 em 500
 */
async function fetchFullCollection(collectionName: string): Promise<Record<string, any>[]> {
  const all: Record<string, any>[] = []
  let page = 1
  const perPage = 500

  while (true) {
    try {
      const res = await pb.collection(collectionName).getList(page, perPage, {
        sort: '-created',
        requestKey: null,
      })
      all.push(...res.items)
      if (page >= res.totalPages || res.items.length === 0) {
        break
      }
      page++
    } catch (err: any) {
      console.warn(`Aviso ao exportar coleção ${collectionName}:`, err?.message || err)
      break
    }
  }

  return all
}

/**
 * Converte array de objetos PocketBase para CSV limpo e aciona o download
 */
export async function exportTableToCsv(collectionName: string, label?: string): Promise<number> {
  const records = await fetchFullCollection(collectionName)
  if (records.length === 0) {
    toast.info(`Coleção ${label || collectionName} não possui registros para exportar.`)
    return 0
  }

  // Coleta todas as chaves presentes nos registros
  const keysSet = new Set<string>()
  records.forEach((r) => {
    Object.keys(r).forEach((k) => {
      if (k !== 'expand') keysSet.add(k)
    })
  })
  const keys = Array.from(keysSet)

  const columns = keys.map((key) => ({
    header: key,
    format: (item: any) => {
      const val = item[key]
      if (val === null || val === undefined) return ''
      if (typeof val === 'object') return JSON.stringify(val)
      return String(val)
    },
  }))

  const filename = `backup_${collectionName}_${new Date().toISOString().slice(0, 10)}`
  exportToCsv(filename, columns, records)
  return records.length
}

/**
 * Exporta todas as tabelas principais sequencialmente com pequeno intervalo
 */
export async function exportAllTablesToCsv(
  onProgress?: (current: number, total: number, name: string) => void,
): Promise<{ collection: string; count: number }[]> {
  const results: { collection: string; count: number }[] = []
  const total = BACKUP_COLLECTIONS.length

  for (let i = 0; i < total; i++) {
    const col = BACKUP_COLLECTIONS[i]
    if (onProgress) onProgress(i + 1, total, col.label)
    try {
      const count = await exportTableToCsv(col.name, col.label)
      results.push({ collection: col.name, count })
      // Pequeno respiro entre downloads para o browser não bloquear múltiplos arquivos
      await new Promise((r) => setTimeout(r, 600))
    } catch (err: any) {
      console.error(`Falha ao exportar ${col.name}:`, err)
      results.push({ collection: col.name, count: 0 })
    }
  }

  return results
}
