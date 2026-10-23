import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'

export const api = {
  getAppointments: () =>
    pb.collection('appointments').getFullList({ sort: 'start_date', expand: 'client_id' }),
  createAppointment: (data: any) => pb.collection('appointments').create(data),
  updateAppointment: (id: string, data: any) => pb.collection('appointments').update(id, data),
  deleteAppointment: (id: string) => pb.collection('appointments').delete(id),

  getDocuments: () =>
    pb.collection('documents').getFullList({ sort: '-created', expand: 'client_id' }),
  createDocument: (data: FormData) => {
    const userId = pb.authStore.record?.id
    if (userId) data.append('created_by', userId)
    return pb.collection('documents').create(data)
  },
  deleteDocument: (id: string) => pb.collection('documents').delete(id),

  getTasks: () =>
    pb
      .collection('tasks')
      .getFullList({ sort: 'order,created', expand: 'assignee_id,client_id,column_id' }),
  createTask: (data: any) => pb.collection('tasks').create(data),
  updateTask: (id: string, data: any) => pb.collection('tasks').update(id, data),
  deleteTask: (id: string) => pb.collection('tasks').delete(id),

  getKB: (options?: { category?: string; search?: string }) => {
    const filters: string[] = []
    if (options?.category && options.category !== 'todas') {
      filters.push(`category = "${options.category}"`)
    }
    if (options?.search) {
      filters.push(
        `(title ~ "${options.search}" || content ~ "${options.search}" || tags ~ "${options.search}")`,
      )
    }
    return pb.collection('knowledge_base').getFullList({
      sort: '-created',
      filter: filters.length > 0 ? filters.join(' && ') : undefined,
    })
  },
  createKB: (data: {
    title: string
    content: string
    category?: string
    tags?: string
    source_url?: string
    last_reviewed_at?: string
  }) => pb.collection('knowledge_base').create(data),
  updateKB: (
    id: string,
    data: {
      title?: string
      content?: string
      category?: string
      tags?: string
      source_url?: string
      last_reviewed_at?: string
    },
  ) => pb.collection('knowledge_base').update(id, data),
  deleteKB: (id: string) => pb.collection('knowledge_base').delete(id),

  // Fontes de Aprendizado (learning_sources)
  getLearningSources: () => pb.collection('learning_sources').getFullList({ sort: '-created' }),
  createLearningSource: (data: {
    title: string
    type: 'site' | 'curso' | 'plataforma'
    url: string
    description?: string
    access_key?: string
    is_active?: boolean
  }) => pb.collection('learning_sources').create(data),
  updateLearningSource: (
    id: string,
    data: {
      title?: string
      type?: 'site' | 'curso' | 'plataforma'
      url?: string
      description?: string
      access_key?: string
      is_active?: boolean
      last_sync?: string
      last_status?: string
    },
  ) => pb.collection('learning_sources').update(id, data),
  deleteLearningSource: (id: string) => pb.collection('learning_sources').delete(id),

  getUsers: () =>
    dedupeRequest('users:fullList', () =>
      withRetry(() => pb.collection('users').getFullList({ sort: 'name' })),
    ),
  createUser: (data: any) => pb.collection('users').create(data),
  updateUser: (id: string, data: any) => pb.collection('users').update(id, data),
  deleteUser: (id: string) => pb.collection('users').delete(id),

  getNotifications: (userId: string) =>
    pb
      .collection('notifications')
      .getFullList({ filter: `user_id = "${userId}"`, sort: '-created' }),
  markNotificationRead: (id: string) => pb.collection('notifications').update(id, { read: true }),

  getWhatsAppConfig: () => pb.collection('whatsapp_config').getFullList({ sort: '-created' }),
  createWhatsAppConfig: (data: any) => pb.collection('whatsapp_config').create(data),
  updateWhatsAppConfig: (id: string, data: any) =>
    pb.collection('whatsapp_config').update(id, data),

  getWhatsAppMessages: (clientId: string) =>
    pb
      .collection('whatsapp_messages')
      .getFullList({ filter: `client_id = "${clientId}"`, sort: '-created', expand: 'sender_id' }),

  getAllWhatsAppMessages: async (limit = 100) => {
    try {
      // 1. Tentativa com ordenação prioritária por message_time (fallback created) e expand completo
      return await pb.collection('whatsapp_messages').getList(1, limit, {
        sort: '-message_time,-created',
        expand: 'client_id,sender_id',
      })
    } catch (firstErr) {
      console.warn(
        '[getAllWhatsAppMessages] Falha com expand duplo, tentando apenas client_id:',
        firstErr,
      )
      try {
        // 2. Fallback: tentar apenas expand=client_id
        return await pb.collection('whatsapp_messages').getList(1, limit, {
          sort: '-message_time,-created',
          expand: 'client_id',
        })
      } catch (secondErr) {
        console.warn(
          '[getAllWhatsAppMessages] Falha com expand client_id, tentando ordenação simples por -created:',
          secondErr,
        )
        try {
          // 3. Fallback sem expand
          return await pb.collection('whatsapp_messages').getList(1, limit, {
            sort: '-created',
          })
        } catch (thirdErr) {
          console.error('[getAllWhatsAppMessages] Falha geral ao carregar mensagens:', thirdErr)
          return { items: [], page: 1, perPage: limit, totalItems: 0, totalPages: 0 }
        }
      }
    }
  },

  markWhatsAppMessageRead: (id: string) =>
    pb.collection('whatsapp_messages').update(id, { read: true, status: 'triada' }),

  markWhatsAppThreadRead: async (messageIds: string[]) => {
    if (!messageIds || !Array.isArray(messageIds) || messageIds.length === 0) return
    const validIds = Array.from(
      new Set(messageIds.filter((id) => typeof id === 'string' && id.trim().length > 0)),
    )
    if (validIds.length === 0) return

    // Tentativa 1: PocketBase Web API /api/batch (SDK pb.createBatch())
    // Agrupa até 50 atualizações por requisição transacional única
    const BATCH_SIZE = 50
    let usedBatchSuccess = true

    for (let i = 0; i < validIds.length; i += BATCH_SIZE) {
      const slice = validIds.slice(i, i + BATCH_SIZE)
      try {
        if (typeof (pb as any).createBatch === 'function') {
          const batch = (pb as any).createBatch()
          for (const id of slice) {
            batch.collection('whatsapp_messages').update(id, { read: true })
          }
          await batch.send({ requestKey: null })
          continue
        }
      } catch (batchErr) {
        // Se a API de lote falhar ou não estiver habilitada no servidor, faz fallback para chunks controlados
        usedBatchSuccess = false
        break
      }
      usedBatchSuccess = false
      break
    }

    if (usedBatchSuccess) return

    // Fallback: Atualização em chunks sequenciais pequenos (10 por vez)
    // com concorrência estrita e tolerância total a falha individual
    const CHUNK_SIZE = 10
    for (let i = 0; i < validIds.length; i += CHUNK_SIZE) {
      const chunk = validIds.slice(i, i + CHUNK_SIZE)
      const tasks = chunk.map(async (id) => {
        try {
          await pb.collection('whatsapp_messages').update(id, { read: true }, { requestKey: null })
        } catch {
          // Silencioso por design: não polui console nem quebra a experiência do usuário
        }
      })
      await Promise.allSettled(tasks)
      // Pequeno alívio de event loop entre chunks para não saturar rede/servidor com mensagens volumosas
      if (i + CHUNK_SIZE < validIds.length) {
        await new Promise((resolve) => setTimeout(resolve, 60))
      }
    }
  },

  sendWhatsAppMessage: (clientId: string, content: string) =>
    pb.send('/backend/v1/whatsapp/send', {
      method: 'POST',
      body: JSON.stringify({ client_id: clientId, content }),
      headers: { 'Content-Type': 'application/json' },
    }),

  sendWhatsAppDirect: (data: {
    phone?: string
    client_id?: string
    content?: string
    contact_name?: string
    media_type?: 'text' | 'document' | 'image' | 'video' | 'audio' | 'voice'
    media_base64?: string
    media_url?: string
    file_name?: string
    mimetype?: string
    media_size?: number
    priority?: 'baixa' | 'media' | 'alta'
    classification?: string
  }) =>
    pb.send('/backend/v1/whatsapp/send', {
      method: 'POST',
      body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json' },
    }),

  testWhatsAppConnection: (data: {
    provider: 'none' | 'meta_cloud' | 'gateway'
    phone_number_id?: string
    api_token?: string
    api_url?: string
    instance_name?: string
  }) =>
    pb.send('/backend/v1/whatsapp/test-connection', {
      method: 'POST',
      body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json' },
    }),

  syncWhatsAppHistory: (): Promise<{
    success: boolean
    synced_conversations: number
    imported_messages: number
    duplicates_skipped: number
    errors_count: number
    message: string
    error?: string
  }> =>
    pb.send('/backend/v1/whatsapp/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    }),

  pollWhatsAppEvolution: (): Promise<{
    success: boolean
    trigger?: string
    executed_at?: string
    synced_conversations: number
    imported_messages: number
    duplicates_skipped: number
    errors_count: number
    auto_replies_sent?: number
    message: string
    error?: string
  }> =>
    pb.send('/backend/v1/whatsapp/poll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    }),

  fetchWhatsAppMedia: (
    messageId: string,
  ): Promise<{
    success: boolean
    media_type?: string
    media_name?: string
    media_mimetype?: string
    media_size?: number
    media_data_uri?: string
    media_file?: string
    media_url?: string
    cached?: boolean
    expired?: boolean
    error?: string
    details?: string
  }> =>
    pb.send('/backend/v1/whatsapp/media-fetch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message_id: messageId }),
    }),

  triggerWhatsAppAiReply: (params: {
    phone?: string
    client_id?: string
    contact_id?: string
    message_id?: string
  }): Promise<{
    success: boolean
    message_id?: string
    phone?: string
    contact_name?: string
    reply_text?: string
    agent?: string
    status?: string
    message?: string
    error?: string
  }> =>
    pb.send('/backend/v1/whatsapp/ai-reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  gerarPautaReuniaoIA: (params: {
    client_id?: string
    phone?: string
    appointment_id?: string
    contact_name?: string
    custom_topic?: string
  }): Promise<{
    success: boolean
    client?: {
      id?: string
      name?: string
      tax_id?: string
      classification?: string
    }
    pauta: {
      titulo_sugerido: string
      objetivo_geral: string
      itens: Array<{
        numero: number
        topico: string
        descricao: string
        origem: string
        contexto_origem: string
      }>
      pontos_atencao_fiscal?: string
      texto_formatado: string
    }
    stats?: {
      whatsapp_messages_analyzed: number
      pending_invoices_count: number
      pending_tasks_count: number
    }
    appointment?: any
    error?: string
  }> =>
    pb.send('/backend/v1/agenda/gerar-pauta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),
}
