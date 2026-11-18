import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bot, History, MessageSquarePlus, RotateCcw, Send, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { MarkdownRenderer } from '@/components/markdown-renderer'
import { oVilaAgentService, type AgentConversation } from '@/services/agent'
import { formatBRDateTime } from '@/lib/date-utils'
import { toast } from 'sonner'

interface HistoryItem {
  id: string
  title: string
  updatedAt: string
  messageCount: number
  preview: string
}

interface LoadState {
  conversations: HistoryItem[]
  loading: boolean
  loadingId: string | null
}

function toHistoryItem(conv: AgentConversation): HistoryItem | null {
  if (!conv || typeof conv !== 'object') return null
  const id = String(conv.id || '').trim()
  if (!id) return null
  try {
    const title = String(conv.title || '').trim() || 'Conversa sem título'
    const updatedAt = String(conv.updated || conv.created || '')
    const messageCount = Number(conv.message_count) || 0
    const preview = String(conv.preview || '')
    return { id, title, updatedAt, messageCount, preview }
  } catch {
    return null
  }
}

function formatPreview(content: string | undefined, fallback: string): string {
  try {
    const text = String(content || '')
      .replace(/\s+/g, ' ')
      .trim()
    return text ? (text.length > 80 ? `${text.slice(0, 80)}…` : text) : fallback
  } catch {
    return fallback
  }
}

// Localiza o primeiro texto exibível: usa o mesmo critério do chat (displayableMessages)
// sem depender da coleção de onde veio o registro.
function firstDisplayableText(messages: Array<{ role?: string; content?: string }>): string {
  try {
    for (const m of Array.isArray(messages) ? messages : []) {
      const content = String(m?.content || '').trim()
      if (content) return content
    }
  } catch {
    // ignora
  }
  return ''
}

export function ConversationHistory({
  onSelect,
  refreshSignal = 0,
}: {
  onSelect: (conversationId: string) => void
  /** Incrementado quando o Assistente termina uma nova conversa para recarregar a lista. */
  refreshSignal?: number
}) {
  const [state, setState] = useState<LoadState>({
    conversations: [],
    loading: true,
    loadingId: null,
  })
  const [error, setError] = useState<string | null>(null)
  const mountedRef = useRef(true)

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true }))
    setError(null)
    try {
      const conversations = await oVilaAgentService.listConversations()
      const items = (Array.isArray(conversations) ? conversations : [])
        .map(toHistoryItem)
        .filter((c): c is HistoryItem => c !== null)
      if (mountedRef.current) {
        setState({ conversations: items, loading: false, loadingId: null })
      }
    } catch (err) {
      console.warn('[ConversationHistory] Falha ao carregar conversas:', err)
      if (mountedRef.current) {
        setState({ conversations: [], loading: false, loadingId: null })
        setError('Não foi possível carregar o histórico de conversas.')
      }
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    load()
    return () => {
      mountedRef.current = false
    }
  }, [load, refreshSignal])

  const handleOpen = async (convId: string) => {
    if (state.loadingId) return
    setState((prev) => ({ ...prev, loadingId: convId }))
    try {
      const messages = await oVilaAgentService.listMessages(convId)
      const list = Array.isArray(messages) ? messages : []
      if (list.length === 0) {
        toast.info('Esta conversa não tem mensagens armazenadas.')
        setState((prev) => ({ ...prev, loadingId: null }))
        return
      }
      const first = firstDisplayableText(list)
      const conv = state.conversations.find((c) => c.id === convId)
      if (conv) {
        conv.preview = formatPreview(first, conv.preview)
      }
      setState((prev) => ({ ...prev, loadingId: null }))
      onSelect(convId)
    } catch (err) {
      console.warn('[ConversationHistory] Falha ao abrir conversa:', err)
      if (mountedRef.current) {
        setState((prev) => ({ ...prev, loadingId: null }))
        toast.error('Não foi possível abrir esta conversa.')
      }
    }
  }

  if (state.loading) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <History className="h-4 w-4 text-teal-600" />
            Conversas anteriores
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </CardContent>
      </Card>
    )
  }

  if (error) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <History className="h-4 w-4 text-teal-600" />
            Conversas anteriores
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" onClick={load} className="gap-2">
            <RotateCcw className="h-4 w-4" />
            Tentar novamente
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (state.conversations.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <History className="h-4 w-4 text-teal-660" />
            Conversas anteriores
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Você ainda não tem conversas anteriores com o Ô Vila. Comece uma agora!
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <History className="h-4 w-4 text-teal-600" />
          Conversas anteriores
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="h-64">
          <div className="divide-y">
            {state.conversations.map((conv) => (
              <button
                key={conv.id}
                onClick={() => handleOpen(conv.id)}
                disabled={state.loadingId !== null}
                className="w-full text-left px-4 py-3 hover:bg-accent/40 transition-colors disabled:opacity-60"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{conv.title}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {formatPreview(conv.preview, 'Sem prévia disponível')}
                    </p>
                  </div>
                  <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                    {formatBRDateTime(conv.updatedAt)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  )
}

export default ConversationHistory
