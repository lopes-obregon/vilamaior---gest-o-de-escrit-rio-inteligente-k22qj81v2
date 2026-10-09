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
  imageBase64?: string
  imageMimeType?: string
  audioBase64?: string
  audioMimeType?: string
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
      imageBase64,
      imageMimeType,
      audioBase64,
      audioMimeType,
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
        image_base64: imageBase64 || undefined,
        image_mime_type: imageMimeType || undefined,
        audio_base64: audioBase64 || undefined,
        audio_mime_type: audioMimeType || undefined,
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
   * Invocação direta simplificada do agente Ô Vila! com registro transparente de governança
   */
  async askAgentDirect(prompt: string, contextDescription?: string): Promise<string> {
    try {
      const res = await this.sendMessage({
        message: prompt,
      })
      return res.content || ''
    } catch (err: any) {
      console.warn('[oVilaAgentService] Erro ao invocar assistente Ô Vila:', err)
      throw err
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
