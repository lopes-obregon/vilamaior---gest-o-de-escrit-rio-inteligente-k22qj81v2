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
  BookOpen,
  Search,
  Edit2,
  Trash2,
  GraduationCap,
  HelpCircle,
  FileText,
  Tag,
  CheckCircle2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/hooks/use-toast'
import { oVilaAgentService, type AgentConversation } from '@/services/agent'
import { api } from '@/services/api'
import type { DisplayMessage } from '@/lib/skipAi'
import {
  extractVilaReport,
  cleanMessageContent,
  printVilaReport,
  type VilaReportData,
} from '@/lib/vila-report'

const SUGGESTIONS = [
  {
    icon: HelpCircle,
    label: 'Consultoria MEI e Regras',
    prompt:
      'Quais são os limites atuais de faturamento do MEI, regras de emissão de NFS-e e o valor das guias DAS mensais?',
  },
  {
    icon: RefreshCw,
    label: 'Desenquadramento MEI para ME',
    prompt:
      'Como funciona o desenquadramento do MEI quando ultrapassa o limite de faturamento e quais os passos para virar ME?',
  },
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
    icon: Tractor,
    label: 'Produtor Rural e Fazendas',
    prompt:
      'Por onde começo o atendimento, cadastro e documentos necessários para fazer o contrato de prestação de serviço de um produtor rural / fazenda?',
  },
  {
    icon: Truck,
    label: 'Transportadora de Cargas',
    prompt:
      'O que uma empresa transportadora precisa apresentar para contratar o escritório contábil e quais exigências burocráticas (ANTT, CTe, sindicatos) devemos mapear?',
  },
]

export default function AssistenteVila() {
  const { user } = useAuth()
  const { toast } = useToast()

  const [activeTab, setActiveTab] = useState<'chat' | 'knowledge'>('chat')

  // Estado do Chat
  const [messages, setMessages] = useState<DisplayMessage[]>([])
  const [input, setInput] = useState('')
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<AgentConversation[]>([])
  const [loading, setLoading] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [activeToolName, setActiveToolName] = useState<string | null>(null)
  const [printingMessageId, setPrintingMessageId] = useState<string | null>(null)

  // Estado da Base de Conhecimento
  const [kbItems, setKbItems] = useState<any[]>([])
  const [kbLoading, setKbLoading] = useState(false)
  const [kbFilterCategory, setKbFilterCategory] = useState<string>('todas')
  const [kbSearch, setKbSearch] = useState<string>('')
  const [kbDialogOpen, setKbDialogOpen] = useState(false)
  const [editingKbItem, setEditingKbItem] = useState<any | null>(null)
  const [kbForm, setKbForm] = useState({
    title: '',
    content: '',
    category: 'geral',
    tags: '',
  })

  // Diálogo para Ensinar Ô Vila diretamente
  const [teachDialogOpen, setTeachDialogOpen] = useState(false)
  const [teachPrompt, setTeachPrompt] = useState('')
  const [teachCategory, setTeachCategory] = useState('geral')

  const abortControllerRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const isManager = ['admin', 'contador', 'employee', 'staff'].includes(user?.role || '')

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    if (activeTab === 'chat') {
      scrollToBottom()
    }
  }, [messages, activeToolName, scrollToBottom, activeTab])

  const loadConversations = useCallback(async () => {
    try {
      const list = await oVilaAgentService.listConversations(20)
      setConversations(list)
    } catch {
      // Silencioso
    }
  }, [])

  const loadKnowledgeBase = useCallback(async () => {
    try {
      setKbLoading(true)
      const data = await api.getKB({
        category: kbFilterCategory,
        search: kbSearch,
      })
      setKbItems(data)
    } catch (err: any) {
      toast({
        title: 'Erro ao carregar base de conhecimento',
        description: err.message || 'Falha ao buscar registros.',
        variant: 'destructive',
      })
    } finally {
      setKbLoading(false)
    }
  }, [kbFilterCategory, kbSearch, toast])

  useEffect(() => {
    loadConversations()
  }, [loadConversations])

  useEffect(() => {
    if (activeTab === 'knowledge') {
      loadKnowledgeBase()
    }
  }, [activeTab, loadKnowledgeBase])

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
            knowledge_base: 'Pesquisando na Base de Conhecimento...',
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

  // Ações de Gestão de Conhecimento
  const openNewKbDialog = () => {
    setEditingKbItem(null)
    setKbForm({
      title: '',
      content: '',
      category: 'geral',
      tags: '',
    })
    setKbDialogOpen(true)
  }

  const openEditKbDialog = (item: any) => {
    setEditingKbItem(item)
    setKbForm({
      title: item.title || '',
      content: item.content || '',
      category: item.category || 'geral',
      tags: item.tags || '',
    })
    setKbDialogOpen(true)
  }

  const handleSaveKb = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!kbForm.title.trim() || !kbForm.content.trim()) {
      toast({
        title: 'Campos obrigatórios',
        description: 'Preencha título e conteúdo.',
        variant: 'destructive',
      })
      return
    }

    try {
      if (editingKbItem) {
        await api.updateKB(editingKbItem.id, kbForm)
        toast({
          title: 'Artigo atualizado',
          description: 'A Base de Conhecimento foi atualizada e re-indexada para o Ô Vila!.',
        })
      } else {
        await api.createKB(kbForm)
        toast({
          title: 'Conhecimento incorporado',
          description: 'Novo artigo adicionado à Base de Conhecimento do Ô Vila!.',
        })
      }
      setKbDialogOpen(false)
      loadKnowledgeBase()
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar',
        description: err.message || 'Falha ao salvar na base de conhecimento.',
        variant: 'destructive',
      })
    }
  }

  const handleDeleteKb = async (id: string, title: string) => {
    if (!confirm(`Deseja realmente remover o artigo "${title}" da base de conhecimento?`)) return
    try {
      await api.deleteKB(id)
      toast({
        title: 'Artigo removido',
        description: 'O registro foi excluído da Base de Conhecimento.',
      })
      loadKnowledgeBase()
    } catch (err: any) {
      toast({
        title: 'Erro ao excluir',
        description: err.message || 'Falha ao remover registro.',
        variant: 'destructive',
      })
    }
  }

  // Ensinar via diálogo rápido com comando "aprenda:"
  const handleQuickTeach = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!teachPrompt.trim()) return

    const fullInstruction = `aprenda: ${teachPrompt.trim()}`
    setTeachDialogOpen(false)
    setTeachPrompt('')
    setActiveTab('chat')
    await handleSend(fullInstruction)
  }

  const getCategoryBadgeClass = (category?: string) => {
    switch (category) {
      case 'mei':
        return 'bg-purple-100 text-purple-800 border-purple-200'
      case 'rural':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200'
      case 'transporte':
        return 'bg-blue-100 text-blue-800 border-blue-200'
      case 'honorarios':
        return 'bg-amber-100 text-amber-800 border-amber-200'
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200'
    }
  }

  return (
    <div className="flex h-[calc(100vh-6.5rem)] -m-4 md:-m-8 bg-slate-100 overflow-hidden">
      {/* Sidebar de Histórico de Conversas (visível na aba chat) */}
      {activeTab === 'chat' && (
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
      )}

      {/* Conteúdo Central */}
      <div className="flex-1 flex flex-col bg-slate-50 min-w-0">
        {/* Top Header com Seletor de Abas (Conversa vs Conhecimento) */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-700 to-teal-500 text-white flex items-center justify-center shadow-sm font-bold text-lg shrink-0">
              Ô
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-slate-900 truncate text-base">Ô Vila!</h1>
                <Badge className="bg-teal-100 text-teal-800 border-teal-200 text-[10px] hover:bg-teal-100 hidden sm:inline-flex">
                  Secretário Virtual & Especialista MEI / Agro / Frota
                </Badge>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Vilamaior Organização Contábil & Assessoria Contábil LT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Abas Integradas: Chat e Base de Conhecimento */}
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as 'chat' | 'knowledge')}
              className="w-auto"
            >
              <TabsList className="bg-slate-100 p-1 h-9">
                <TabsTrigger
                  value="chat"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Conversa</span>
                </TabsTrigger>
                <TabsTrigger
                  value="knowledge"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Base de Conhecimento</span>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {/* Ações contextuais de acordo com a aba */}
            {activeTab === 'chat' ? (
              <>
                {isManager && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTeachDialogOpen(true)}
                    className="text-xs text-teal-700 border-teal-200 hover:bg-teal-50 gap-1.5 h-8 hidden md:flex"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Ensinar Ô Vila</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={startNewConversation}
                  className="text-xs lg:hidden gap-1.5 h-8"
                >
                  <Plus className="w-3.5 h-3.5" /> Nova
                </Button>
              </>
            ) : (
              isManager && (
                <Button
                  size="sm"
                  onClick={openNewKbDialog}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Novo Artigo</span>
                </Button>
              )
            )}
          </div>
        </header>

        {/* ===================== ABA 1: CHAT DO AGENTE Ô VILA! ===================== */}
        {activeTab === 'chat' && (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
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
                      {/* Hero do Agente Unificado */}
                      <div className="text-center max-w-xl mx-auto space-y-3">
                        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-teal-50 border border-teal-100 text-teal-600 mb-1 shadow-sm">
                          <Sparkles className="w-8 h-8" />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-900">
                          Olá! Sou o agente nativo Ô Vila!
                        </h2>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          Seu secretário virtual e especialista completo da{' '}
                          <span className="font-medium text-slate-800">
                            Vilamaior Organização Contábil
                          </span>
                          . Incorporo todas as orientações sobre{' '}
                          <strong className="text-teal-700 font-semibold">MEI e ME</strong>, regras
                          de agronegócio e transportadoras, finanças e a nossa{' '}
                          <strong className="text-teal-700 font-semibold">
                            Base de Conhecimento viva
                          </strong>
                          . Você pode me perguntar ou me ensinar novas instruções a qualquer
                          momento.
                        </p>
                        {isManager && (
                          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-teal-50 border border-teal-200 rounded-full text-xs text-teal-800">
                            <GraduationCap className="w-4 h-4 text-teal-600 shrink-0" />
                            <span>
                              <strong>Dica do Gestor:</strong> Comece com &quot;aprenda:&quot; para
                              salvar novas regras na Base de Conhecimento!
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Sugestões rápidas */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-w-4xl mx-auto">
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

                                {/* Bloco de Relatório Imprimível se detectado */}
                                {!isUser &&
                                  (() => {
                                    const report = extractVilaReport(msg.content)
                                    if (!report) return null

                                    const isPrinting =
                                      printingMessageId === (msg.id || String(index))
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
                                                {report.period
                                                  ? `Período: ${report.period} • `
                                                  : ''}
                                                {report.rows.length}{' '}
                                                {report.rows.length === 1
                                                  ? 'registro'
                                                  : 'registros'}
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
                                <span>
                                  Ô Vila! está consultando a base e formulando a resposta...
                                </span>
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
                    placeholder="Pergunte ao Ô Vila! sobre MEI, finanças, produtores rurais, ou ensine com 'aprenda: ...'"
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
                <span>
                  Pressione Enter para enviar, Shift+Enter para quebra de linha. Inicie com{' '}
                  <code className="text-teal-700 bg-teal-50 px-1 rounded">aprenda:</code> para
                  gravar na Base.
                </span>
                <span className="hidden sm:inline">
                  Vilamaior Organização Contábil & Assessoria
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ===================== ABA 2: BASE DE CONHECIMENTO INCORPORADA ===================== */}
        {activeTab === 'knowledge' && (
          <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
            {/* Header explicativo da Base de Conhecimento */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-teal-600" />
                  Base de Conhecimento do Ô Vila!
                </h2>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                  Todo o conhecimento técnico do escritório (MEI, regras tributárias, procedimentos
                  internos, parâmetros rurais e de frete). O agente Ô Vila! consulta esses registros
                  em tempo real para responder clientes e apoiar a gestão.
                </p>
              </div>

              {/* Botão de Ensinar / Adicionar */}
              {isManager && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTeachDialogOpen(true)}
                    className="text-xs border-teal-200 text-teal-700 hover:bg-teal-50 gap-1.5"
                  >
                    <GraduationCap className="w-4 h-4" />
                    Ensinar na Conversa
                  </Button>
                  <Button
                    size="sm"
                    onClick={openNewKbDialog}
                    className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    Adicionar Artigo
                  </Button>
                </div>
              )}
            </div>

            {/* Filtros e Busca */}
            <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  value={kbSearch}
                  onChange={(e) => setKbSearch(e.target.value)}
                  placeholder="Pesquisar por título, tags ou conteúdo..."
                  className="pl-9 text-xs h-9"
                />
              </div>

              <div className="w-full sm:w-48">
                <Select value={kbFilterCategory} onValueChange={(val) => setKbFilterCategory(val)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Categoria" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas as categorias</SelectItem>
                    <SelectItem value="mei">MEI & Microempresa</SelectItem>
                    <SelectItem value="rural">Agronegócio & Rural</SelectItem>
                    <SelectItem value="transporte">Transporte & Cargas</SelectItem>
                    <SelectItem value="honorarios">Honorários & Contratos</SelectItem>
                    <SelectItem value="geral">Geral / Escritório</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Listagem de Artigos de Conhecimento */}
            {kbLoading ? (
              <div className="flex items-center justify-center py-20 text-slate-400 gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
                <span className="text-sm">Carregando artigos de conhecimento...</span>
              </div>
            ) : kbItems.length === 0 ? (
              <div className="text-center py-16 bg-white border border-dashed border-slate-300 rounded-xl space-y-3">
                <BookOpen className="w-10 h-10 text-slate-300 mx-auto" />
                <h3 className="text-sm font-semibold text-slate-700">Nenhum artigo encontrado</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Adicione artigos para alimentar o conhecimento do Ô Vila! ou limpe os filtros de
                  pesquisa.
                </p>
                {isManager && (
                  <Button
                    size="sm"
                    onClick={openNewKbDialog}
                    className="bg-teal-600 hover:bg-teal-700 text-white text-xs mt-2"
                  >
                    + Criar primeiro artigo
                  </Button>
                )}
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {kbItems.map((item) => {
                  const category = item.category || 'geral'
                  return (
                    <Card
                      key={item.id}
                      className="border-slate-200 shadow-sm hover:shadow-md transition-shadow bg-white flex flex-col justify-between"
                    >
                      <CardHeader className="p-4 pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <Badge
                              variant="outline"
                              className={`text-[10px] uppercase font-semibold tracking-wider ${getCategoryBadgeClass(
                                category,
                              )}`}
                            >
                              {category}
                            </Badge>
                            <CardTitle className="text-sm font-bold text-slate-900 leading-snug">
                              {item.title}
                            </CardTitle>
                          </div>

                          {isManager && (
                            <div className="flex items-center gap-1 shrink-0">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-slate-500 hover:text-teal-700 hover:bg-teal-50"
                                onClick={() => openEditKbDialog(item)}
                                title="Editar artigo"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-slate-500 hover:text-red-700 hover:bg-red-50"
                                onClick={() => handleDeleteKb(item.id, item.title)}
                                title="Excluir artigo"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          )}
                        </div>
                      </CardHeader>

                      <CardContent className="p-4 pt-2 space-y-3">
                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap line-clamp-4">
                          {item.content}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                          {item.tags ? (
                            <div className="flex items-center gap-1 text-[10px] text-slate-500">
                              <Tag className="w-3 h-3 text-slate-400" />
                              <span>{item.tags}</span>
                            </div>
                          ) : (
                            <span />
                          )}
                          <span>
                            Atualizado em:{' '}
                            {new Date(item.updated || item.created).toLocaleDateString('pt-BR')}
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* DIÁLOGO: CRIAR / EDITAR ARTIGO DA BASE DE CONHECIMENTO */}
      <Dialog open={kbDialogOpen} onOpenChange={setKbDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingKbItem ? 'Editar Artigo de Conhecimento' : 'Novo Artigo de Conhecimento'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveKb} className="space-y-4 pt-2">
            <div>
              <Label className="text-xs font-semibold">Título do Artigo</Label>
              <Input
                required
                value={kbForm.title}
                onChange={(e) => setKbForm({ ...kbForm, title: e.target.value })}
                placeholder="Ex.: MEI: Regras de Desenquadramento e Honorários"
                className="mt-1"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold">Categoria</Label>
                <Select
                  value={kbForm.category}
                  onValueChange={(val) => setKbForm({ ...kbForm, category: val })}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mei">MEI & Microempresa</SelectItem>
                    <SelectItem value="rural">Agronegócio & Rural</SelectItem>
                    <SelectItem value="transporte">Transporte & Cargas</SelectItem>
                    <SelectItem value="honorarios">Honorários & Contratos</SelectItem>
                    <SelectItem value="geral">Geral / Escritório</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold">Tags (separadas por vírgula)</Label>
                <Input
                  value={kbForm.tags}
                  onChange={(e) => setKbForm({ ...kbForm, tags: e.target.value })}
                  placeholder="ex: mei, honorarios, limite"
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold">Conteúdo e Orientações Técnicas</Label>
              <Textarea
                required
                rows={6}
                value={kbForm.content}
                onChange={(e) => setKbForm({ ...kbForm, content: e.target.value })}
                placeholder="Descreva as instruções, regras de valores, leis, procedimentos e prazos que o Ô Vila! deve saber..."
                className="mt-1 text-xs"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Ao salvar, o agente aprenderá automaticamente esse conteúdo para uso imediato em
                respostas futuras.
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setKbDialogOpen(false)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white text-xs">
                {editingKbItem ? 'Atualizar Artigo' : 'Salvar e Incorporar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIÁLOGO: ENSINAR O AGENTE DIRETAMENTE NA CONVERSA */}
      <Dialog open={teachDialogOpen} onOpenChange={setTeachDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <GraduationCap className="w-5 h-5 text-teal-600" />
              Ensinar o Ô Vila! na Conversa
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleQuickTeach} className="space-y-4 pt-2">
            <p className="text-xs text-slate-600">
              Digite a instrução que você quer que o agente memorize. O sistema registrará na Base
              de Conhecimento e o Ô Vila! confirmará na conversa.
            </p>

            <div>
              <Label className="text-xs font-semibold">O que o Ô Vila! deve aprender?</Label>
              <Textarea
                required
                rows={4}
                value={teachPrompt}
                onChange={(e) => setTeachPrompt(e.target.value)}
                placeholder="Ex.: Nosso honorário padrão para abertura de empresa de transporte é R$ 850,00 e o prazo médio na Junta Comercial é de 3 dias úteis."
                className="mt-1 text-xs"
              />
            </div>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-[11px] text-slate-500 space-y-1">
              <p className="font-semibold text-slate-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                Como funciona o comando de aprendizado:
              </p>
              <p>
                Você também pode digitar diretamente no chat a qualquer momento:{' '}
                <code className="text-teal-700 font-medium">aprenda: [sua instrução]</code> ou{' '}
                <code className="text-teal-700 font-medium">
                  gravar conhecimento: [sua instrução]
                </code>
                .
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTeachDialogOpen(false)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white text-xs">
                Enviar Ensinamento
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
