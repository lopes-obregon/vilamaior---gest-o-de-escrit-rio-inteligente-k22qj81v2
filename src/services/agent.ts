import pb from '@/lib/pocketbase/client'
import {
  streamAgentChat,
  displayableMessages,
  type DisplayMessage,
  type AgentMessage,
} from '@/lib/skipAi'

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
  signal?: AbortSignal
  onChunk?: (delta: string, full: string) => void
  onToolCallStart?: (toolCall: { id?: string; name: string }) => void
  onToolCallDone?: (toolCall: { id?: string; ok: boolean }) => void
  onCitations?: (citations: any[]) => void
}

export interface SendMessageResult {
  conversationId: string
  messageId?: string
  content: string
}

export const oVilaAgentService = {
  /**
   * Envia uma mensagem em streaming para o agente "Ô Vila!"
   */
  async sendMessage(options: SendMessageOptions): Promise<SendMessageResult> {
    const {
      message,
      conversationId,
      signal,
      onChunk,
      onToolCallStart,
      onToolCallDone,
      onCitations,
    } = options

    const url = `${import.meta.env.VITE_POCKETBASE_URL}/backend/v1/o-vila-stream`
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: pb.authStore.token,
      },
      body: JSON.stringify({
        message,
        conversation_id: conversationId || null,
      }),
      signal,
    })

    const streamResult = await streamAgentChat(res, {
      onChunk,
      onToolCallStart,
      onToolCallDone,
      onCitations,
      signal,
    })

    const resolvedConvId =
      res.headers.get('X-Conversation-Id') || streamResult.conversation_id || conversationId || ''

    return {
      conversationId: resolvedConvId,
      messageId: streamResult.message_id,
      content: streamResult.content,
    }
  },

  /**
   * Lista as conversas do usuário autenticado com o agente "Ô Vila!"
   */
  async listConversations(limit = 30): Promise<AgentConversation[]> {
    const url = `${import.meta.env.VITE_POCKETBASE_URL}/backend/v1/o-vila-chats?limit=${limit}`
    const res = await fetch(url, {
      headers: {
        Authorization: pb.authStore.token,
      },
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.error || 'Falha ao buscar conversas')
    }
    const data = await res.json()
    return Array.isArray(data) ? data : data.items || []
  },

  /**
   * Carrega o histórico de mensagens de uma conversa com o agente "Ô Vila!"
   */
  async listMessages(conversationId: string): Promise<DisplayMessage[]> {
    const url = `${import.meta.env.VITE_POCKETBASE_URL}/backend/v1/o-vila-chats/${conversationId}/messages`
    const res = await fetch(url, {
      headers: {
        Authorization: pb.authStore.token,
      },
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.error || 'Falha ao carregar histórico')
    }
    const data = (await res.json()) as { messages?: AgentMessage[] } | AgentMessage[]
    const rawList: AgentMessage[] = Array.isArray(data) ? data : data.messages || []
    return displayableMessages(rawList)
  },
}
