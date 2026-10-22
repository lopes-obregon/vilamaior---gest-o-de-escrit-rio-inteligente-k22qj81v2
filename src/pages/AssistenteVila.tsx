import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import {
  Bot,
  User,
  Send,
  Sparkles,
  RefreshCw,
  Plus,
  MessageSquare,
  FileText,
  Printer,
  Download,
  ShieldCheck,
  Building2,
  Calendar,
  AlertCircle,
  HelpCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { useAuth } from '@/hooks/use-auth'
import { oVilaAgentService, type AgentConversation } from '@/services/agent'
import { type DisplayMessage } from '@/lib/skipAi'
import {
  extractVilaReport,
  cleanMessageContent,
  downloadVilaReportPdf,
  printVilaReport,
  type VilaReportData,
} from '@/lib/vila-report'
import { toast } from 'sonner'
import { formatBRDateTime } from '@/lib/date-utils'

// Sugestões rápidas padrão para o usuário iniciar conversa
const QUICK_PROMPTS = [
  'Resumo das finanças do escritório neste mês',
  'Quais clientes têm faturas pendentes ou em atraso?',
  'Quais são os próximos compromissos da agenda?',
  'Quais as regras e limites de faturamento do MEI?',
]

export default function AssistenteVila() {
  const { user } = useAuth()
  const [conversations, setConversations] = useState<AgentConversation[]>([])
  const [activeConvId, setActiveConvId] = useState<string | null>(null)
  const [messages, setMessages] = useState<DisplayMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [generatingPdf, setGeneratingPdf] = useState(false)
  const [errorNotice, setErrorNotice] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const abortControllerRef = useRef<AbortController | null>(null)

  // Scroll suave ao receber novas mensagens
  const scrollToBottom = useCallback(() => {
    try {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    } catch {
      // safe fallback
    }
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, scrollToBottom])

  // Carrega lista de conversas de forma resiliente
  const loadConversations = useCallback(async () => {
    try {
      setErrorNotice(null)
      const list = await oVilaAgentService.listConversations(30)
      const safeList = Array.isArray(list) ? list : []
      setConversations(safeList)
      return safeList
    } catch (err: any) {
      console.warn('[AssistenteVila] Falha não fatal ao carregar conversas:', err)
      setConversations([])
      return []
    }
  }, [])

  // Carrega o histórico de uma conversa de forma defensiva
  const loadMessages = useCallback(async (convId: string) => {
    if (!convId) return
    setLoadingHistory(true)
    setErrorNotice(null)
    try {
      const msgs = await oVilaAgentService.listMessages(convId)
      setMessages(Array.isArray(msgs) ? msgs : [])
    } catch (err: any) {
      console.warn('[AssistenteVila] Falha ao carregar mensagens:', err)
      setMessages([])
      setErrorNotice('Não foi possível carregar as mensagens anteriores desta conversa.')
    } finally {
      setLoadingHistory(false)
    }
  }, [])

  // Inicialização inicial segura
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const list = await loadConversations()
        if (cancelled) return
        if (Array.isArray(list) && list.length > 0 && list[0]?.id) {
          setActiveConvId(list[0].id)
          await loadMessages(list[0].id)
        }
      } catch (err) {
        console.warn('[AssistenteVila] Erro na inicialização:', err)
      }
    })()
    return () => {
      cancelled = true
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [loadConversations, loadMessages])

  // Iniciar nova conversa limpa
  const handleNewConversation = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    setActiveConvId(null)
    setMessages([])
    setErrorNotice(null)
  }

  // Selecionar conversa existente
  const handleSelectConversation = async (convId: string) => {
    if (convId === activeConvId || loading) return
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    setActiveConvId(convId)
    await loadMessages(convId)
  }

  // Enviar mensagem via streaming com proteções completas
  const handleSendMessage = async (textToSend?: string) => {
    const rawText = typeof textToSend === 'string' ? textToSend : input
    const cleanText = (rawText || '').trim()
    if (!cleanText || loading) return

    setInput('')
    setErrorNotice(null)
    const nowIso = new Date().toISOString()
    const userMsgId = 'user-' + Date.now()
    const botMsgId = 'bot-' + (Date.now() + 1)

    const userMsg: DisplayMessage = {
      id: userMsgId,
      role: 'user',
      content: cleanText,
      created: nowIso,
    }

    const initialBotMsg: DisplayMessage = {
      id: botMsgId,
      role: 'assistant',
      content: '',
      created: nowIso,
    }

    setMessages((prev) => {
      const safePrev = Array.isArray(prev) ? prev : []
      return [...safePrev, userMsg, initialBotMsg]
    })
    setLoading(true)

    const controller = new AbortController()
    abortControllerRef.current = controller

    try {
      const result = await oVilaAgentService.sendMessage({
        message: cleanText,
        conversationId: activeConvId,
        signal: controller.signal,
        onChunk: (_, accumulated) => {
          setMessages((prev) => {
            const safe = Array.isArray(prev) ? prev : []
            return safe.map((m) => (m.id === botMsgId ? { ...m, content: accumulated } : m))
          })
        },
      })

      if (result?.conversationId && result.conversationId !== activeConvId) {
        setActiveConvId(result.conversationId)
        loadConversations()
      }
    } catch (err: any) {
      if (controller.signal.aborted) {
        return
      }
      console.error('[AssistenteVila] Erro ao enviar mensagem:', err)
      const errText =
        err?.message ||
        'Ocorreu uma falha na comunicação com o assistente Ô Vila!. Tente novamente.'
      setErrorNotice(errText)
      setMessages((prev) => {
        const safe = Array.isArray(prev) ? prev : []
        return safe.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                content:
                  m.content ||
                  '⚠️ Desculpe, não consegui processar sua resposta no momento. Por favor, tente novamente.',
              }
            : m,
        )
      })
    } finally {
      setLoading(false)
      abortControllerRef.current = null
    }
  }

  // Baixar relatório PDF gerado pelo assistente
  const handleDownloadPdf = async (report: VilaReportData) => {
    if (!report || generatingPdf) return
    setGeneratingPdf(true)
    try {
      await downloadVilaReportPdf(report)
      toast.success('Relatório PDF gerado com sucesso!')
    } catch (err: any) {
      console.error('Falha ao gerar PDF:', err)
      toast.error('Erro ao gerar relatório em PDF.')
    } finally {
      setGeneratingPdf(false)
    }
  }

  // Imprimir relatório gerado pelo assistente
  const handlePrint = async (report: VilaReportData) => {
    if (!report) return
    try {
      await printVilaReport(report)
    } catch (err: any) {
      console.error('Falha ao imprimir relatório:', err)
      toast.error('Erro ao abrir impressão do relatório.')
    }
  }

  // Lista segura de conversas
  const safeConversations = useMemo(
    () => (Array.isArray(conversations) ? conversations : []),
    [conversations],
  )

  // Lista segura de mensagens
  const safeMessages = useMemo(() => (Array.isArray(messages) ? messages : []), [messages])

  return (
    <div
      data-testid="assistente-vila"
      className="flex flex-col lg:flex-row h-[calc(100vh-5.5rem)] gap-4 animate-fade-in"
    >
      {/* Sidebar de Histórico de Conversas */}
      <div className="w-full lg:w-72 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col shrink-0 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-900 text-white flex items-center justify-center font-bold text-sm">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-800">Ô Vila! Assistente</h2>
              <p className="text-[10px] text-slate-500">Vilamaior Contabilidade</p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-8 px-2 text-xs text-blue-900 border-blue-200 hover:bg-blue-50"
            onClick={handleNewConversation}
            title="Nova conversa"
          >
            <Plus className="w-3.5 h-3.5 mr-1" /> Novo
          </Button>
        </div>

        {/* Lista de Conversas Recentes */}
        <ScrollArea className="flex-1 p-2">
          {safeConversations.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 px-3">
              <MessageSquare className="w-6 h-6 mx-auto mb-2 text-slate-300" />
              Nenhuma conversa salva ainda. Comece uma nova interação!
            </div>
          ) : (
            <div className="space-y-1">
              {safeConversations.map((conv) => {
                const isActive = conv?.id === activeConvId
                const title = conv?.title || 'Conversa sem título'
                let dateLabel = ''
                if (conv?.updated || conv?.created) {
                  try {
                    dateLabel = formatBRDateTime(conv.updated || conv.created)
                  } catch {
                    dateLabel = ''
                  }
                }
                return (
                  <button
                    key={conv.id}
                    onClick={() => handleSelectConversation(conv.id)}
                    className={`w-full text-left p-2.5 rounded-xl text-xs transition-all flex flex-col gap-0.5 ${
                      isActive
                        ? 'bg-blue-50 border border-blue-200 text-blue-950 font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 border border-transparent'
                    }`}
                  >
                    <span className="truncate">{title}</span>
                    {dateLabel && (
                      <span className="text-[10px] text-slate-400 font-normal">{dateLabel}</span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </ScrollArea>

        {/* Rodapé Informativo da Governança */}
        <div className="p-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Sessão segura e 100% auditável pelo gestor.</span>
        </div>
      </div>

      {/* Painel Principal de Mensagens */}
      <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col min-w-0 overflow-hidden">
        {/* Topo do Chat */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2 bg-gradient-to-r from-blue-900 to-indigo-900 text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center font-bold text-white shadow-xs">
              <Sparkles className="w-5 h-5 text-teal-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">
                  Ô Vila! — Secretário Virtual & IA
                </h3>
                <Badge className="bg-emerald-500/20 text-emerald-300 border-none text-[10px] font-semibold">
                  Online
                </Badge>
              </div>
              <p className="text-xs text-blue-200">
                Assistente nativo do escritório • Integração financeira, contábil, agenda e MEI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={loadConversations}
              className="text-white hover:bg-white/10 h-8 px-2 text-xs"
              title="Atualizar conversas"
            >
              <RefreshCw className="w-3.5 h-3.5 mr-1" /> Atualizar
            </Button>
          </div>
        </div>

        {/* Notificação de Erro não fatal */}
        {errorNotice && (
          <div className="p-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2 px-4">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="flex-1">{errorNotice}</span>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 text-[10px] px-2 text-amber-900 hover:bg-amber-100"
              onClick={() => setErrorNotice(null)}
            >
              Fechar
            </Button>
          </div>
        )}

        {/* Área de Mensagens com Rolagem */}
        <ScrollArea className="flex-1 p-4 md:p-6 bg-slate-50/60">
          <div className="space-y-4 max-w-4xl mx-auto pb-4">
            {/* Boas-vindas quando não há mensagens */}
            {safeMessages.length === 0 && !loadingHistory && (
              <div className="py-8 space-y-6 animate-fade-in text-center">
                <div className="w-16 h-16 rounded-2xl bg-blue-100 text-blue-900 mx-auto flex items-center justify-center shadow-xs">
                  <Bot className="w-8 h-8" />
                </div>
                <div className="space-y-2 max-w-md mx-auto">
                  <h4 className="text-lg font-bold text-slate-800">
                    Olá{user?.name ? `, ${user.name}` : ''}! Como posso ajudar hoje?
                  </h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Sou o Ô Vila!, seu secretário executivo nativo. Posso consultar saldos,
                    cobranças, contratos, emitir relatórios estruturados em PDF e tirar dúvidas
                    tributárias.
                  </p>
                </div>

                {/* Sugestões rápidas de prompt */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left max-w-xl mx-auto pt-2">
                  {QUICK_PROMPTS.map((prompt, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSendMessage(prompt)}
                      className="p-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 text-xs text-slate-700 transition-all flex items-start gap-2 text-left group shadow-2xs"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                      <span className="leading-snug">{prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Indicador de carregamento de histórico */}
            {loadingHistory && (
              <div className="py-12 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-blue-900" />
                <span>Carregando histórico da conversa...</span>
              </div>
            )}

            {/* Listagem das mensagens */}
            {safeMessages.map((msg, idx) => {
              const isUser = msg.role === 'user'
              const content = msg.content || ''
              const report = !isUser ? extractVilaReport(content) : null
              const cleanText = !isUser ? cleanMessageContent(content) : content
              let dateStr = ''
              if (msg.created) {
                try {
                  dateStr = formatBRDateTime(msg.created)
                } catch {
                  dateStr = ''
                }
              }

              return (
                <div
                  key={msg.id || idx}
                  className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'} items-start`}
                >
                  {/* Avatar */}
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                      isUser ? 'bg-blue-900 text-white' : 'bg-teal-600 text-white'
                    }`}
                  >
                    {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                  </div>

                  {/* Balão da Mensagem */}
                  <div
                    className={`p-4 rounded-2xl max-w-[85%] text-xs md:text-sm shadow-2xs leading-relaxed ${
                      isUser
                        ? 'bg-blue-900 text-white rounded-tr-xs'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-tl-xs'
                    }`}
                  >
                    {/* Conteúdo de Texto */}
                    {cleanText ? (
                      <div className="whitespace-pre-wrap">{cleanText}</div>
                    ) : loading && !isUser && idx === safeMessages.length - 1 ? (
                      <div className="flex items-center gap-1.5 text-slate-400 py-1">
                        <span className="w-2 h-2 rounded-full bg-blue-600 animate-bounce" />
                        <span className="w-2 h-2 rounded-full bg-blue-600 animate-bounce [animation-delay:0.2s]" />
                        <span className="w-2 h-2 rounded-full bg-blue-600 animate-bounce [animation-delay:0.4s]" />
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Mensagem vazia</span>
                    )}

                    {/* Bloco de Relatório Estruturado com Ações de Impressão/PDF */}
                    {report && (
                      <Card className="mt-3 bg-slate-50 border-teal-200 p-3 space-y-2.5">
                        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-200 pb-2">
                          <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-teal-700" />
                            <span className="font-bold text-slate-900 text-xs">
                              {report.title || 'Relatório Gerado'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] px-2 text-teal-800 border-teal-300 hover:bg-teal-50"
                              onClick={() => handlePrint(report)}
                              title="Imprimir relatório timbrado"
                            >
                              <Printer className="w-3 h-3 mr-1" /> Imprimir
                            </Button>
                            <Button
                              size="sm"
                              className="h-7 text-[11px] px-2 bg-teal-700 hover:bg-teal-800 text-white"
                              onClick={() => handleDownloadPdf(report)}
                              disabled={generatingPdf}
                              title="Baixar em formato PDF"
                            >
                              <Download className="w-3 h-3 mr-1" /> PDF
                            </Button>
                          </div>
                        </div>

                        {/* Tabela de Amostra do Relatório */}
                        {Array.isArray(report.columns) && report.columns.length > 0 && (
                          <div className="overflow-x-auto max-h-48 border border-slate-200 rounded-lg bg-white">
                            <table className="w-full text-[11px] border-collapse">
                              <thead>
                                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                                  {report.columns.map((c, cIdx) => (
                                    <th key={cIdx} className="p-2 text-left font-semibold">
                                      {c}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {(Array.isArray(report.rows) ? report.rows : []).map(
                                  (row, rIdx) => (
                                    <tr
                                      key={rIdx}
                                      className="border-b border-slate-100 hover:bg-slate-50"
                                    >
                                      {(Array.isArray(row) ? row : []).map((cell, cellIdx) => (
                                        <td key={cellIdx} className="p-2 text-slate-700">
                                          {String(cell ?? '')}
                                        </td>
                                      ))}
                                    </tr>
                                  ),
                                )}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {report.summary && (
                          <p className="text-[11px] text-teal-900 font-semibold bg-teal-50/80 p-2 rounded border border-teal-100">
                            {report.summary}
                          </p>
                        )}
                      </Card>
                    )}

                    {/* Rodapé da Mensagem com Timestamp */}
                    {dateStr && (
                      <div
                        className={`text-[10px] mt-2 text-right ${
                          isUser ? 'text-blue-200' : 'text-slate-400'
                        }`}
                      >
                        {dateStr}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
            <div ref={bottomRef} />
          </div>
        </ScrollArea>

        {/* Campo de Envio de Mensagem */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleSendMessage()
          }}
          className="p-3 md:p-4 border-t border-slate-200 bg-white flex items-center gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Pergunte ao Ô Vila! sobre finanças, contratos, agenda ou clientes..."
            disabled={loading}
            className="flex-1 text-xs md:text-sm h-11 border-slate-200 focus-visible:ring-blue-900"
          />
          <Button
            type="submit"
            disabled={loading || !input.trim()}
            className="h-11 px-4 bg-blue-900 hover:bg-blue-800 text-white font-medium text-xs md:text-sm gap-1.5 shadow-sm"
          >
            {loading ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Enviar</span>
              </>
            )}
          </Button>
        </form>
      </div>
    </div>
  )
}
