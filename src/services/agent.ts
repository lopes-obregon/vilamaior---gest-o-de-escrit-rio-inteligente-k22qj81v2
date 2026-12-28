import pb from '@/lib/pocketbase/client'
import {
  streamAgentChat,
  displayableMessages,
  type DisplayMessage,
  type AgentMessage,
} from '@/lib/skipAi'
import type { AgentActionProposal } from '@/lib/ovila-types'

export interface AgentConversation {
  id: string
  title?: string
  created?: string
  updated?: string
  [key: string]: any
}

export interface SendMessageOptions {
  message: string
  conversationId?: string | null
  imageBase64?: string
  imageMimeType?: string
  audioBase64?: string
  audioMimeType?: string
  signal?: AbortSignal
  onChunk?: (delta: string, full: string) => void
  onToolCallStart?: (toolCall: { id?: string; name: string }) => void
  onToolCallDone?: (toolCall: { id?: string; ok: boolean }) => void
  onCitations?: (citations: any[]) => void
  /** Proposta de ação de gravação emitida pelo gate do Ô Vila (aguardando confirmação humana). */
  onActionProposal?: (proposal: AgentActionProposal) => void
}

export interface SendMessageResult {
  conversationId: string
  messageId?: string
  content: string
}

export type AgentTarget = 'operacional' | 'atendimento'

/** Mensagem apresentável para falha de rede no chat do assistente (frontend_errors: "Failed to fetch"). */
export const FRIENDLY_NETWORK_ERROR = 'Falha de conexão — tente novamente'

/** true quando o erro é de rede (fetch rejeitado com TypeError), e não de aplicação. */
export function isNetworkError(err: unknown): boolean {
  if (!err) return false
  const msg = String((err as Error)?.message || err || '')
  return (
    err instanceof TypeError ||
    /failed to fetch|networkerror|network error|load failed|err_(internet|name|connection)/i.test(
      msg,
    )
  )
}

export const oVilaAgentService = {
  /**
   * Envia uma mensagem em streaming para o agente especificado (operacional = "Ô Vila!" ou atendimento = "Atendimento/Triagem")
   */
  async sendMessage(
    options: SendMessageOptions & { agentTarget?: AgentTarget },
  ): Promise<SendMessageResult> {
    const {
      message,
      conversationId,
      imageBase64,
      imageMimeType,
      audioBase64,
      audioMimeType,
      signal,
      onChunk,
      onToolCallStart,
      onToolCallDone,
      onCitations,
      agentTarget = 'operacional',
    } = options

    const endpointPath =
      agentTarget === 'atendimento' ? '/backend/v1/atendimento-stream' : '/backend/v1/o-vila-stream'
    const url = `${import.meta.env.VITE_POCKETBASE_URL}${endpointPath}`
    let res: Response
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: pb.authStore.token,
        },
        body: JSON.stringify({
          message,
          conversation_id: conversationId || null,
          image_base64: imageBase64 || undefined,
          image_mime_type: imageMimeType || undefined,
          audio_base64: audioBase64 || undefined,
          audio_mime_type: audioMimeType || undefined,
        }),
        signal,
      })
    } catch (fetchErr: any) {
      // Erro de rede (TypeError: Failed to fetch / timeout / DNS): o frontend
      // registra como unhandledrejection quando não é tratado aqui. Aborto do
      // usuário (troca de conversa/desmontagem) NÃO é erro de rede — repassa.
      if (signal?.aborted) throw fetchErr
      console.warn('[oVilaAgentService] Falha de rede no stream do agente:', fetchErr)
      throw new Error(FRIENDLY_NETWORK_ERROR)
    }

    // onActionProposal NÃO é handler de stream: o tipo StreamAgentChatHandlers
    // (skipAi.ts) não o declara porque parseAgentChatStream não emite evento
    // de proposta — a proposta do gate do Ô Vila chega ao CALLER pelo fence
    // ```o-vila-acao``` no conteúdo (hasOvilaActionBlock/proposeOvilaAction,
    // já tratado em AssistenteVila.tsx e rotina-guia.tsx). A opção continua
    // aceita em SendMessageOptions por compatibilidade com os callers.
    const streamResult = await streamAgentChat(res, {
      onChunk,
      onToolCallStart,
      onToolCallDone,
      onCitations,
      signal,
    })

    // CORREÇÃO conversation_id (evidência 20/11 16:29): o id DEFINITIVO é o
    // que o SERVIDOR usou ao gravar a mensagem do usuário (hook o-vila-stream,
    // seção 8.0). Chega por (1) header X-Conversation-Id e (2) evento done do
    // stream — ambos agora normalizados pelo hook para o mesmo conv.id.
    // Um id local (conversationId) é apenas SUGESTÃO inicial: nunca prevalece
    // sobre o id do servidor, senão a resposta é gravada em outra conversa e
    // a thread nunca se monta ("Conversas Anteriores" vazia).
    const headerConvId = res.headers.get('X-Conversation-Id') || ''
    const resolvedConvId = headerConvId || streamResult.conversation_id || conversationId || ''
    if (resolvedConvId && resolvedConvId !== (conversationId || '')) {
      console.log(
        '[oVilaAgentService] conversation_id do servidor prevalece: ' +
          resolvedConvId +
          (conversationId ? ' (sugestão local era ' + conversationId + ')' : ' (novo turno)'),
      )
    }

    // -------------------------------------------------------------
    // PERSISTÊNCIA DA RESPOSTA (definitiva): o texto completo só existe
    // aqui no frontend — o servidor não consegue drenar o iterador do
    // agente nativo (lazy stream, reply_len=0 provado em logs). Envia o
    // texto para a rota de persist, que grava em ai_chat_messages
    // (role='assistant', idempotente). Falha aqui NUNCA quebra o chat.
    // -------------------------------------------------------------
    // Rota de persist por alvo: Ô Vila usa /o-vila/assistant-message;
    // Atendimento usa a rota PRÓPRIA /atendimento/assistant-message (hook
    // atendimento_chats.js), que grava com agent_slug 'atendimento' — nunca
    // na trilha do Ô Vila.
    const persistPath =
      agentTarget === 'atendimento'
        ? '/backend/v1/atendimento/assistant-message'
        : '/backend/v1/o-vila/assistant-message'
    if (resolvedConvId && streamResult.content && streamResult.content.trim()) {
      try {
        const persistRes = await fetch(`${import.meta.env.VITE_POCKETBASE_URL}${persistPath}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: pb.authStore.token,
          },
          body: JSON.stringify({
            conversation_id: resolvedConvId,
            content: streamResult.content,
          }),
        })
        if (!persistRes.ok) {
          console.warn(
            '[oVilaAgentService] persist da resposta retornou status ' + persistRes.status,
          )
        }
      } catch (persistErr) {
        console.warn('[oVilaAgentService] persist da resposta falhou (chat segue OK):', persistErr)
      }
    }

    return {
      conversationId: resolvedConvId,
      messageId: streamResult.message_id,
      content: streamResult.content,
    }
  },

  /**
   * Invocação direta simplificada do agente com registro transparente de governança
   */
  async askAgentDirect(
    prompt: string,
    contextDescription?: string,
    agentTarget: AgentTarget = 'operacional',
  ): Promise<string> {
    try {
      const res = await this.sendMessage({
        message: prompt,
        agentTarget,
      })
      return res.content || ''
    } catch (err: any) {
      console.warn('[oVilaAgentService] Erro ao invocar assistente:', err)
      throw err
    }
  },

  /**
   * Lista as conversas do usuário autenticado para o agente selecionado.
   * Se a rota do backend vier vazia/indisponível, reconstrói a lista
   * diretamente do PocketBase agrupando ai_usage_logs (action_type='chat_direct')
   * por conversation_id — garante que conversas antigas apareçam na lista.
   */
  async listConversations(
    limit = 30,
    agentTarget: AgentTarget = 'operacional',
  ): Promise<AgentConversation[]> {
    const endpointPath =
      agentTarget === 'atendimento'
        ? `/backend/v1/atendimento-chats?limit=${limit}`
        : `/backend/v1/o-vila-chats?limit=${limit}`
    const url = `${import.meta.env.VITE_POCKETBASE_URL}${endpointPath}`
    let list: AgentConversation[] = []
    try {
      const res = await fetch(url, {
        headers: {
          Authorization: pb.authStore.token,
        },
      })
      if (res.ok) {
        const data = await res.json()
        list = Array.isArray(data) ? data : data.items || []
      }
    } catch (err) {
      console.warn('[oVilaAgentService] rota de listagem falhou, usando fallback:', err)
      list = []
    }
    if (list.length > 0) return list.slice(0, limit)
    try {
      return await this.listConversationsFromLogs(limit, agentTarget)
    } catch (err) {
      console.warn('[oVilaAgentService] fallback de conversas (logs) falhou:', err)
      return []
    }
  },

  /**
   * Fallback: agrupa ai_usage_logs por conversation_id (accessed_data)
   * para montar a lista de conversas quando a rota do hook não as retorna.
   */
  async listConversationsFromLogs(
    limit = 30,
    agentTarget: AgentTarget = 'operacional',
  ): Promise<AgentConversation[]> {
    const slug = agentTarget === 'atendimento' ? 'atendimento' : 'o-vila'
    const logs = await pb.collection('ai_usage_logs').getFullList({
      filter: `action_type = 'chat_direct' && agent_slug = '${slug}'`,
      sort: '-created',
    })
    const byConv = new Map<string, AgentConversation>()
    for (const log of logs) {
      const ad = (log as any)?.accessed_data
      const convId =
        typeof ad === 'string'
          ? (() => {
              try {
                return JSON.parse(ad)?.conversation_id || ''
              } catch {
                return ''
              }
            })()
          : (ad?.conversation_id ?? '')
      if (!convId) continue
      const summary = String((log as any)?.input_summary || '')
      const created = String((log as any)?.created || '')
      const existing = byConv.get(convId)
      if (existing) {
        if (created > (existing.updated || '')) existing.updated = created
        continue
      }
      byConv.set(convId, {
        id: convId,
        title: summary || 'Conversa sem título',
        created,
        updated: created,
        preview: summary,
        source: 'ai_usage_logs',
      })
    }
    return Array.from(byConv.values())
      .sort((a, b) => ((a.updated || '') > (b.updated || '') ? -1 : 1))
      .slice(0, limit)
  },

  /**
   * Carrega o histórico de mensagens de uma conversa para o agente selecionado
   */
  async listMessages(
    conversationId: string,
    agentTarget: AgentTarget = 'operacional',
  ): Promise<DisplayMessage[]> {
    const endpointPath =
      agentTarget === 'atendimento'
        ? `/backend/v1/atendimento-chats/${conversationId}/messages`
        : `/backend/v1/o-vila-chats/${conversationId}/messages`
    const url = `${import.meta.env.VITE_POCKETBASE_URL}${endpointPath}`
    const res = await fetch(url, {
      headers: {
        Authorization: pb.authStore.token,
      },
    })
    if (!res.ok) {
      // Fallback: reconstrói as mensagens direto do PocketBase (mensagens
      // persistidas em ai_chat_messages e, na falta delas, os logs de uso).
      const fallback = await this.listMessagesFromPocketBase(conversationId, agentTarget)
      if (fallback.length > 0) return fallback
      const err = await res.json().catch(() => ({}))
      throw new Error(err.error || err.message || 'Falha ao carregar histórico')
    }
    const data = (await res.json()) as { messages?: AgentMessage[] } | AgentMessage[]
    const rawList: AgentMessage[] = Array.isArray(data) ? data : (data as any)?.messages || []
    // Filtro defensivo: mensagens com content vazio/só whitespace (turno
    // interrompido) nunca voltam para o chat nem para a lista.
    const displayable = displayableMessages(rawList).filter(
      (m) => String(m?.content || '').trim().length > 0,
    )
    if (displayable.length > 0) return displayable
    return this.listMessagesFromPocketBase(conversationId, agentTarget)
  },

  /**
   * Fallback de leitura direta: ai_chat_messages persistidas pelo hook e,
   * na ausência delas, input_summary dos ai_usage_logs da conversa.
   */
  async listMessagesFromPocketBase(
    conversationId: string,
    agentTarget: AgentTarget = 'operacional',
  ): Promise<DisplayMessage[]> {
    const slug = agentTarget === 'atendimento' ? 'atendimento' : 'o-vila'
    try {
      const stored = await pb.collection('ai_chat_messages').getFullList({
        filter: `agent_slug = '${slug}' && conversation_id = '${conversationId}'`,
        sort: 'created',
      })
      if (stored.length > 0) {
        const msgs: DisplayMessage[] = stored
          .map((m: any) => ({
            id: String(m.id),
            role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
            content: String(m.content || ''),
            created: String(m.created || ''),
          }))
          .filter((m) => m.content.trim().length > 0)
        // Mescla os turnos reconstruídos dos ai_usage_logs (só user): as
        // conversas antigas têm os user turns lá, mas a resposta só existe em
        // ai_chat_messages (ou vice-versa) — nunca perde nenhum turno.
        try {
          const logs = await pb.collection('ai_usage_logs').getFullList({
            filter: `action_type = 'chat_direct' && agent_slug = '${slug}'`,
            sort: 'created',
          })
          for (const log of logs) {
            const ad = (log as any)?.accessed_data
            const logConvId =
              typeof ad === 'string'
                ? (() => {
                    try {
                      return JSON.parse(ad)?.conversation_id || ''
                    } catch {
                      return ''
                    }
                  })()
                : (ad?.conversation_id ?? '')
            if (logConvId !== conversationId) continue
            const content = String((log as any)?.input_summary || '')
            if (!content) continue
            const created = String((log as any)?.created || '')
            const isDup = msgs.some(
              (m) =>
                (m.role === 'user' && m.content === content) ||
                (created && m.created === created && m.role === 'user'),
            )
            if (isDup) continue
            msgs.push({
              id: 'log-' + String((log as any).id),
              role: 'user',
              content,
              created,
            })
          }
          msgs.sort((a, b) => ((a.created || '') < (b.created || '') ? -1 : 1))
          return msgs
        } catch (mergeErr) {
          console.warn(
            '[oVilaAgentService] merge ai_usage_logs falhou (usando só stored):',
            mergeErr,
          )
          msgs.sort((a, b) => ((a.created || '') < (b.created || '') ? -1 : 1))
          return msgs
        }
      }
    } catch (err) {
      console.warn('[oVilaAgentService] fallback ai_chat_messages falhou:', err)
    }
    try {
      const logs = await pb.collection('ai_usage_logs').getFullList({
        filter: `action_type = 'chat_direct' && agent_slug = '${slug}'`,
        sort: 'created',
      })
      const mapped: DisplayMessage[] = []
      for (const log of logs) {
        const ad = (log as any)?.accessed_data
        const logConvId =
          typeof ad === 'string'
            ? (() => {
                try {
                  return JSON.parse(ad)?.conversation_id || ''
                } catch {
                  return ''
                }
              })()
            : (ad?.conversation_id ?? '')
        if (logConvId !== conversationId) continue
        const logContent = String((log as any)?.input_summary || '').trim()
        if (!logContent) continue
        mapped.push({
          id: String((log as any).id),
          role: 'user',
          content: logContent,
          created: String((log as any)?.created || ''),
        })
      }
      return mapped
    } catch (err) {
      console.warn('[oVilaAgentService] fallback ai_usage_logs falhou:', err)
      return []
    }
  },

  /**
   * Busca e extrai conteúdo de texto e título de uma URL externa
   */
  async fetchUrlContent(url: string): Promise<{
    title: string
    content: string
    category: string
    url: string
  }> {
    const endpoint = `${import.meta.env.VITE_POCKETBASE_URL}/backend/v1/o-vila/fetch-url`
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: pb.authStore.token,
      },
      body: JSON.stringify({ url }),
    })
    const payload = await res.json()
    if (!res.ok || !payload.success) {
      throw new Error(payload.error || 'Falha ao acessar o link informado.')
    }
    return payload.data
  },

  /**
   * Sincroniza fontes de aprendizado (learning_sources)
   */
  async syncLearningSources(sourceId?: string): Promise<{
    success: boolean
    message: string
    results?: Array<{ id: string; title: string; success: boolean; status: string }>
  }> {
    const endpoint = `${import.meta.env.VITE_POCKETBASE_URL}/backend/v1/o-vila/sync-sources`
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: pb.authStore.token,
      },
      body: JSON.stringify({ source_id: sourceId || undefined }),
    })
    const payload = await res.json()
    if (!res.ok || !payload.success) {
      throw new Error(payload.error || 'Falha ao sincronizar fontes de aprendizado.')
    }
    return payload
  },
}
