import pb from '@/lib/pocketbase/client'

export interface AuditLog {
  id: string
  collection_name: string
  record_id: string
  action: 'create' | 'update' | 'delete' | 'system_alert' | 'view'
  actor_id?: string
  actor_name?: string
  origin?: 'web' | 'app' | 'ai_agent' | 'api' | 'webhook' | 'system'
  changes?: Record<string, any>
  details?: string
  created: string
  updated?: string
}

export interface GetAuditLogsOptions {
  page?: number
  perPage?: number
  collectionName?: string
  action?: string
  origin?: string
  actorId?: string
  search?: string
  startDate?: string
  endDate?: string
}

export const auditService = {
  async getAuditLogs(options: GetAuditLogsOptions = {}) {
    const {
      page = 1,
      perPage = 30,
      collectionName,
      action,
      origin,
      search,
      startDate,
      endDate,
    } = options

    const filters: string[] = []

    if (collectionName && collectionName !== 'all') {
      filters.push(`collection_name = "${collectionName}"`)
    }
    if (action && action !== 'all') {
      filters.push(`action = "${action}"`)
    }
    if (origin && origin !== 'all') {
      filters.push(`origin = "${origin}"`)
    }
    if (startDate) {
      filters.push(`created >= "${startDate} 00:00:00"`)
    }
    if (endDate) {
      filters.push(`created <= "${endDate} 23:59:59"`)
    }
    if (search && search.trim()) {
      const s = search.trim().replace(/"/g, '\\"')
      filters.push(`(details ~ "${s}" || actor_name ~ "${s}" || record_id ~ "${s}")`)
    }

    const filterExpr = filters.length > 0 ? filters.join(' && ') : ''

    const res = await pb.collection('audit_logs').getList<AuditLog>(page, perPage, {
      filter: filterExpr || undefined,
      sort: '-created',
      requestKey: null,
    })

    return res
  },

  async logCustomAudit(params: {
    collectionName: string
    recordId: string
    action: 'create' | 'update' | 'delete' | 'system_alert' | 'view'
    origin?: 'web' | 'app' | 'ai_agent' | 'api' | 'webhook' | 'system'
    changes?: Record<string, any>
    details: string
  }) {
    const user = pb.authStore.model
    // LGPD (item 10): a revelação de documento fiscal (action='view') PRECISA
    // gravar a trilha — engolir o erro deixaria o "Revelar" sem auditoria.
    // Propaga a falha para o chamador decidir (tax-id-mask bloqueia a revelação).
    return await pb.collection('audit_logs').create({
      collection_name: params.collectionName,
      record_id: params.recordId,
      action: params.action,
      actor_id: user?.id || 'system',
      actor_name: user?.email || user?.name || (user ? 'Usuário' : 'Sistema (rotina)'),
      origin: params.origin || (user ? 'web' : 'app'),
      changes: params.changes || {},
      details: params.details,
    })
  },
}
