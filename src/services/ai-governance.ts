import pb from '@/lib/pocketbase/client'

export type AIActionType =
  | 'lancamento_contabil'
  | 'envio_obrigacao_fiscal'
  | 'orientacao_tributaria'
  | 'cobranca_financeira'
  | 'emissao_guia'
  | 'alteracao_contrato'
  | 'outro_ato_critico'

export type AIActionStatus = 'pending_review' | 'approved' | 'rejected' | 'executed_manual'

export interface AIActionQueueItem {
  id: string
  action_type: AIActionType
  title: string
  client_id?: string
  whatsapp_message_id?: string
  context_summary?: string
  proposed_payload?: Record<string, any>
  status: AIActionStatus
  reviewed_by?: string
  reviewed_at?: string
  review_notes?: string
  created: string
  updated?: string
  expand?: {
    client_id?: { id: string; name: string; phone?: string; email?: string }
    whatsapp_message_id?: { id: string; content: string; phone: string; contact_name: string }
    reviewed_by?: { id: string; name: string; email: string }
  }
}

export type AIUsageActionType =
  | 'whatsapp_auto_reply'
  | 'chat_direct'
  | 'conversation_summary'
  | 'pending_checklist'
  | 'response_draft'
  | 'critical_action_proposed'
  | 'document_analysis'

export interface AIUsageLog {
  id: string
  agent_slug: string
  user_id?: string
  client_id?: string
  action_type: AIUsageActionType
  accessed_data?: Record<string, any>
  input_summary?: string
  output_summary?: string
  status?: 'success' | 'error' | 'refused_lgpd'
  created: string
  expand?: {
    user_id?: { id: string; name: string }
    client_id?: { id: string; name: string }
  }
}

export const aiGovernanceService = {
  /**
   * Grava registro transparente de uso da IA (princípios: todo uso é registrado, quais dados foram acessados)
   */
  async logAIUsage(params: {
    agentSlug?: string
    clientId?: string
    actionType: AIUsageActionType
    accessedData?: Record<string, any>
    inputSummary: string
    outputSummary: string
    status?: 'success' | 'error' | 'refused_lgpd'
  }): Promise<AIUsageLog | null> {
    try {
      const user = pb.authStore.model
      const record = await pb.collection('ai_usage_logs').create<AIUsageLog>({
        agent_slug: params.agentSlug || 'o-vila',
        user_id: user?.id || null,
        client_id: params.clientId || null,
        action_type: params.actionType,
        accessed_data: params.accessedData || {},
        input_summary: params.inputSummary?.slice(0, 1000) || '',
        output_summary: params.outputSummary?.slice(0, 2000) || '',
        status: params.status || 'success',
      })
      return record
    } catch (err) {
      console.warn('[aiGovernanceService] Erro ao registrar ai_usage_log (best-effort):', err)
      return null
    }
  },

  /**
   * Lista logs de uso da IA
   */
  async getAIUsageLogs(
    options: { page?: number; perPage?: number; clientId?: string; actionType?: string } = {},
  ) {
    const { page = 1, perPage = 30, clientId, actionType } = options
    const filters: string[] = []
    if (clientId) filters.push(`client_id = "${clientId}"`)
    if (actionType && actionType !== 'all') filters.push(`action_type = "${actionType}"`)
    const filterExpr = filters.join(' && ')

    return await pb.collection('ai_usage_logs').getList<AIUsageLog>(page, perPage, {
      filter: filterExpr || undefined,
      sort: '-created',
      expand: 'user_id,client_id',
      requestKey: null,
    })
  },

  /**
   * Lista itens da Fila de Validação Humana (ai_action_queue)
   */
  async getActionQueue(options: { status?: string; page?: number; perPage?: number } = {}) {
    const { status, page = 1, perPage = 50 } = options
    const filters: string[] = []
    if (status && status !== 'all') {
      filters.push(`status = "${status}"`)
    }
    const filterExpr = filters.join(' && ')

    return await pb.collection('ai_action_queue').getList<AIActionQueueItem>(page, perPage, {
      filter: filterExpr || undefined,
      sort: '-created',
      expand: 'client_id,whatsapp_message_id,reviewed_by',
      requestKey: null,
    })
  },

  /**
   * Cria uma nova proposta na Fila de Revisão Humana
   */
  async proposeAction(params: {
    actionType: AIActionType
    title: string
    clientId?: string
    whatsappMessageId?: string
    contextSummary: string
    proposedPayload?: Record<string, any>
  }): Promise<AIActionQueueItem | null> {
    try {
      const record = await pb.collection('ai_action_queue').create<AIActionQueueItem>({
        action_type: params.actionType,
        title: params.title,
        client_id: params.clientId || null,
        whatsapp_message_id: params.whatsappMessageId || null,
        context_summary: params.contextSummary,
        proposed_payload: params.proposedPayload || {},
        status: 'pending_review',
      })

      // Notificar admins no sino sobre nova ação aguardando revisão
      try {
        const admins = await pb.collection('users').getList(1, 5, {
          filter: 'role = "admin" || role = "contador"',
          requestKey: null,
        })
        for (const admin of admins.items) {
          await pb.collection('notifications').create({
            user_id: admin.id,
            title: `[Ação IA para Revisão] ${params.title}`,
            body: `O agente Ô Vila! identificou demanda crítica: "${params.title}". Validação humana obrigatória necessária.`,
            message: `O agente Ô Vila! identificou demanda crítica: "${params.title}". Validação humana obrigatória necessária.`,
            type: 'ai_action_review',
            entity_id: record.id,
            read: false,
          })
        }
      } catch (notifErr) {
        console.warn('[aiGovernanceService] Erro ao enviar notificação de revisão:', notifErr)
      }

      return record
    } catch (err) {
      console.warn('[aiGovernanceService] Erro ao propor ação na fila:', err)
      return null
    }
  },

  /**
   * Avalia uma ação da fila (Aprovar ou Rejeitar com observações)
   * REGRA FUNDAMENTAL: A aprovação apenas registra a decisão do humano para execução manual controlada!
   */
  async reviewAction(
    id: string,
    decision: 'approved' | 'rejected',
    reviewNotes?: string,
  ): Promise<AIActionQueueItem> {
    const user = pb.authStore.model
    const updated = await pb.collection('ai_action_queue').update<AIActionQueueItem>(
      id,
      {
        status: decision,
        reviewed_by: user?.id || null,
        reviewed_at: new Date().toISOString(),
        review_notes:
          reviewNotes ||
          (decision === 'approved'
            ? 'Aprovado pelo gestor para execução manual.'
            : 'Rejeitado na revisão humana.'),
      },
      {
        expand: 'client_id,whatsapp_message_id,reviewed_by',
      },
    )

    return updated
  },

  /**
   * Marca como executada manualmente após a conclusão pelo usuário
   */
  async markAsExecutedManual(id: string, notes?: string): Promise<AIActionQueueItem> {
    return await pb.collection('ai_action_queue').update<AIActionQueueItem>(id, {
      status: 'executed_manual',
      review_notes: notes || 'Executado manualmente com sucesso pela equipe.',
    })
  },
}
