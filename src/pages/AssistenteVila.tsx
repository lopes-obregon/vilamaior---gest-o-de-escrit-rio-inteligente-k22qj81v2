import { useState, useRef, useEffect, useCallback } from 'react'
import {
  Bot,
  User,
  Send,
  Plus,
  MessageSquare,
  Sparkles,
  TrendingUp,
  FileCheck,
  Truck,
  Tractor,
  Loader2,
  RefreshCw,
  Wrench,
  Printer,
  FileSpreadsheet,
  AlertCircle,
  Lightbulb,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/hooks/use-toast'
import { oVilaAgentService, type AgentConversation } from '@/services/agent'
import type { DisplayMessage } from '@/lib/skipAi'
import {
  extractVilaReport,
  cleanMessageContent,
  printVilaReport,
  type VilaReportData,
} from '@/lib/vila-report'

const SUGGESTIONS = [
  {
    icon: Printer,
    label: 'Relatório Financeiro Imprimível',
    prompt:
      'Gere um relatório financeiro do mês para impressão com receitas, faturas em aberto e despesas.',
  },
  {
    icon: TrendingUp,
    label: 'Onde estou perdendo dinheiro?',
    prompt:
      'Analise onde estou perdendo dinheiro ou deixando de receber: faturas em aberto/vencidas e inadimplência.',
  },
  {
    icon: Lightbulb,
    label: 'Melhorias na Rotina do Escritório',
    prompt:
      'O que posso melhorar na rotina do escritório? Analise tarefas pendentes, contratos e documentos.',
  },
  {
    icon: Tractor,
    label: 'Produtor Rural',
    prompt:
      'Por onde começo o atendimento, cadastro e documentos necessários para fazer o contrato de prestação de serviço de um produtor rural / fazenda?',
  },
  {
    icon: Truck,
    label: 'Transportadora',
    prompt:
      'O que uma empresa transportadora precisa apresentar para contratar o escritório contábil e quais exigências burocráticas (ANTT, CTe, sindicatos) devemos mapear?',
  },
  {
    icon: RefreshCw,
    label: 'Reativação de Leads',
    prompt:
      'Quais leads ou clientes estão inativos no sistema e qual a melhor abordagem prática para reativá-los?',
  },
]

export default function AssistenteVila() {
  const { user } = useAuth()
  const { toast } = useToast()

  const [messages, setMessages] = useState<DisplayMessage[]>([])
  const [input, setInput] = useState('')
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<AgentConversation[]>([])
  const [loading, setLoading] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [activeToolName, setActiveToolName] = useState<string | null>(null)
  const [printingMessageId, setPrintingMessageId] = useState<string | null>(null)

  const abortControllerRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, activeToolName, scrollToBottom])

  const loadConversations = useCallback(async () => {
    try {
      const list = await oVilaAgentService.listConversations(20)
      setConversations(list)
    } catch {
      // Falhas silenciosas de listagem
    }
  }, [])

  useEffect(() => {
    loadConversations()
  }, [loadConversations])

  const startNewConversation = () => {
    if (loading && abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    setConversationId(null)
    setMessages([])
    setInput('')
    setActiveToolName(null)
    setLoading(false)
  }

  const selectConversation = async (conv: AgentConversation) => {
    if (conv.id === conversationId || loading) return
    try {
      setLoadingHistory(true)
      setConversationId(conv.id)
      const history = await oVilaAgentService.listMessages(conv.id)
      setMessages(history)
      setActiveToolName(null)
    } catch (err: any) {
      toast({
        title: 'Erro ao carregar conversa',
        description: err.message || 'Não foi possível carregar o histórico.',
        variant: 'destructive',
      })
    } finally {
      setLoadingHistory(false)
    }
  }

  const handleSend = async (customPrompt?: string) => {
    const text = (customPrompt || input).trim()
    if (!text || loading) return

    const userMessageId = `u-${Date.now()}`
    const botMessageId = `b-${Date.now()}`

    const userMsg: DisplayMessage = {
      id: userMessageId,
      role: 'user',
      content: text,
      created: new Date().toISOString(),
    }

    const placeholderBotMsg: DisplayMessage = {
      id: botMessageId,
      role: 'assistant',
      content: '',
      created: new Date().toISOString(),
    }

    setMessages((prev) => [...prev, userMsg, placeholderBotMsg])
    setInput('')
    setLoading(true)
    setActiveToolName(null)

    const controller = new AbortController()
    abortControllerRef.current = controller

    try {
      const result = await oVilaAgentService.sendMessage({
        message: text,
        conversationId,
        signal: controller.signal,
        onChunk: (_delta, full) => {
          setActiveToolName(null)
          setMessages((prev) =>
            prev.map((msg) => (msg.id === botMessageId ? { ...msg, content: full } : msg)),
          )
        },
        onToolCallStart: (tool) => {
          const readableNames: Record<string, string> = {
            users: 'Consultando clientes e contatos...',
            contracts: 'Consultando contratos...',
            services: 'Consultando catálogo de serviços...',
            transactions: 'Consultando movimentações financeiras...',
            invoices: 'Verificando faturas do escritório...',
            tasks: 'Consultando tarefas e prazos...',
            office_settings: 'Verificando dados cadastrais do escritório...',
            documents: 'Consultando documentos...',
          }
          setActiveToolName(readableNames[tool.name] || `Consultando ${tool.name}...`)
        },
        onToolCallDone: () => {
          setActiveToolName(null)
        },
      })

      if (result.conversationId) {
        setConversationId(result.conversationId)
        loadConversations()
      }
    } catch (err: any) {
      if (err.name === 'AbortError') return
      const errorMessage = err.message || 'Ocorreu um erro ao comunicar com o agente Ô Vila!.'
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === botMessageId
            ? {
                ...msg,
                content:
                  msg.content ||
                  `⚠️ Desculpe, não consegui completar a resposta neste momento (${errorMessage}). Por favor, tente novamente.`,
              }
            : msg,
        ),
      )
      toast({
        title: 'Falha na resposta',
        description: errorMessage,
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
      setActiveToolName(null)
      abortControllerRef.current = null
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handlePrintReport = async (msgId: string, reportData: VilaReportData) => {
    try {
      setPrintingMessageId(msgId)
      await printVilaReport(reportData)
      toast({
        title: 'Relatório pronto para impressão',
        description: 'A janela de impressão foi aberta em formato A4 timbrado.',
      })
    } catch (err: any) {
      toast({
        title: 'Erro ao imprimir relatório',
        description: err.message || 'Falha ao processar o relatório.',
        variant: 'destructive',
      })
    } finally {
      setPrintingMessageId(null)
    }
  }

  return (
    <div className="flex h-[calc(100vh-6.5rem)] -m-4 md:-m-8 bg-slate-100 overflow-hidden">
      {/* Sidebar de Histórico de Conversas */}
      <aside className="w-72 bg-white border-r border-slate-200 hidden lg:flex flex-col shrink-0">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold">
              Ô
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-800">Conversas</h2>
              <p className="text-[11px] text-slate-500">Histórico de atendimento</p>
            </div>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 text-teal-700 border-teal-200 hover:bg-teal-50"
                onClick={startNewConversation}
              >
                <Plus className="w-4 h-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Nova conversa</TooltipContent>
          </Tooltip>
        </div>

        <div className="p-3">
          <Button
            onClick={startNewConversation}
            className="w-full bg-teal-600 hover:bg-teal-700 text-white justify-start gap-2 text-xs h-9 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Nova conversa
          </Button>
        </div>

        <ScrollArea className="flex-1 px-3">
          <div className="space-y-1 pb-4">
            {conversations.length === 0 ? (
              <div className="text-center text-xs text-slate-400 py-8 px-2">
                Nenhuma conversa anterior encontrada.
              </div>
            ) : (
              conversations.map((conv) => {
                const isSelected = conv.id === conversationId
                const title = conv.title || 'Atendimento Ô Vila!'
                return (
                  <button
                    key={conv.id}
                    onClick={() => selectConversation(conv)}
                    className={`w-full text-left p-2.5 rounded-lg text-xs transition-colors flex items-start gap-2.5 ${
                      isSelected
                        ? 'bg-teal-50 text-teal-900 font-medium border border-teal-200'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
                    <div className="truncate flex-1">
                      <div className="truncate">{title}</div>
                      {conv.updated && (
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {new Date(conv.updated).toLocaleDateString('pt-BR')}
                        </span>
                      )}
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </ScrollArea>

        <div className="p-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500">
          <p className="font-medium text-slate-700">Vilamaior Contabilidade</p>
          <p className="truncate">Sócio: {user?.name || 'Administrador'}</p>
        </div>
      </aside>

      {/* Área Central do Chat */}
      <div className="flex-1 flex flex-col bg-slate-50 min-w-0">
        {/* Header do Chat */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-700 to-teal-500 text-white flex items-center justify-center shadow-sm font-bold text-lg shrink-0">
              Ô
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-slate-900 truncate text-base">Ô Vila!</h1>
                <Badge className="bg-teal-100 text-teal-800 border-teal-200 text-[10px] hover:bg-teal-100">
                  Secretário Virtual & Especialista
                </Badge>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Vilamaior Organização Contábil & Assessoria Contábil LT • Apoio ao Administrador
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={startNewConversation}
              className="text-xs lg:hidden gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Nova
            </Button>
          </div>
        </header>

        {/* Mensagens */}
        <div className="flex-1 overflow-hidden relative">
          <ScrollArea className="h-full p-4 md:p-6" ref={scrollRef}>
            <div className="max-w-4xl mx-auto space-y-6 pb-6">
              {loadingHistory ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
                  <span className="text-sm">Carregando histórico da conversa...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="py-8 md:py-12 animate-fade-in space-y-6">
                  {/* Hero do Agente */}
                  <div className="text-center max-w-xl mx-auto space-y-3">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-teal-50 border border-teal-100 text-teal-600 mb-1 shadow-sm">
                      <Sparkles className="w-8 h-8" />
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900">
                      Olá, Administrador! Sou o Ô Vila!
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Seu secretário virtual e especialista de apoio na gestão do escritório{' '}
                      <span className="font-medium text-slate-800">
                        Vilamaior Organização Contábil
                      </span>
                      . Posso analisar suas finanças, organizar dados de clientes e leads, e guiar a
                      contratação de empresas do agronegócio, fazendas e transportadoras.
                    </p>
                  </div>

                  {/* Sugestões rápidas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl mx-auto">
                    {SUGGESTIONS.map((item, idx) => {
                      const Icon = item.icon
                      return (
                        <Card
                          key={idx}
                          onClick={() => handleSend(item.prompt)}
                          className="p-3.5 border-slate-200 hover:border-teal-500 hover:shadow-md transition-all cursor-pointer bg-white group flex flex-col justify-between"
                        >
                          <div className="flex items-center gap-2.5 mb-1.5">
                            <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center group-hover:bg-teal-600 group-hover:text-white transition-colors">
                              <Icon className="w-4 h-4" />
                            </div>
                            <span className="text-xs font-semibold text-slate-800">
                              {item.label}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                            {item.prompt}
                          </p>
                        </Card>
                      )
                    })}
                  </div>
                </div>
              ) : (
                messages.map((msg, index) => {
                  const isUser = msg.role === 'user'
                  return (
                    <div
                      key={msg.id || index}
                      className={`flex gap-3 animate-fade-in ${isUser ? 'flex-row-reverse' : ''}`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                          isUser
                            ? 'bg-blue-900 text-white'
                            : 'bg-gradient-to-tr from-teal-700 to-teal-500 text-white font-bold text-sm'
                        }`}
                      >
                        {isUser ? <User className="w-4 h-4" /> : 'Ô'}
                      </div>

                      <div
                        className={`p-4 rounded-2xl max-w-[88%] text-sm leading-relaxed shadow-sm ${
                          isUser
                            ? 'bg-blue-900 text-white rounded-tr-sm'
                            : 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm'
                        }`}
                      >
                        {msg.content ? (
                          <div className="space-y-3">
                            <div className="whitespace-pre-wrap leading-relaxed">
                              {cleanMessageContent(msg.content)}
                            </div>

                            {/* Detecção e Bloco de Relatório Imprimível */}
                            {!isUser &&
                              (() => {
                                const report = extractVilaReport(msg.content)
                                if (!report) return null

                                const isPrinting = printingMessageId === (msg.id || String(index))
                                return (
                                  <div className="mt-3 p-3.5 bg-teal-50/90 border border-teal-200/80 rounded-xl space-y-3">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-teal-100 pb-2.5">
                                      <div className="flex items-center gap-2">
                                        <div className="w-7 h-7 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                                          <FileSpreadsheet className="w-4 h-4" />
                                        </div>
                                        <div>
                                          <h4 className="text-xs font-bold text-teal-950">
                                            {report.title}
                                          </h4>
                                          <p className="text-[11px] text-teal-700">
                                            {report.period ? `Período: ${report.period} • ` : ''}
                                            {report.rows.length}{' '}
                                            {report.rows.length === 1 ? 'registro' : 'registros'}
                                          </p>
                                        </div>
                                      </div>
                                      <Button
                                        size="sm"
                                        onClick={() =>
                                          handlePrintReport(msg.id || String(index), report)
                                        }
                                        disabled={isPrinting}
                                        className="bg-teal-700 hover:bg-teal-800 text-white font-medium text-xs gap-1.5 shadow-sm h-8 self-start sm:self-auto"
                                      >
                                        {isPrinting ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <Printer className="w-3.5 h-3.5" />
                                        )}
                                        <span>Gerar relatório para impressão</span>
                                      </Button>
                                    </div>

                                    {/* Prévia condensada das linhas */}
                                    <div className="overflow-x-auto rounded-lg border border-teal-100/80 bg-white">
                                      <table className="w-full text-[11px] text-left border-collapse">
                                        <thead>
                                          <tr className="bg-teal-100/50 text-teal-900 border-b border-teal-100">
                                            {report.columns.map((col, cIdx) => (
                                              <th
                                                key={cIdx}
                                                className="px-2.5 py-1.5 font-semibold"
                                              >
                                                {col}
                                              </th>
                                            ))}
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 text-slate-700">
                                          {report.rows.slice(0, 5).map((row, rIdx) => (
                                            <tr key={rIdx} className="hover:bg-slate-50/70">
                                              {row.map((val, cellIdx) => (
                                                <td key={cellIdx} className="px-2.5 py-1.5">
                                                  {String(val)}
                                                </td>
                                              ))}
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                      {report.rows.length > 5 && (
                                        <div className="px-2.5 py-1 text-[10px] text-teal-700 bg-teal-50/50 text-center font-medium border-t border-teal-100">
                                          + {report.rows.length - 5} itens no relatório impresso
                                          completo
                                        </div>
                                      )}
                                    </div>

                                    {report.summary && (
                                      <div className="text-[11px] font-semibold text-teal-900 flex items-center justify-between bg-white px-2.5 py-1.5 rounded-md border border-teal-100">
                                        <span>Totais apurados:</span>
                                        <span>{report.summary}</span>
                                      </div>
                                    )}
                                  </div>
                                )
                              })()}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 text-slate-500 italic py-1">
                            <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                            <span>Ô Vila! está formulando a resposta...</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })
              )}

              {/* Status de Tool em execução */}
              {activeToolName && (
                <div className="flex items-center gap-2 text-xs text-teal-700 bg-teal-50 border border-teal-200 px-3 py-2 rounded-lg w-fit animate-pulse">
                  <Wrench className="w-3.5 h-3.5 text-teal-600" />
                  <span>{activeToolName}</span>
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          </ScrollArea>
        </div>

        {/* Input bar */}
        <div className="p-4 bg-white border-t border-slate-200 shrink-0">
          <div className="max-w-4xl mx-auto flex gap-2 items-end">
            <div className="flex-1 relative">
              <Textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Pergunte ao Ô Vila! sobre finanças, clientes, contratos rurais, transportadoras..."
                rows={1}
                className="min-h-[46px] max-h-36 resize-none py-3 text-sm focus-visible:ring-teal-600 rounded-xl bg-slate-50 focus:bg-white transition-colors"
                disabled={loading}
              />
            </div>
            <Button
              onClick={() => handleSend()}
              disabled={loading || !input.trim()}
              className="h-[46px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white shadow-sm flex items-center gap-2"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline text-xs font-medium">Enviar</span>
                </>
              )}
            </Button>
          </div>
          <div className="max-w-4xl mx-auto mt-2 flex items-center justify-between text-[11px] text-slate-400 px-1">
            <span>Pressione Enter para enviar, Shift+Enter para quebra de linha</span>
            <span className="hidden sm:inline">Vilamaior Organização Contábil & Assessoria</span>
          </div>
        </div>
      </div>
    </div>
  )
}
