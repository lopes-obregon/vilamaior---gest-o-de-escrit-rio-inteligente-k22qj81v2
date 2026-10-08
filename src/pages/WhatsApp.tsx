import { useEffect, useState, useMemo, useRef, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  MessageSquare,
  Search,
  Send,
  Phone,
  User,
  UserPlus,
  Bot,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  Clock,
  Sparkles,
  Flame,
  CheckCircle2,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { api } from '@/services/api'
import pb from '@/lib/pocketbase/client'
import { formatBRDateTime } from '@/lib/date-utils'
import { useRealtime } from '@/hooks/use-realtime'
import { useAuth } from '@/hooks/use-auth'

export interface WhatsAppMessageRecord {
  id: string
  client_id?: string
  phone: string
  contact_name?: string
  direction: 'inbound' | 'outbound'
  content: string
  classification?: 'cliente_atual' | 'lead_qualificado' | 'lead_inativo' | 'desconhecido'
  priority?: 'baixa' | 'media' | 'alta'
  status?: string
  meta?: any
  created: string
  expand?: {
    client_id?: {
      id: string
      name: string
      email?: string
      phone?: string
      tax_id?: string
      corporate_name?: string
    }
  }
}

export interface ConversationThread {
  phone: string
  contact_name: string
  client_id?: string
  classification: 'cliente_atual' | 'lead_qualificado' | 'lead_inativo' | 'desconhecido'
  priority: 'baixa' | 'media' | 'alta'
  last_message: string
  last_message_at: string
  last_direction: 'inbound' | 'outbound'
  unread_count: number
  messages: WhatsAppMessageRecord[]
  client?: any
}

export default function WhatsAppPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin' || user?.role === 'contador'

  // Mensagens e estado de carregamento
  const [messages, setMessages] = useState<WhatsAppMessageRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState<'all' | 'clients' | 'unregistered'>('all')
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null)

  // Resposta rápida
  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendInlineError, setSendInlineError] = useState<string | null>(null)

  // Toggle do Agente Ô Vila!
  const [waConfig, setWaConfig] = useState<any | null>(null)
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(false)
  const [togglingAutoReply, setTogglingAutoReply] = useState(false)

  // Modal rápido de cadastro como cliente
  const [quickClientModalOpen, setQuickClientModalOpen] = useState(false)
  const [quickClientPhone, setQuickClientPhone] = useState('')
  const [quickClientName, setQuickClientName] = useState('')
  const [quickClientEmail, setQuickClientEmail] = useState('')
  const [quickClientTaxId, setQuickClientTaxId] = useState('')
  const [creatingClient, setCreatingClient] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement | null>(null)

  // Carregar dados de mensagens e configuração
  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const [msgsRes, cfgRes] = await Promise.allSettled([
        api.getAllWhatsAppMessages(300),
        api.getWhatsAppConfig(),
      ])

      if (msgsRes.status === 'fulfilled' && msgsRes.value) {
        setMessages((msgsRes.value.items as any) || [])
      }

      if (cfgRes.status === 'fulfilled' && Array.isArray(cfgRes.value) && cfgRes.value.length > 0) {
        const cfg = cfgRes.value[0]
        setWaConfig(cfg)
        setAutoReplyEnabled(Boolean(cfg.auto_reply_enabled))
      }
    } catch (err) {
      console.error('Erro ao carregar mensagens:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Realtime para novas mensagens do WhatsApp
  useRealtime('whatsapp_messages', () => {
    api
      .getAllWhatsAppMessages(300)
      .then((res) => {
        setMessages((res?.items as any) || [])
      })
      .catch(() => {})
  })

  // Agrupar mensagens em conversas (threads) por número
  const threads = useMemo(() => {
    const map = new Map<string, ConversationThread>()

    // Iterar pelas mensagens ordenadas
    for (const msg of messages) {
      const rawPhone = (msg.phone || '').replace(/\D/g, '') || 'sem_numero'
      const key = rawPhone

      if (!map.has(key)) {
        const isClient = msg.classification === 'cliente_atual' || Boolean(msg.client_id)
        const classification = isClient ? 'cliente_atual' : msg.classification || 'desconhecido'

        map.set(key, {
          phone: msg.phone,
          contact_name:
            msg.expand?.client_id?.name ||
            msg.contact_name ||
            (rawPhone !== 'sem_numero' ? rawPhone : 'Contato'),
          client_id: msg.client_id || msg.expand?.client_id?.id,
          classification: classification,
          priority: msg.priority || 'baixa',
          last_message: msg.content || '',
          last_message_at: msg.created,
          last_direction: msg.direction,
          unread_count: msg.direction === 'inbound' && msg.status === 'recebida' ? 1 : 0,
          messages: [msg],
          client: msg.expand?.client_id,
        })
      } else {
        const thread = map.get(key)!
        thread.messages.push(msg)
        // Se a mensagem for mais recente, atualiza o resumo
        if (new Date(msg.created) > new Date(thread.last_message_at)) {
          thread.last_message = msg.content || ''
          thread.last_message_at = msg.created
          thread.last_direction = msg.direction
        }
        if (msg.expand?.client_id) {
          thread.client = msg.expand.client_id
          thread.client_id = msg.expand.client_id.id
          thread.contact_name = msg.expand.client_id.name
          thread.classification = 'cliente_atual'
        }
        if (msg.priority === 'alta') {
          thread.priority = 'alta'
        }
        if (msg.direction === 'inbound' && msg.status === 'recebida') {
          thread.unread_count++
        }
      }
    }

    // Ordenar as conversas: mais recente primeiro
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime(),
    )
  }, [messages])

  // Filtrar threads
  const filteredThreads = useMemo(() => {
    return threads.filter((t) => {
      // Filtro de tipo
      if (filterType === 'clients') {
        if (t.classification !== 'cliente_atual' && !t.client_id) return false
      } else if (filterType === 'unregistered') {
        if (t.classification === 'cliente_atual' || t.client_id) return false
      }

      // Filtro de busca por nome ou telefone
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase()
        const matchName = t.contact_name?.toLowerCase().includes(q)
        const matchPhone = t.phone?.includes(q)
        const matchContent = t.last_message?.toLowerCase().includes(q)
        return matchName || matchPhone || matchContent
      }

      return true
    })
  }, [threads, filterType, searchTerm])

  // Selecionar conversa ativa
  const activeThread = useMemo(() => {
    if (!selectedPhone) {
      return filteredThreads[0] || null
    }
    return threads.find((t) => t.phone === selectedPhone) || filteredThreads[0] || null
  }, [threads, filteredThreads, selectedPhone])

  // Mensagens da conversa ativa ordenadas cronologicamente (da mais antiga para a mais recente)
  const activeMessages = useMemo(() => {
    if (!activeThread) return []
    return [...activeThread.messages].sort(
      (a, b) => new Date(a.created).getTime() - new Date(b.created).getTime(),
    )
  }, [activeThread])

  // Scroll automático para o final da conversa
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [activeMessages])

  // Toggle do Atendimento Automático
  const handleToggleAutoReply = async (checked: boolean) => {
    setTogglingAutoReply(true)
    try {
      if (waConfig?.id) {
        await api.updateWhatsAppConfig(waConfig.id, { auto_reply_enabled: checked })
        setAutoReplyEnabled(checked)
        setWaConfig({ ...waConfig, auto_reply_enabled: checked })
        toast.success(
          checked
            ? 'Atendimento automático do Ô Vila! LIGADO no WhatsApp.'
            : 'Atendimento automático DESLIGADO. Apenas resposta manual na Caixa de Entrada.',
        )
      } else {
        const created = await api.createWhatsAppConfig({
          provider: 'none',
          auto_reply_enabled: checked,
          is_active: true,
        })
        setWaConfig(created)
        setAutoReplyEnabled(checked)
        toast.success('Configuração criada e atendimento automático atualizado.')
      }
    } catch (err: any) {
      toast.error(err?.message || 'Falha ao alterar atendimento automático.')
    } finally {
      setTogglingAutoReply(false)
    }
  }

  // Envio de resposta rápida direto pela tela
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!replyText.trim() || !activeThread) return

    setSending(true)
    setSendInlineError(null)

    try {
      const payload: {
        client_id?: string
        phone?: string
        content: string
        contact_name?: string
      } = {
        content: replyText.trim(),
        phone: activeThread.phone,
        contact_name: activeThread.contact_name,
      }
      if (activeThread.client_id) {
        payload.client_id = activeThread.client_id
      }

      await api.sendWhatsAppDirect(payload)
      setReplyText('')
      toast.success('Mensagem enviada com sucesso!')
      // Recarregar mensagens
      const res = await api.getAllWhatsAppMessages(300)
      setMessages((res?.items as any) || [])
    } catch (err: any) {
      console.error('Erro no disparo:', err)
      const msg = err?.data?.message || err?.message || 'Falha ao enviar resposta via WhatsApp.'
      setSendInlineError(msg)
    } finally {
      setSending(false)
    }
  }

  // Abrir modal de cadastro rápido para contato não cadastrado
  const handleOpenQuickClient = (thread: ConversationThread) => {
    setQuickClientPhone(thread.phone || '')
    setQuickClientName(thread.contact_name !== thread.phone ? thread.contact_name : '')
    setQuickClientEmail('')
    setQuickClientTaxId('')
    setQuickClientModalOpen(true)
  }

  // Salvar novo cliente e vincular conversa
  const handleSaveQuickClient = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!quickClientName.trim()) {
      toast.warning('Informe o nome ou razão social do cliente.')
      return
    }

    setCreatingClient(true)
    try {
      // 1. Criar cliente na coleção users
      const cleanDigits = (quickClientPhone || '').replace(/\D/g, '')
      const email =
        quickClientEmail.trim() ||
        `contato_${cleanDigits || Date.now()}@vilamaiorcontabilidade.com.br`

      const newRecord = await pb.collection('users').create({
        name: quickClientName.trim(),
        email: email,
        phone: quickClientPhone.trim(),
        tax_id: quickClientTaxId.trim(),
        role: 'client',
        status: 'active',
        password: 'VilaTemp#' + Math.random().toString(36).slice(2, 8),
        passwordConfirm: 'VilaTemp#' + Math.random().toString(36).slice(2, 8),
      })

      // 2. Atualizar todas as mensagens deste número com o novo client_id e classificação = cliente_atual
      const msgsToUpdate = messages.filter(
        (m) => (m.phone || '').replace(/\D/g, '') === cleanDigits,
      )
      await Promise.allSettled(
        msgsToUpdate.map((m) =>
          pb.collection('whatsapp_messages').update(m.id, {
            client_id: newRecord.id,
            classification: 'cliente_atual',
            contact_name: quickClientName.trim(),
          }),
        ),
      )

      toast.success(`Cliente ${quickClientName} cadastrado e vinculado com sucesso!`)
      setQuickClientModalOpen(false)
      loadData()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao cadastrar cliente.')
    } finally {
      setCreatingClient(false)
    }
  }

  return (
    <div className="space-y-4 max-w-7xl mx-auto h-[calc(100vh-8.5rem)] flex flex-col">
      {/* Barra superior de cabeçalho e Toggle do Agente */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-600 text-white rounded-xl shadow-xs">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                Caixa de Entrada WhatsApp
              </h1>
              <Badge
                variant="outline"
                className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-semibold"
              >
                Ô Vila! Atendimento
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Central de conversas, triagem de clientes e respostas com inteligência artificial.
            </p>
          </div>
        </div>

        {/* Toggle de Atendimento Automático com Agente Ô Vila! */}
        <div className="flex flex-wrap items-center gap-3 bg-slate-50 border border-slate-200/80 rounded-lg p-2.5">
          <div className="flex items-center gap-2">
            <Bot
              className={`w-4 h-4 ${autoReplyEnabled ? 'text-emerald-600 animate-pulse' : 'text-slate-400'}`}
            />
            <div className="text-left">
              <span className="text-xs font-bold text-slate-900 block leading-none">
                Atendimento Automático (Ô Vila!)
              </span>
              <span className="text-[10px] text-slate-500">
                {autoReplyEnabled ? 'Respostas ativas por IA' : 'Somente atendimento humano'}
              </span>
            </div>
          </div>
          <Switch
            checked={autoReplyEnabled}
            onCheckedChange={handleToggleAutoReply}
            disabled={togglingAutoReply}
          />
          <div className="h-6 w-px bg-slate-200 hidden sm:block" />
          <Link to="/integracoes?tab=whatsapp">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-8 gap-1 border-slate-300 text-slate-700 hover:text-blue-900"
            >
              Configurações
              <ExternalLink className="w-3 h-3" />
            </Button>
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={loadData}
            disabled={loading}
            className="text-xs h-8 px-2 text-slate-600"
            title="Atualizar conversas"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Grid Principal: Lista de Conversas (Esquerda) + Chat da Conversa Ativa (Direita) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1 min-h-0 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        {/* Coluna Esquerda: Lista de Conversas (4 colunas) */}
        <div className="md:col-span-5 lg:col-span-4 border-r border-slate-200 flex flex-col h-full bg-slate-50/40">
          {/* Barra de Busca e Filtros */}
          <div className="p-3 border-b border-slate-200 space-y-2.5 bg-white">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <Input
                placeholder="Buscar conversa ou telefone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 text-xs h-8 bg-slate-50"
              />
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant={filterType === 'all' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFilterType('all')}
                className={`text-[11px] h-7 px-2.5 rounded-md ${
                  filterType === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Todas ({threads.length})
              </Button>
              <Button
                variant={filterType === 'clients' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFilterType('clients')}
                className={`text-[11px] h-7 px-2.5 rounded-md ${
                  filterType === 'clients'
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Clientes
              </Button>
              <Button
                variant={filterType === 'unregistered' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFilterType('unregistered')}
                className={`text-[11px] h-7 px-2.5 rounded-md ${
                  filterType === 'unregistered'
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Não Cadastrados
              </Button>
            </div>
          </div>

          {/* Lista de Threads */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {loading && threads.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">Carregando conversas...</div>
            ) : filteredThreads.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 space-y-1">
                <MessageSquare className="w-8 h-8 mx-auto text-slate-300 mb-1" />
                <p className="font-semibold text-slate-600">Nenhuma conversa encontrada</p>
                <p className="text-[11px] text-slate-400">
                  {searchTerm
                    ? 'Nenhum resultado para a busca.'
                    : 'Mensagens recebidas pelo webhook aparecerão aqui.'}
                </p>
              </div>
            ) : (
              filteredThreads.map((thread) => {
                const isSelected = activeThread?.phone === thread.phone
                const isClient =
                  thread.classification === 'cliente_atual' || Boolean(thread.client_id)
                const isUrgent = thread.priority === 'alta'

                return (
                  <div
                    key={thread.phone}
                    onClick={() => {
                      setSelectedPhone(thread.phone)
                      setSendInlineError(null)
                    }}
                    className={`p-3 cursor-pointer transition-colors relative border-l-4 ${
                      isSelected
                        ? 'bg-blue-50/70 border-l-blue-600'
                        : isUrgent
                          ? 'border-l-rose-500 hover:bg-slate-100/70'
                          : isClient
                            ? 'border-l-emerald-500 hover:bg-slate-100/70'
                            : 'border-l-amber-500 hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-xs text-slate-900 truncate">
                            {thread.contact_name}
                          </span>
                          {/* BADGES REQUISITADOS: VERDE CLIENTE / ÂMBAR NÃO CADASTRADO */}
                          {isClient ? (
                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100 text-[10px] px-1.5 py-0 h-4 font-semibold">
                              Cliente
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100 text-[10px] px-1.5 py-0 h-4 font-semibold">
                              Não Cadastrado
                            </Badge>
                          )}
                          {isUrgent && (
                            <Badge className="bg-rose-100 text-rose-800 border-rose-200 text-[9px] px-1 py-0 h-4 font-bold flex items-center gap-0.5">
                              <Flame className="w-2.5 h-2.5 text-rose-600" /> Urgente
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                          {thread.phone}
                        </p>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0 whitespace-nowrap">
                        {formatBRDateTime(thread.last_message_at, { fallback: '-' }).slice(11, 16)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 truncate mt-1.5 flex items-center gap-1">
                      {thread.last_direction === 'inbound' ? (
                        <ArrowDownLeft className="w-3 h-3 text-blue-600 shrink-0" />
                      ) : (
                        <ArrowUpRight className="w-3 h-3 text-emerald-600 shrink-0" />
                      )}
                      <span className="truncate">{thread.last_message}</span>
                    </p>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Coluna Direita: Conversa Ativa e Caixa de Resposta (8 colunas) */}
        <div className="md:col-span-7 lg:col-span-8 flex flex-col h-full bg-slate-50/20">
          {activeThread ? (
            <>
              {/* Header da Conversa */}
              <div className="p-3.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs ${
                      activeThread.classification === 'cliente_atual'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {activeThread.contact_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900 truncate">
                        {activeThread.contact_name}
                      </h2>
                      {activeThread.classification === 'cliente_atual' ? (
                        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px] font-semibold">
                          Cliente
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px] font-semibold">
                          Não Cadastrado
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                      <span>{activeThread.phone}</span>
                      {activeThread.client?.tax_id && (
                        <span>• CPF/CNPJ: {activeThread.client.tax_id}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Ações da conversa */}
                <div className="flex items-center gap-2">
                  {/* Botão Cadastrar como Cliente quando não cadastrado */}
                  {activeThread.classification !== 'cliente_atual' && !activeThread.client_id && (
                    <Button
                      size="sm"
                      onClick={() => handleOpenQuickClient(activeThread)}
                      className="bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1.5 h-8 shadow-xs"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Cadastrar como Cliente
                    </Button>
                  )}
                  {activeThread.client_id && (
                    <Link to="/usuarios">
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-xs h-8 gap-1 border-slate-300"
                      >
                        <User className="w-3.5 h-3.5" />
                        Ver Cadastro
                      </Button>
                    </Link>
                  )}
                </div>
              </div>

              {/* Alerta de erro inline (nunca derruba a página) */}
              {sendInlineError && (
                <div className="mx-4 mt-3 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      <strong>Erro ao enviar mensagem:</strong> {sendInlineError}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSendInlineError(null)}
                    className="h-6 px-1.5 text-xs text-rose-700 hover:bg-rose-100"
                  >
                    Fechar
                  </Button>
                </div>
              )}

              {/* Área de Mensagens (Thread) */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {activeMessages.map((msg) => {
                  const isInbound = msg.direction === 'inbound'
                  const isAiReply = Boolean(msg.meta?.auto_reply)

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isInbound ? 'items-start' : 'items-end'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs shadow-2xs space-y-1 ${
                          isInbound
                            ? 'bg-white text-slate-900 border border-slate-200/80 rounded-tl-xs'
                            : isAiReply
                              ? 'bg-teal-700 text-white rounded-tr-xs'
                              : 'bg-blue-900 text-white rounded-tr-xs'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] opacity-80 mb-0.5">
                          <span className="font-semibold flex items-center gap-1">
                            {isInbound ? (
                              msg.contact_name || activeThread.contact_name
                            ) : isAiReply ? (
                              <>
                                <Bot className="w-3 h-3" /> Ô Vila! (IA Automática)
                              </>
                            ) : (
                              'Equipe Ô Vila!'
                            )}
                          </span>
                          <span>
                            {formatBRDateTime(msg.created, { fallback: '-' }).slice(11, 16)}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed text-[12px]">
                          {msg.content}
                        </p>
                      </div>
                    </div>
                  )
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Caixa de Entrada de Resposta */}
              <div className="p-3 bg-white border-t border-slate-200 shrink-0">
                <form onSubmit={handleSendMessage} className="space-y-2">
                  <Textarea
                    placeholder={`Responder para ${activeThread.contact_name}...`}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    rows={2}
                    className="text-xs resize-none bg-slate-50 border-slate-200 focus-visible:ring-1 focus-visible:ring-slate-900"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        handleSendMessage(e)
                      }
                    }}
                  />
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] text-slate-400">
                      Pressione <kbd className="font-mono bg-slate-100 px-1 rounded">Enter</kbd>{' '}
                      para enviar ou{' '}
                      <kbd className="font-mono bg-slate-100 px-1 rounded">Shift+Enter</kbd> para
                      quebra de linha.
                    </p>
                    <Button
                      type="submit"
                      disabled={sending || !replyText.trim()}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 h-8 px-4 font-semibold shadow-xs"
                    >
                      {sending ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      {sending ? 'Enviando...' : 'Enviar Resposta'}
                    </Button>
                  </div>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
              <MessageSquare className="w-12 h-12 text-slate-300 mb-2" />
              <p className="font-semibold text-slate-600">Nenhuma conversa selecionada</p>
              <p className="text-xs text-slate-400 mt-1 max-w-sm">
                Selecione uma conversa na barra lateral para visualizar o histórico e responder via
                WhatsApp.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Modal Rápido de Cadastro como Cliente */}
      <Dialog open={quickClientModalOpen} onOpenChange={setQuickClientModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-900 text-base">
              <UserPlus className="w-5 h-5 text-amber-600" />
              Cadastrar Contato como Cliente
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Cria o cadastro do cliente e vincula automaticamente o número de WhatsApp a ele.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveQuickClient} className="space-y-3.5 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Nome Completo / Razão Social *</Label>
              <Input
                value={quickClientName}
                onChange={(e) => setQuickClientName(e.target.value)}
                placeholder="Ex: Fazenda Boa Esperança ou João Silva"
                className="text-xs"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">WhatsApp / Telefone</Label>
                <Input
                  value={quickClientPhone}
                  onChange={(e) => setQuickClientPhone(e.target.value)}
                  placeholder="5567999999999"
                  className="text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">CPF ou CNPJ</Label>
                <Input
                  value={quickClientTaxId}
                  onChange={(e) => setQuickClientTaxId(e.target.value)}
                  placeholder="000.000.000-00"
                  className="text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">E-mail Principal</Label>
              <Input
                type="email"
                value={quickClientEmail}
                onChange={(e) => setQuickClientEmail(e.target.value)}
                placeholder="cliente@exemplo.com.br"
                className="text-xs"
              />
              <p className="text-[10px] text-slate-400">
                Se não informado, um e-mail provisório será gerado automaticamente.
              </p>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setQuickClientModalOpen(false)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={creatingClient}
                className="bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1.5 font-semibold"
              >
                {creatingClient ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UserPlus className="w-3.5 h-3.5" />
                )}
                {creatingClient ? 'Cadastrando...' : 'Confirmar Cadastro'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
