import { useCallback, useEffect, useRef, useState } from 'react'
import { History, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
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

// Remove markdown cru (**, *, `, #, -) para exibição em uma linha limpa.
function stripMarkdown(text: string): string {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function truncate(text: string, max: number): string {
  const t = String(text || '').trim()
  return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t
}

function toHistoryItem(conv: AgentConversation): HistoryItem | null {
  if (!conv || typeof conv !== 'object') return null
  const id = String(conv.id || '').trim()
  if (!id) return null
  try {
    const updatedAt = String(conv.updated || conv.created || '')
    const messageCount = Number(conv.message_count) || 0
    // A rota /o-vila-chats devolve a prévia em lastMessage; o fallback de
    // logs monta em preview. Aceitamos ambos.
    const rawPreview = String(conv.lastMessage || conv.preview || '')
    const rawTitle = String(conv.title || '').trim()

    // Bug da lista duplicada (captura do iPhone): título e preview mostravam
    // o MESMO texto (a resposta em markdown cru, com ** visível). Agora:
    //   título  = texto limpo, sem markdown, uma linha truncada;
    //   preview = trecho DIFERENTE do título (ou omitido se redundante).
    const cleanTitle = stripMarkdown(rawTitle)
    const cleanPreview = stripMarkdown(rawPreview)
    const title = truncate(cleanTitle || cleanPreview, 70) || 'Conversa sem título'
    const preview = cleanPreview && cleanPreview !== cleanTitle ? truncate(cleanPreview, 60) : ''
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
  activeId,
}: {
  onSelect: (conversationId: string) => void
  /** Incrementado quando o Assistente termina uma nova conversa para recarregar a lista. */
  refreshSignal?: number
  /** Conversa atualmente aberta no chat (para destaque na lista). */
  activeId?: string | null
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
        // Defensivo: prévias/títulos vazios ou só whitespace não entram na
        // lista — nunca mostra "Mensagem vazia" como prévia de conversa.
        // (o preview agora é opcional — pode ter sido omitido por redundância)
        .filter((c) => c.title !== 'Conversa sem título' || c.preview.trim().length > 0)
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

  // Delega a abertura à página (que carrega as mensagens de forma resiliente,
  // inclusive para conversas antigas reconstruídas dos logs de uso).
  const handleOpen = (convId: string) => {
    try {
      onSelect(convId)
    } catch (err) {
      console.warn('[ConversationHistory] Falha ao abrir conversa:', err)
      if (mountedRef.current) {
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
            <History className="h-4 w-4 text-teal-600" />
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
                className={`w-full text-left px-4 py-3 transition-colors disabled:opacity-60 ${
                  conv.id === activeId ? 'bg-teal-50 hover:bg-teal-50' : 'hover:bg-accent/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{conv.title}</p>
                    {conv.preview ? (
                      <p className="text-xs text-muted-foreground truncate">{conv.preview}</p>
                    ) : null}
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
