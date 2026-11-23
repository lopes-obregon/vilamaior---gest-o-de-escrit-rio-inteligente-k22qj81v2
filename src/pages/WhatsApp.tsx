import { useEffect, useState, useMemo, useRef, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  MessageSquare,
  Search,
  Send,
  User,
  UserPlus,
  UserCheck,
  Bot,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  Flame,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCheck,
  ChevronLeft,
  ChevronDown,
  DownloadCloud,
  ShieldAlert,
  FileText,
  Paperclip,
  Download,
  Sparkles,
  FileSearch,
  CheckSquare as CheckSquareIcon,
  Wand2,
  Mic,
  Image as ImageIcon,
  Video,
  Clock,
  Calendar,
  Settings,
  CheckCircle2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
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
import { getUsers } from '@/services/users'
import { formatBRDateTime } from '@/lib/date-utils'
import { OFFICE_TIMEZONE } from '@/lib/timezone'
import { useRealtime } from '@/hooks/use-realtime'
import { ErrorBoundary } from '@/components/error-boundary'
import { AIActionQueuePanel } from '@/components/AIActionQueuePanel'
import { oVilaAgentService } from '@/services/agent'
import { aiGovernanceService } from '@/services/ai-governance'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  WhatsAppMediaType,
  WhatsAppMediaValidationResult,
  validateWhatsAppFile,
  fileToBase64,
  formatBytes,
  WHATSAPP_INPUT_ACCEPT,
} from '@/lib/whatsapp-media-utils'
import { WhatsAppAudioPlayer } from '@/components/whatsapp/whatsapp-audio-player'
import { AudioRecorderBar } from '@/components/whatsapp/audio-recorder-bar'
import { MediaPreviewDialog } from '@/components/whatsapp/media-preview-dialog'
import { WhatsAppImageViewerDialog } from '@/components/whatsapp/whatsapp-image-viewer-dialog'
import { WhatsAppMediaAttachmentBubble } from '@/components/whatsapp/whatsapp-media-attachment-bubble'
import { WhatsAppPautaModal } from '@/components/agenda/whatsapp-pauta-modal'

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
  read?: boolean
  media_type?: 'text' | 'document' | 'image' | 'video' | 'audio' | 'voice'
  media_file?: string
  media_name?: string
  media_mimetype?: string
  media_size?: number
  meta?: any
  message_time?: string
  created: string
  expand?: {
    client_id?: {
      id: string
      name?: string
      email?: string
      phone?: string
      tax_id?: string
      corporate_name?: string
    }
  }
}

export interface ConversationThread {
  thread_id: string // Chave única da conversa: 'client_<client_id>' para clientes cadastrados, ou 'phone_<digits>' para contatos não cadastrados
  phone: string // Telefone principal ou mais recente
  all_phones?: string[] // Lista de todos os números vinculados a esta conversa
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

// Helper seguro para formatar hora (HH:mm) sem estourar exceção com datas nulas ou inválidas
function formatSafeTime(isoDate?: string | null): string {
  if (!isoDate) return ''
  try {
    const formatted = formatBRDateTime(isoDate, { fallback: '' })
    if (formatted && formatted.length >= 16) {
      return formatted.slice(11, 16)
    }
    const d = new Date(isoDate)
    if (isNaN(d.getTime())) return ''
    const h = String(d.getHours()).padStart(2, '0')
    const m = String(d.getMinutes()).padStart(2, '0')
    return `${h}:${m}`
  } catch {
    return ''
  }
}

// Normaliza dígitos de telefone com fallback
function normalizePhone(phone?: string | null): string {
  if (!phone) return ''
  try {
    return String(phone).replace(/\D/g, '')
  } catch {
    return ''
  }
}

// Formata número de telefone brasileiro para visualização limpa: (67) 99985-5127 ou +DDI
// Rejeita identificadores quebrados curtos (ex: "0383640", "03883") exibindo rótulo neutro
function formatPhoneBR(rawPhone?: string | null): string {
  if (!rawPhone) return 'Número não disponível'
  const digits = String(rawPhone).replace(/\D/g, '')

  // Se não tiver dígitos ou tiver menos de 10 dígitos (caso típico de ID interno legado quebrado)
  if (!digits || digits.length < 10) {
    return 'Número não disponível'
  }

  // Se tiver DDI 55 na frente
  let local = digits
  let ddi = ''
  if (local.startsWith('55') && (local.length === 12 || local.length === 13)) {
    ddi = '+55 '
    local = local.slice(2)
  }

  // Celular com 11 dígitos: DDD (2) + 9 dígitos (ex: 67 99985 5127) -> (67) 99985-5127
  if (local.length === 11) {
    const ddd = local.slice(0, 2)
    const part1 = local.slice(2, 7)
    const part2 = local.slice(7)
    return `${ddi}(${ddd}) ${part1}-${part2}`.trim()
  }

  // Fixo com 10 dígitos: DDD (2) + 8 dígitos (ex: 67 3382 8000) -> (67) 3382-8000
  if (local.length === 10) {
    const ddd = local.slice(0, 2)
    const part1 = local.slice(2, 6)
    const part2 = local.slice(6)
    return `${ddi}(${ddd}) ${part1}-${part2}`.trim()
  }

  // Se for outro tamanho mas tiver entre 10 e 15 dígitos
  if (digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`
  }

  return 'Número não disponível'
}

// Valida um nome de contato/pushName recebido do WhatsApp: descarta rótulos genéricos,
// o próprio número e valores vazios antes de exibir no lugar do nome real.
function isValidContactName(name?: string | null): boolean {
  if (!name || typeof name !== 'string') return false
  const clean = name.trim()
  if (!clean) return false
  const lower = clean.toLowerCase()
  const genericLabels = [
    'você',
    'voce',
    'interlocutor whatsapp',
    'contato whatsapp',
    'desconhecido',
  ]
  if (genericLabels.includes(lower)) return false
  if (lower === clean.replace(/\D/g, '')) return false
  return true
}

// Helper para detecção e exibição visual de anexos / documentos embutidos no conteúdo
function detectAttachment(content?: string | null): {
  isFile: boolean
  fileName: string
  fileExt: string
} {
  if (!content || typeof content !== 'string') return { isFile: false, fileName: '', fileExt: '' }
  const trimmed = content.trim()
  // Padrão típico: "arquivo.pdf", "DARF-49811004000149-2026-10-06-01.pdf", "1 - NFS-e.pdf", etc.
  const fileRegex = /^[\w\s\-_().,]+\.(pdf|docx?|xlsx?|xml|zip|png|jpe?g)$/i
  if (fileRegex.test(trimmed)) {
    const ext = (trimmed.split('.').pop() || '').toLowerCase()
    return { isFile: true, fileName: trimmed, fileExt: ext }
  }
  return { isFile: false, fileName: '', fileExt: '' }
}

// Separador visual amigável de datas no padrão pt-BR ("Hoje", "Ontem" ou "DD de Mês de AAAA")
function formatMessageDateSeparator(dateStr?: string | null): string {
  if (!dateStr) return ''
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return ''

    const today = new Date()
    const isToday =
      d.getDate() === today.getDate() &&
      d.getMonth() === today.getMonth() &&
      d.getFullYear() === today.getFullYear()

    if (isToday) return 'Hoje'

    const yesterday = new Date(today)
    yesterday.setDate(today.getDate() - 1)
    const isYesterday =
      d.getDate() === yesterday.getDate() &&
      d.getMonth() === yesterday.getMonth() &&
      d.getFullYear() === yesterday.getFullYear()

    if (isYesterday) return 'Ontem'

    const meses = [
      'Janeiro',
      'Fevereiro',
      'Março',
      'Abril',
      'Maio',
      'Junho',
      'Julho',
      'Agosto',
      'Setembro',
      'Outubro',
      'Novembro',
      'Dezembro',
    ]
    const dia = String(d.getDate()).padStart(2, '0')
    const mes = meses[d.getMonth()]
    const ano = d.getFullYear()
    return `${dia} de ${mes} de ${ano}`
  } catch {
    return ''
  }
}

// Extrai iniciais seguras sem estourar exceção
function getSafeInitials(name?: string | null, fallback = 'CO'): string {
  if (!name || typeof name !== 'string') return fallback
  const clean = name.trim()
  if (!clean) return fallback
  return clean.slice(0, 2).toUpperCase()
}

// Garante que o conteúdo seja sempre string
function getSafeText(val: any): string {
  if (val === null || val === undefined) return ''
  if (typeof val === 'string') return val
  if (typeof val === 'number' || typeof val === 'boolean') return String(val)
  try {
    return JSON.stringify(val)
  } catch {
    return ''
  }
}

// Normalizador unificado de registro de mensagem (elimina qualquer campo inválido antes do setState)
function normalizeMessageRecord(raw: any): WhatsAppMessageRecord | null {
  if (!raw || typeof raw !== 'object') return null
  try {
    const id = String(raw.id || '')
    const phone = String(raw.phone || '')
    const content = getSafeText(raw.content)

    // Se não tem nem id nem telefone nem conteúdo, descarta
    if (!id && !phone && !content) return null

    const direction: 'inbound' | 'outbound' = raw.direction === 'inbound' ? 'inbound' : 'outbound'

    let classification: 'cliente_atual' | 'lead_qualificado' | 'lead_inativo' | 'desconhecido' =
      'desconhecido'
    if (
      raw.classification === 'cliente_atual' ||
      raw.classification === 'lead_qualificado' ||
      raw.classification === 'lead_inativo'
    ) {
      classification = raw.classification
    }

    let priority: 'baixa' | 'media' | 'alta' = 'media'
    if (raw.priority === 'baixa' || raw.priority === 'alta') {
      priority = raw.priority
    }

    // Tratar expand com segurança total
    let safeExpand: WhatsAppMessageRecord['expand'] = undefined
    if (raw.expand && typeof raw.expand === 'object') {
      const c = raw.expand.client_id
      if (c && typeof c === 'object') {
        safeExpand = {
          client_id: {
            id: String(c.id || ''),
            name: c.name ? String(c.name) : undefined,
            email: c.email ? String(c.email) : undefined,
            phone: c.phone ? String(c.phone) : undefined,
            tax_id: c.tax_id ? String(c.tax_id) : undefined,
            corporate_name: c.corporate_name ? String(c.corporate_name) : undefined,
          },
        }
      }
    }

    // Extrai o horário original do WhatsApp: campo message_time se preenchido, ou extrai de meta.gateway_payload
    let messageTime: string | undefined = raw.message_time ? String(raw.message_time) : undefined
    const metaObj = raw.meta && typeof raw.meta === 'object' ? raw.meta : undefined
    if (!messageTime && metaObj) {
      try {
        const gw = metaObj.gateway_payload
        const rawTs =
          (gw && (gw.messageTimestamp || gw.timestamp || (gw.key && gw.key.timestamp))) ||
          metaObj.original_timestamp ||
          metaObj.raw_timestamp
        if (rawTs) {
          const numTs = Number(rawTs)
          if (!isNaN(numTs) && numTs > 0) {
            const ms = numTs < 1e11 ? numTs * 1000 : numTs
            const d = new Date(ms)
            if (!isNaN(d.getTime())) {
              messageTime = d.toISOString()
            }
          }
        }
      } catch {
        /* intentionally ignored */
      }
    }

    return {
      id: id || `tmp_${Math.random().toString(36).slice(2, 9)}`,
      client_id: raw.client_id ? String(raw.client_id) : undefined,
      phone: phone,
      contact_name: raw.contact_name ? String(raw.contact_name) : undefined,
      direction: direction,
      content: content,
      classification: classification,
      priority: priority,
      status: raw.status ? String(raw.status) : undefined,
      read: Boolean(raw.read),
      media_type: raw.media_type ? (String(raw.media_type) as any) : undefined,
      media_file: raw.media_file ? String(raw.media_file) : undefined,
      media_name: raw.media_name ? String(raw.media_name) : undefined,
      media_mimetype: raw.media_mimetype ? String(raw.media_mimetype) : undefined,
      media_size: typeof raw.media_size === 'number' ? raw.media_size : undefined,
      meta: metaObj,
      message_time: messageTime,
      created: raw.created ? String(raw.created) : new Date().toISOString(),
      expand: safeExpand,
    }
  } catch (err) {
    console.warn('[normalizeMessageRecord] Erro ao normalizar registro:', err)
    return null
  }
}

// Normaliza array de mensagens com filtro defensivo
function sanitizeMessageList(items: any[]): WhatsAppMessageRecord[] {
  if (!Array.isArray(items)) return []
  const list: WhatsAppMessageRecord[] = []
  for (let i = 0; i < items.length; i++) {
    const norm = normalizeMessageRecord(items[i])
    if (norm) list.push(norm)
  }
  return list
}

function WhatsAppView() {
  // Mensagens e estado de carregamento
  const [messages, setMessages] = useState<WhatsAppMessageRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  // Filtros rápidos prescritivos:
  // - "all": Todas as conversas
  // - "unread": Não lidas (mantém contador e conversas com mensagens pendentes de abertura)
  // - "ai_completed": Atendidos pela IA (IA já concluiu o fluxo de triagem/atendimento)
  // - "ai_in_progress": Em Atendimento pela IA (IA ativa interagindo diretamente)
  // - "human_pending": Atendimento Humano / Pendente (transferidas para humanos ou IA desativada)
  // - "clients": Clientes cadastrados
  // - "unregistered": Não cadastrados
  const [filterType, setFilterType] = useState<
    | 'all'
    | 'unread'
    | 'ai_completed'
    | 'ai_in_progress'
    | 'human_pending'
    | 'clients'
    | 'unregistered'
  >('all')

  // Estado de paginação/scroll infinito para histórico longo
  const [chatPageSize, setChatPageSize] = useState(50)
  const [threadListLimit, setThreadListLimit] = useState(60)

  // Polling e resiliência da Evolution API
  const [pollingActive, setPollingActive] = useState(false)
  const [pollingIntervalSec, setPollingIntervalSec] = useState<number>(60)
  const [pollingEnabledState, setPollingEnabledState] = useState<boolean>(true)
  const [lastPollTime, setLastPollTime] = useState<string | null>(null)
  const [pollingSettingsOpen, setPollingSettingsOpen] = useState(false)
  const [savingPollingConfig, setSavingPollingConfig] = useState(false)
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null)
  const [mobileChatView, setMobileChatView] = useState(false)

  // Aba principal da página: "conversas" vs "fila_revisao"
  const [mainViewTab, setMainViewTab] = useState<'conversas' | 'fila_revisao'>('conversas')
  const [pendingQueueCount, setPendingQueueCount] = useState(0)

  // Resposta rápida e Assistência IA
  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendInlineError, setSendInlineError] = useState<string | null>(null)

  // Envio de Mídia / Documentos
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [pendingMediaFile, setPendingMediaFile] = useState<File | null>(null)
  const [pendingMediaValidation, setPendingMediaValidation] =
    useState<WhatsAppMediaValidationResult | null>(null)
  const [pendingMediaPreviewUrl, setPendingMediaPreviewUrl] = useState<string | null>(null)
  const [sendingMedia, setSendingMedia] = useState(false)

  // Gravação e Envio de Áudio (Voice Note)
  const [isRecordingAudio, setIsRecordingAudio] = useState(false)
  const [sendingAudio, setSendingAudio] = useState(false)

  // Visualizador ampliado de imagem recebida do cliente
  const [imageViewerOpen, setImageViewerOpen] = useState(false)
  const [imageViewerSrc, setImageViewerSrc] = useState<string | null>(null)
  const [imageViewerTitle, setImageViewerTitle] = useState('Imagem do WhatsApp')
  const [imageViewerSender, setImageViewerSender] = useState<string | undefined>()
  const [imageViewerTime, setImageViewerTime] = useState<string | undefined>()

  // Assistência IA: Resumo da conversa
  const [conversationSummary, setConversationSummary] = useState<string | null>(null)
  const [generatingSummary, setGeneratingSummary] = useState(false)
  const [summaryError, setSummaryError] = useState<string | null>(null)

  // Assistência IA: Checklist de pendências
  const [clientChecklist, setClientChecklist] = useState<string | null>(null)
  const [generatingChecklist, setGeneratingChecklist] = useState(false)
  const [checklistError, setChecklistError] = useState<string | null>(null)

  // Assistência IA: Sugestão de rascunho de resposta
  const [generatingDraft, setGeneratingDraft] = useState(false)
  const [draftError, setDraftError] = useState<string | null>(null)

  // Assistência IA: Disparo manual de resposta do Agente de Atendimento ("Responder com o agente")
  const [triggeringAiReply, setTriggeringAiReply] = useState(false)

  // Sincronização de Histórico
  const [syncing, setSyncing] = useState(false)
  const [syncFeedback, setSyncFeedback] = useState<{
    type: 'success' | 'error' | 'info'
    message: string
  } | null>(null)

  // Configuração do Agente Ô Vila! (indicador de auto_reply_enabled)
  const [waConfig, setWaConfig] = useState<any | null>(null)
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(false)
  const [updatingAutoReply, setUpdatingAutoReply] = useState(false)

  // Toggle do Atendimento Automático com persistência direta em whatsapp_config
  const handleToggleAutoReply = async (checked: boolean) => {
    try {
      setUpdatingAutoReply(true)
      let cfgId = waConfig?.id
      if (!cfgId) {
        const freshList = await api.getWhatsAppConfig()
        if (Array.isArray(freshList) && freshList.length > 0) {
          cfgId = freshList[0].id
          setWaConfig(freshList[0])
        }
      }

      if (checked) {
        // Ao LIGAR: auto_reply_enabled=true E auto_reply_recurrent_contacts=true
        if (cfgId) {
          const updated = await api.updateWhatsAppConfig(cfgId, {
            auto_reply_enabled: true,
            auto_reply_recurrent_contacts: true,
          })
          setWaConfig(updated)
        } else {
          const created = await api.createWhatsAppConfig({
            auto_reply_enabled: true,
            auto_reply_recurrent_contacts: true,
            is_active: true,
            provider: 'gateway',
          })
          setWaConfig(created)
        }
        setAutoReplyEnabled(true)
        toast.success(
          'Atendimento Automático ativado! O assistente responderá tanto novos contatos quanto conversas em andamento.',
        )
      } else {
        // Ao DESLIGAR: auto_reply_enabled=false (não mexer em recorrentes ao desligar)
        if (cfgId) {
          const updated = await api.updateWhatsAppConfig(cfgId, {
            auto_reply_enabled: false,
          })
          setWaConfig(updated)
        }
        setAutoReplyEnabled(false)
        toast.info('Atendimento Automático desativado. Mensagens aguardarão atendimento humano.')
      }
    } catch (err: any) {
      console.error('Erro ao atualizar atendimento automático:', err)
      toast.error(err?.message || 'Erro ao alterar configuração de atendimento automático.')
    } finally {
      setUpdatingAutoReply(false)
    }
  }

  // Modal rápido de cadastro como cliente
  const [quickClientModalOpen, setQuickClientModalOpen] = useState(false)
  const [pautaModalOpen, setPautaModalOpen] = useState(false)
  const [quickClientPhone, setQuickClientPhone] = useState('')
  const [quickClientName, setQuickClientName] = useState('')
  const [quickClientEmail, setQuickClientEmail] = useState('')
  const [quickClientTaxId, setQuickClientTaxId] = useState('')
  const [creatingClient, setCreatingClient] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement | null>(null)

  // Carregar contagem de pendências da fila de revisão
  const loadQueueCount = useCallback(async () => {
    try {
      const res = await aiGovernanceService.getActionQueue({ status: 'pending_review', perPage: 1 })
      setPendingQueueCount(res.totalItems || 0)
    } catch {
      /* intentionally ignored */
    }
  }, [])

  // Carregar dados de mensagens e configuração com fallback total
  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      setLoadError(null)

      const [msgsRes, cfgRes] = await Promise.allSettled([
        api.getAllWhatsAppMessages(300),
        api.getWhatsAppConfig(),
      ])

      if (msgsRes.status === 'fulfilled' && msgsRes.value) {
        const rawItems = (msgsRes.value.items as any) || []
        const sanitized = sanitizeMessageList(rawItems)
        setMessages(sanitized)
      } else if (msgsRes.status === 'rejected') {
        console.warn('[WhatsAppPage] Falha ao carregar mensagens:', msgsRes.reason)
        setLoadError('Não foi possível obter mensagens do WhatsApp no momento.')
      }

      if (cfgRes.status === 'fulfilled' && Array.isArray(cfgRes.value) && cfgRes.value.length > 0) {
        const cfg = cfgRes.value[0]
        setWaConfig(cfg)
        setAutoReplyEnabled(Boolean(cfg.auto_reply_enabled))
        if (cfg.polling_interval_seconds) {
          setPollingIntervalSec(Number(cfg.polling_interval_seconds))
        }
        if (cfg.polling_enabled !== undefined && cfg.polling_enabled !== null) {
          setPollingEnabledState(Boolean(cfg.polling_enabled))
        }
        if (cfg.polling_last_run) {
          setLastPollTime(cfg.polling_last_run)
        }
      }

      loadQueueCount()
    } catch (err: any) {
      console.error('Erro ao carregar mensagens do WhatsApp:', err)
      setLoadError(err?.message || 'Erro inesperado ao consultar mensagens.')
    } finally {
      setLoading(false)
    }
  }, [loadQueueCount])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Realtime para novas mensagens do WhatsApp
  useRealtime('whatsapp_messages', () => {
    api
      .getAllWhatsAppMessages(300)
      .then((res) => {
        const raw = (res?.items as any) || []
        const sanitized = sanitizeMessageList(raw)
        setMessages(sanitized)
      })
      .catch((err) => {
        console.warn('[WhatsAppPage] Falha ao atualizar via realtime:', err)
      })
  })

  // Lista de clientes do sistema para resolução bidirecional de identidade (telefone <-> cliente)
  const [registeredClients, setRegisteredClients] = useState<any[]>([])

  // Carregar lista de clientes cadastrados
  useEffect(() => {
    getUsers({ role: 'client' })
      .then((users) => {
        if (Array.isArray(users)) {
          setRegisteredClients(users)
        }
      })
      .catch((err) => {
        console.warn('[WhatsApp] Falha ao carregar lista de clientes para agrupamento:', err)
      })
  }, [])

  // Função auxiliar para normalizar número brasileiro para comparação determinística
  function normalizeBrPhoneStrict(raw?: string | null): string {
    if (!raw) return ''
    let d = String(raw).replace(/\D/g, '')
    if (!d) return ''
    if (d.startsWith('55') && d.length >= 12) {
      d = d.slice(2)
    }
    if (d.length === 11) {
      return d
    }
    if (d.length === 10) {
      const ddd = d.slice(0, 2)
      const rest = d.slice(2)
      return `${ddd}9${rest}`
    }
    return d
  }

  // Agrupar mensagens em conversas unificadas por PESSOA / CLIENTE CADASTRADO:
  // - Se o remetente pertence a um cliente cadastrado, TODOS os telefones desse cliente aparecem em UMA única conversa
  // - Se o remetente não é cadastrado, agrupa por número de telefone
  const threads = useMemo(() => {
    // 1. Mapear telefones conhecidos para o respectivo cliente com chave estrita (DDI removido + 9º dígito normalizado)
    const phoneToClientMap = new Map<string, any>()
    for (const c of registeredClients) {
      if (!c || !c.phone) continue
      const canon = normalizeBrPhoneStrict(c.phone)
      const rawDigits = normalizePhone(c.phone)
      if (canon && canon.length >= 10) {
        phoneToClientMap.set(canon, c)
      }
      if (rawDigits && rawDigits.length >= 10) {
        phoneToClientMap.set(rawDigits, c)
      }
    }

    // Função de resolução de cliente estrita:
    // Nunca associa por sufixo de 8 dígitos ou nomes genéricos sem confirmação de DDD
    function resolveClientForMessage(msg: WhatsAppMessageRecord): any | null {
      // Prioridade 1: expand.client_id explícito na mensagem
      if (msg.expand?.client_id && msg.expand.client_id.id) {
        return msg.expand.client_id
      }
      // Prioridade 2: client_id direto vinculado ao registro
      if (msg.client_id) {
        const found = registeredClients.find((c) => c.id === msg.client_id)
        if (found) return found
      }
      // Prioridade 3: match canônico exato de telefone (com DDD obrigatório, mín 10 dígitos)
      const msgPhone = msg.phone
      if (msgPhone) {
        const canonMsg = normalizeBrPhoneStrict(msgPhone)
        const rawDigits = normalizePhone(msgPhone)
        if (canonMsg && canonMsg.length >= 10 && phoneToClientMap.has(canonMsg)) {
          return phoneToClientMap.get(canonMsg)
        }
        if (rawDigits && rawDigits.length >= 10 && phoneToClientMap.has(rawDigits)) {
          return phoneToClientMap.get(rawDigits)
        }
      }
      return null
    }

    const map = new Map<string, ConversationThread>()

    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i]
      if (!msg) continue

      // Extrair o identificador do remetente
      const rawMsgPhone = normalizePhone(msg.phone) || 'sem_numero'

      // Resolver cliente somente se o número da mensagem bater com o cliente
      const resolvedClient = resolveClientForMessage(msg)

      // Chave única de agrupamento:
      // Se há cliente confirmado E o número coincide com o cliente (ou foi explicitamente atribuído), usa `client_${resolvedClient.id}`.
      // Se for número de terceiro não associado ao cliente, fica em seu próprio `phone_${rawMsgPhone}`.
      const threadKey = resolvedClient ? `client_${resolvedClient.id}` : `phone_${rawMsgPhone}`

      // Determinar se esta mensagem específica é não lida
      // A mensagem inbound permanece não lida para o operador humano até que a conversa seja aberta,
      // mesmo que o agente já tenha triado ou respondido (status 'triada'/'respondida').
      const isUnread = msg.direction === 'inbound' && msg.read === false

      // Horário efetivo da mensagem para ordenação precisa: message_time (timestamp real do WhatsApp) com fallback para created
      const effectiveMessageTime = msg.message_time || msg.created || new Date().toISOString()
      const msgCreated = effectiveMessageTime
      const msgContent = getSafeText(msg.content)
      const msgDirection: 'inbound' | 'outbound' =
        msg.direction === 'inbound' ? 'inbound' : 'outbound'

      if (!map.has(threadKey)) {
        const isClient = Boolean(resolvedClient) || msg.classification === 'cliente_atual'
        const classification = isClient ? 'cliente_atual' : msg.classification || 'desconhecido'

        // Nome de contato prioritário: Cliente cadastrado > pushName/contact_name > Telefone formatado
        const rawPushOrContact =
          (msg.meta && typeof msg.meta === 'object' && msg.meta.push_name) || msg.contact_name
        const validPushOrContact = isValidContactName(rawPushOrContact)
          ? String(rawPushOrContact).trim()
          : ''
        const rawPhoneClean = normalizePhone(msg.phone)
        const isBrokenId = !rawPhoneClean || rawPhoneClean.length < 10
        const phoneFormatted = formatPhoneBR(msg.phone || rawMsgPhone)
        const fallbackName = isBrokenId ? 'Contato WhatsApp' : phoneFormatted
        const contactName =
          (resolvedClient && (resolvedClient.name || resolvedClient.corporate_name)) ||
          msg.expand?.client_id?.name ||
          (validPushOrContact && validPushOrContact !== rawMsgPhone ? validPushOrContact : '') ||
          fallbackName

        const effectivePhone = msg.phone || rawMsgPhone

        map.set(threadKey, {
          thread_id: threadKey,
          phone: effectivePhone,
          all_phones: effectivePhone ? [effectivePhone] : [],
          contact_name: String(contactName || fallbackName),
          client_id: resolvedClient
            ? resolvedClient.id
            : msg.client_id || msg.expand?.client_id?.id,
          classification: classification,
          priority: msg.priority || 'baixa',
          last_message: msgContent,
          last_message_at: msgCreated,
          last_direction: msgDirection,
          unread_count: isUnread ? 1 : 0,
          messages: [msg],
          client: resolvedClient || msg.expand?.client_id,
        })
      } else {
        const thread = map.get(threadKey)!
        thread.messages.push(msg)

        // Registrar telefone na lista de números do cliente se ainda não estiver
        const curPhone = msg.phone || rawMsgPhone
        if (curPhone && thread.all_phones && !thread.all_phones.includes(curPhone)) {
          thread.all_phones.push(curPhone)
        }

        // Se a mensagem for mais recente, atualiza resumo e telefone ativo para disparo
        const curLast = new Date(thread.last_message_at || 0).getTime()
        const thisMsgTime = new Date(msgCreated).getTime()
        if (isNaN(curLast) || (!isNaN(thisMsgTime) && thisMsgTime > curLast)) {
          thread.last_message = msgContent
          thread.last_message_at = msgCreated
          thread.last_direction = msgDirection
          if (curPhone && curPhone !== 'sem_numero') {
            thread.phone = curPhone
          }
        }

        if (resolvedClient) {
          thread.client = resolvedClient
          thread.client_id = resolvedClient.id
          if (resolvedClient.name) {
            thread.contact_name = resolvedClient.name
          }
          thread.classification = 'cliente_atual'
        } else if (msg.expand?.client_id) {
          thread.client = msg.expand.client_id
          thread.client_id = msg.expand.client_id.id
          if (msg.expand.client_id.name) {
            thread.contact_name = msg.expand.client_id.name
          }
          thread.classification = 'cliente_atual'
        } else if (
          (!thread.contact_name ||
            thread.contact_name === thread.phone ||
            thread.contact_name.toLowerCase() === 'você' ||
            thread.contact_name.toLowerCase() === 'voce') &&
          isValidContactName(msg.contact_name) &&
          msg.contact_name !== msg.phone
        ) {
          thread.contact_name = msg.contact_name
        }

        if (msg.priority === 'alta') {
          thread.priority = 'alta'
        }
        if (isUnread) {
          thread.unread_count++
        }
      }
    }

    // Ordenar as conversas: mais recente primeiro
    return Array.from(map.values()).sort((a, b) => {
      const timeA = new Date(a?.last_message_at || 0).getTime()
      const timeB = new Date(b?.last_message_at || 0).getTime()
      return (isNaN(timeB) ? 0 : timeB) - (isNaN(timeA) ? 0 : timeA)
    })
  }, [messages, registeredClients])

  // Classificação dos estados de atendimento:
  // - "conversation_closed": Aguardando Cliente / Concluído (atendimento finalizado, intenção ENCERRADO ou status concluido)
  // - "ai_completed": Agente de IA concluiu o fluxo de triagem/atendimento (última ação foi resposta de IA ou status triada)
  // - "ai_in_progress": IA está interagindo ativamente (última mensagem foi inbound aguardando resposta imediata ou status pendente com IA ligada)
  // - "human_pending": Atendimento Humano / Pendente (transferida, escalonada, ato crítico pendente ou IA desativada)
  const getThreadAiState = useCallback(
    (
      thread: ConversationThread | null | undefined,
    ): 'conversation_closed' | 'ai_completed' | 'ai_in_progress' | 'human_pending' => {
      if (!thread || !Array.isArray(thread.messages) || thread.messages.length === 0) {
        return 'human_pending'
      }

      const msgs = [...thread.messages].sort(
        (a, b) =>
          new Date(b?.message_time || b?.created || 0).getTime() -
          new Date(a?.message_time || a?.created || 0).getTime(),
      )
      const lastMsg = msgs[0]

      // Checar se a conversa está no estado encerrado / concluído sem nova interação do cliente
      let closedMsgTime = 0
      for (let i = 0; i < msgs.length; i++) {
        const m = msgs[i]
        const mMeta = (m.meta as any) || {}
        if (
          m.status === 'concluido' ||
          mMeta.conversation_closed === true ||
          mMeta.chat_intent === 'ENCERRADO' ||
          mMeta.closing_reason === 'satisfacao_agradecimento'
        ) {
          closedMsgTime = new Date(m.message_time || m.created || 0).getTime()
          break
        }
      }

      if (closedMsgTime > 0) {
        // Se não houve mensagem inbound posterior ao encerramento, o estado é Aguardando Cliente / Concluído
        const hasInboundAfter = msgs.some((m) => {
          if (m.direction !== 'inbound') return false
          const t = new Date(m.message_time || m.created || 0).getTime()
          return t > closedMsgTime
        })
        if (!hasInboundAfter) {
          return 'conversation_closed'
        }
      }

      // Se o atendimento automático está desativado globalmente, cai em atendimento humano
      if (!autoReplyEnabled) {
        return 'human_pending'
      }

      const hasAiInteraction = msgs.some((m) => {
        if (!m || m.direction !== 'outbound') return false
        const meta = m.meta as any
        return (
          meta &&
          (meta.auto_reply === true ||
            meta.origin === 'ai_agent' ||
            meta.origin === 'ai_auto_reply')
        )
      })

      // Se foi encaminhada para equipe ou é demanda crítica
      if (lastMsg?.status === 'encaminhada' || thread.priority === 'alta') {
        return 'human_pending'
      }

      // Se a última mensagem foi enviada pela IA
      if (lastMsg?.direction === 'outbound') {
        const meta = lastMsg.meta as any
        const isFromAi =
          meta &&
          (meta.auto_reply === true ||
            meta.origin === 'ai_agent' ||
            meta.origin === 'ai_auto_reply')
        if (isFromAi) {
          return 'ai_completed'
        }
      }

      // Se a última mensagem é inbound
      if (lastMsg?.direction === 'inbound') {
        // Se já foi triada pela IA
        if (lastMsg.status === 'triada') {
          return 'ai_completed'
        }
        // Se é recebida recente e IA está ativa, está em atendimento
        return 'ai_in_progress'
      }

      if (hasAiInteraction) {
        return 'ai_completed'
      }

      return 'human_pending'
    },
    [autoReplyEnabled],
  )

  // Total de conversas e total de mensagens não lidas
  const totalUnreadConversations = useMemo(() => {
    return threads.filter((t) => t && t.unread_count > 0).length
  }, [threads])

  // Contadores para os filtros de IA
  const totalAiCompletedConversations = useMemo(() => {
    return threads.filter((t) => {
      const s = getThreadAiState(t)
      return s === 'ai_completed' || s === 'conversation_closed'
    }).length
  }, [threads, getThreadAiState])

  const totalAiInProgressConversations = useMemo(() => {
    return threads.filter((t) => getThreadAiState(t) === 'ai_in_progress').length
  }, [threads, getThreadAiState])

  const totalHumanPendingConversations = useMemo(() => {
    return threads.filter((t) => getThreadAiState(t) === 'human_pending').length
  }, [threads, getThreadAiState])

  // Filtrar threads conforme as novas categorias prescritivas
  const filteredThreads = useMemo(() => {
    return threads.filter((t) => {
      if (!t) return false

      if (filterType === 'unread') {
        if (t.unread_count === 0) return false
      } else if (filterType === 'ai_completed') {
        const s = getThreadAiState(t)
        if (s !== 'ai_completed' && s !== 'conversation_closed') return false
      } else if (filterType === 'ai_in_progress') {
        if (getThreadAiState(t) !== 'ai_in_progress') return false
      } else if (filterType === 'human_pending') {
        if (getThreadAiState(t) !== 'human_pending') return false
      } else if (filterType === 'clients') {
        if (t.classification !== 'cliente_atual' && !t.client_id) return false
      } else if (filterType === 'unregistered') {
        if (t.classification === 'cliente_atual' || t.client_id) return false
      }

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase()
        const matchName = (t.contact_name || '').toLowerCase().includes(q)
        const matchPhone = (t.phone || '').includes(q)
        const matchContent = (t.last_message || '').toLowerCase().includes(q)
        return matchName || matchPhone || matchContent
      }

      return true
    })
  }, [threads, filterType, searchTerm, getThreadAiState])

  // Selecionar conversa ativa por thread_id (ou fallback por telefone)
  const activeThread = useMemo(() => {
    if (!selectedThreadId) {
      return filteredThreads[0] || threads[0] || null
    }
    const match =
      threads.find((t) => t.thread_id === selectedThreadId) ||
      threads.find((t) => t.phone === selectedThreadId) ||
      threads.find((t) => t.all_phones && t.all_phones.includes(selectedThreadId)) ||
      threads.find((t) => normalizePhone(t.phone) === normalizePhone(selectedThreadId))
    return match || filteredThreads[0] || threads[0] || null
  }, [threads, filteredThreads, selectedThreadId])

  // Limpar resumos de IA e estados de mídia ao trocar de conversa
  useEffect(() => {
    setConversationSummary(null)
    setClientChecklist(null)
    setSummaryError(null)
    setChecklistError(null)
    setDraftError(null)
    setPendingMediaFile(null)
    setPendingMediaValidation(null)
    if (pendingMediaPreviewUrl) {
      URL.revokeObjectURL(pendingMediaPreviewUrl)
      setPendingMediaPreviewUrl(null)
    }
    setIsRecordingAudio(false)
  }, [selectedThreadId])

  // Handler para abrir visualizador ampliado de imagem
  const handleOpenImageViewer = (src: string, title?: string, sender?: string, time?: string) => {
    setImageViewerSrc(src)
    setImageViewerTitle(title || 'Imagem do WhatsApp')
    setImageViewerSender(sender)
    setImageViewerTime(time)
    setImageViewerOpen(true)
  }

  // Handler para buscar/recuperar mídia sob demanda na Evolution API
  const handleRequestFetchMedia = async (msgId: string): Promise<string | null> => {
    try {
      const res = await api.fetchWhatsAppMedia(msgId)
      if (res && res.success && (res.media_data_uri || res.media_url)) {
        const foundUrl = res.media_data_uri || res.media_url!
        // Atualizar no estado local da mensagem para que prévia e download fiquem consistentes
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id === msgId) {
              return {
                ...m,
                media_type: (res.media_type as any) || m.media_type,
                media_name: res.media_name || m.media_name,
                media_mimetype: res.media_mimetype || m.media_mimetype,
                media_size: res.media_size || m.media_size,
                meta: {
                  ...(m.meta || {}),
                  media_data_uri: res.media_data_uri,
                  media_url: res.media_url,
                  media_recovered: true,
                },
              }
            }
            return m
          }),
        )
        return foundUrl
      }
      return null
    } catch (err: any) {
      console.warn('[WhatsApp] Falha ao recuperar mídia sob demanda:', err)
      return null
    }
  }

  // Chave segura para a conversa ativa
  const activeThreadKey = activeThread?.thread_id || activeThread?.phone || null

  // Marcar conversa como lida apenas com SELEÇÃO EXPLÍCITA do usuário (selectedThreadId !== null).
  // A conversa exibida por padrão na montagem da tela NÃO deve ser marcada como lida automaticamente.
  useEffect(() => {
    if (!selectedThreadId || !activeThreadKey) return

    try {
      const curThread = threads.find(
        (t) => t.thread_id === activeThreadKey || t.phone === activeThreadKey,
      )
      if (!curThread || !Array.isArray(curThread.messages)) return

      const unreadMsgs = curThread.messages.filter(
        (m) => m && typeof m === 'object' && m.direction === 'inbound' && m.read === false,
      )

      if (unreadMsgs.length === 0) return

      const unreadIds = new Set(unreadMsgs.map((m) => m.id).filter(Boolean))
      if (unreadIds.size === 0) return

      // Atualização otimista no estado local (marca como lida mantendo o status existente)
      setMessages((prev) => prev.map((m) => (m && unreadIds.has(m.id) ? { ...m, read: true } : m)))

      // Persistir no backend de forma assíncrona protegida e tolerante a falhas
      api.markWhatsAppThreadRead(Array.from(unreadIds)).catch(() => {
        // Silencioso: falhas de persistência não afetam a UI nem a experiência do usuário
      })
    } catch (err) {
      console.warn('Erro ao processar mensagens lidas:', err)
    }
  }, [selectedThreadId, activeThreadKey, threads])

  // Mensagens da conversa ativa ordenadas cronologicamente (da mais antiga para a mais recente)
  // com suporte a paginação / carregar histórico completo sob demanda
  const activeMessagesAll = useMemo(() => {
    if (!activeThread || !Array.isArray(activeThread.messages)) return []
    return [...activeThread.messages].filter(Boolean).sort((a, b) => {
      const timeA = new Date(a?.message_time || a?.created || 0).getTime()
      const timeB = new Date(b?.message_time || b?.created || 0).getTime()
      return (isNaN(timeA) ? 0 : timeA) - (isNaN(timeB) ? 0 : timeB)
    })
  }, [activeThread])

  const activeMessages = useMemo(() => {
    if (activeMessagesAll.length <= chatPageSize) {
      return activeMessagesAll
    }
    // Mostra as mais recentes até o limite de chatPageSize
    return activeMessagesAll.slice(-chatPageSize)
  }, [activeMessagesAll, chatPageSize])

  const hasMoreMessages = activeMessagesAll.length > activeMessages.length

  // Scroll automático para o final da conversa
  useEffect(() => {
    try {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    } catch {
      // ignore
    }
  }, [activeMessages.length])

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

      // Recarregar mensagens com o normalizador defensivo
      const res = await api.getAllWhatsAppMessages(300)
      const raw = (res?.items as any) || []
      const sanitized = sanitizeMessageList(raw)
      setMessages(sanitized)
    } catch (err: any) {
      console.error('Erro no disparo WhatsApp:', err)
      const rawMsg = err?.data?.message || err?.message || ''
      let userFacingMsg = rawMsg
      if (!userFacingMsg || userFacingMsg.includes('Falha na requisição')) {
        userFacingMsg =
          'Erro ao enviar via WhatsApp: Instância desconectada ou chave de API inválida'
      } else if (!userFacingMsg.toLowerCase().startsWith('erro ao enviar via whatsapp')) {
        userFacingMsg = `Erro ao enviar via WhatsApp: ${userFacingMsg}`
      }
      setSendInlineError(userFacingMsg)
      toast.error(userFacingMsg)
    } finally {
      setSending(false)
    }
  }

  // Tratamento da seleção de arquivo no botão anexar
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    // Resetar input para permitir selecionar o mesmo arquivo novamente
    e.target.value = ''
    if (!file) return

    const validation = validateWhatsAppFile(file)
    if (!validation.valid) {
      toast.error(validation.error || 'Arquivo não aceito pelo WhatsApp.')
      return
    }

    setPendingMediaFile(file)
    setPendingMediaValidation(validation)

    // Criar preview para imagens
    if (validation.mediaType === 'image') {
      const url = URL.createObjectURL(file)
      setPendingMediaPreviewUrl(url)
    } else {
      setPendingMediaPreviewUrl(null)
    }
  }

  const handleCancelMedia = () => {
    if (pendingMediaPreviewUrl) {
      URL.revokeObjectURL(pendingMediaPreviewUrl)
    }
    setPendingMediaFile(null)
    setPendingMediaValidation(null)
    setPendingMediaPreviewUrl(null)
  }

  // Confirmar e enviar arquivo selecionado via Evolution API / backend
  const handleConfirmSendMedia = async (caption: string) => {
    if (!pendingMediaFile || !pendingMediaValidation || !activeThread) return

    setSendingMedia(true)
    try {
      const base64Data = await fileToBase64(pendingMediaFile)

      const payload = {
        phone: activeThread.phone,
        client_id: activeThread.client_id,
        contact_name: activeThread.contact_name,
        content: caption || pendingMediaValidation.fileName,
        media_type: pendingMediaValidation.mediaType,
        media_base64: base64Data,
        file_name: pendingMediaValidation.fileName,
        mimetype: pendingMediaValidation.mimeType,
        media_size: pendingMediaValidation.sizeBytes,
      }

      await api.sendWhatsAppDirect(payload)
      toast.success(
        `${pendingMediaValidation.mediaType === 'image' ? 'Imagem enviada' : 'Arquivo enviado'} com sucesso!`,
      )
      handleCancelMedia()

      // Recarregar mensagens
      const res = await api.getAllWhatsAppMessages(300)
      const raw = (res?.items as any) || []
      const sanitized = sanitizeMessageList(raw)
      setMessages(sanitized)
    } catch (err: any) {
      console.error('Erro ao enviar mídia:', err)
      const msg = err?.data?.message || err?.message || 'Falha ao enviar arquivo via WhatsApp.'
      toast.error(msg)
    } finally {
      setSendingMedia(false)
    }
  }

  // Enviar áudio gravado (voice note)
  const handleSendVoiceNote = async (audioBlob: Blob, durationSec: number) => {
    if (!activeThread) return

    setSendingAudio(true)
    try {
      const base64Data = await fileToBase64(audioBlob)

      const payload = {
        phone: activeThread.phone,
        client_id: activeThread.client_id,
        contact_name: activeThread.contact_name,
        content: `Áudio (${durationSec}s)`,
        media_type: 'voice' as const,
        media_base64: base64Data,
        file_name: `audio_${Date.now()}.ogg`,
        mimetype: audioBlob.type || 'audio/ogg;codecs=opus',
        media_size: audioBlob.size,
      }

      await api.sendWhatsAppDirect(payload)
      toast.success('Mensagem de voz enviada com sucesso!')
      setIsRecordingAudio(false)

      // Recarregar mensagens
      const res = await api.getAllWhatsAppMessages(300)
      const raw = (res?.items as any) || []
      const sanitized = sanitizeMessageList(raw)
      setMessages(sanitized)
    } catch (err: any) {
      console.error('Erro ao enviar áudio:', err)
      const msg = err?.data?.message || err?.message || 'Falha ao enviar mensagem de voz.'
      toast.error(msg)
    } finally {
      setSendingAudio(false)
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

  // 3.1. Gerar Resumo do Histórico do Cliente com Ô Vila!
  const handleGenerateSummary = async () => {
    if (!activeThread) return
    setGeneratingSummary(true)
    setSummaryError(null)
    try {
      const messagesText = activeMessages
        .slice(-15)
        .map((m) => `${m.direction === 'inbound' ? 'Cliente' : 'Escritório'}: ${m.content}`)
        .join('\n')

      const prompt = `Você é o assistente contábil Ô Vila!. Por favor, elabore um resumo executivo desta conversa do WhatsApp:
Cliente: ${activeThread.contact_name} (${activeThread.phone})
Histórico recente das mensagens:
${messagesText}

Estruture sua resposta estritamente com:
1. PONTOS PRINCIPAIS TRATADOS
2. PENDÊNCIAS / DEMANDAS EM ABERTO
3. SENTIMENTO / TOM DO CLIENTE (Tranquilo, Urgente, Insatisfeito, etc.)
Mantenha tom profissional, conciso e objetivo.`

      const summary = await oVilaAgentService.askAgentDirect(prompt)
      setConversationSummary(summary)

      // Registrar transparência de uso (Governança 2.3)
      await aiGovernanceService.logAIUsage({
        clientId: activeThread.client_id,
        actionType: 'conversation_summary',
        accessedData: {
          phone: activeThread.phone,
          name: activeThread.contact_name,
          messages_count: activeMessages.length,
        },
        inputSummary: `Resumo solicitado da conversa com ${activeThread.contact_name}`,
        outputSummary: summary.slice(0, 500),
      })

      toast.success('Resumo gerado pelo Ô Vila!')
    } catch (err: any) {
      console.warn('Erro ao gerar resumo com IA:', err)
      setSummaryError(err?.message || 'Falha ao consultar assistente Ô Vila. Tente novamente.')
    } finally {
      setGeneratingSummary(false)
    }
  }

  // 3.2. Gerar Checklist de Pendências do Cliente (faturas, documentos, agenda)
  const handleGenerateChecklist = async () => {
    if (!activeThread) return
    setGeneratingChecklist(true)
    setChecklistError(null)
    try {
      // Buscar dados reais do cliente no sistema se vinculado
      let faturasInfo = 'Nenhuma fatura pendente localizada'
      let docsInfo = 'Nenhum documento pendente localizado'

      if (activeThread.client_id) {
        try {
          const invs = await pb.collection('invoices').getList(1, 5, {
            filter: `client_id = "${activeThread.client_id}" && (status = 'pendente' || status = 'em_atraso' || status = 'parcial')`,
            sort: 'due_date',
            requestKey: null,
          })
          if (invs.items.length > 0) {
            faturasInfo = invs.items
              .map(
                (i) => `Fatura #${i.invoice_number || i.id}: R$ ${i.amount} (Venc: ${i.due_date})`,
              )
              .join('; ')
          }

          const docs = await pb.collection('documents').getList(1, 5, {
            filter: `client_id = "${activeThread.client_id}" && status = 'ativo'`,
            sort: '-created',
            requestKey: null,
          })
          if (docs.items.length > 0) {
            docsInfo = docs.items
              .map(
                (d) =>
                  `Doc: ${d.name} (${d.type || 'Geral'}${d.expiry_date ? ', expira em ' + d.expiry_date : ''})`,
              )
              .join('; ')
          }
        } catch {
          /* intentionally ignored */
        }
      }

      const prompt = `Você é o assistente contábil Ô Vila!. Gere um CHECKLIST DE PENDÊNCIAS em formato de rascunho revisável para a equipe contábil sobre este cliente:
Cliente: ${activeThread.contact_name} (${activeThread.phone})
Dados do sistema:
- Faturas em aberto: ${faturasInfo}
- Documentos recentes: ${docsInfo}
- Contexto da última mensagem: "${activeThread.last_message}"

Instruções:
- Apresente um checklist de itens para o escritório ou para o cliente verificar.
- Destaque que este resultado é um RASCUNHO REVISÁVEL, necessitando de conferência humana antes de qualquer cobrança ou envio.
- Seja claro e pontual.`

      const checklist = await oVilaAgentService.askAgentDirect(prompt)
      setClientChecklist(checklist)

      // Registrar transparência de uso (Governança 2.3)
      await aiGovernanceService.logAIUsage({
        clientId: activeThread.client_id,
        actionType: 'pending_checklist',
        accessedData: {
          client_id: activeThread.client_id,
          phone: activeThread.phone,
          consulted_invoices: faturasInfo,
          consulted_docs: docsInfo,
        },
        inputSummary: `Checklist de pendências para ${activeThread.contact_name}`,
        outputSummary: checklist.slice(0, 500),
      })

      toast.success('Checklist de pendências formulado pelo Ô Vila!')
    } catch (err: any) {
      console.warn('Erro ao gerar checklist com IA:', err)
      setChecklistError(err?.message || 'Falha ao formular checklist. Tente novamente.')
    } finally {
      setGeneratingChecklist(false)
    }
  }

  // 3.3. Sugerir Rascunho de Resposta no campo de texto
  const handleSuggestDraft = async () => {
    if (!activeThread) return
    setGeneratingDraft(true)
    setDraftError(null)
    try {
      const lastInbound = [...activeMessages].reverse().find((m) => m && m.direction === 'inbound')
      const clientQuery = lastInbound ? lastInbound.content : activeThread.last_message

      const prompt = `Você é o assistente contábil Ô Vila!. Sugira um rascunho de resposta para a equipe enviar a este cliente via WhatsApp.
Cliente: ${activeThread.contact_name}
Última mensagem do cliente: "${clientQuery}"

Regras obrigatórias:
- Responda apenas com o texto pronto para envio (sem saudações meta como "Aqui está uma sugestão:").
- Seja cordial, profissional e claro.
- Não invente valores nem prometa atos fiscais definitivos.
- Se a mensagem exigir documentos, peça gentilmente.`

      const draft = await oVilaAgentService.askAgentDirect(prompt)
      const cleanDraft = draft.trim().replace(/^["']|["']$/g, '')
      setReplyText(cleanDraft)

      // Registrar transparência de uso (Governança 2.3)
      await aiGovernanceService.logAIUsage({
        clientId: activeThread.client_id,
        actionType: 'response_draft',
        accessedData: {
          phone: activeThread.phone,
          name: activeThread.contact_name,
        },
        inputSummary: `Sugestão de resposta para: "${clientQuery?.slice(0, 200)}"`,
        outputSummary: cleanDraft.slice(0, 500),
      })

      toast.success('Rascunho sugerido no campo de texto! Revise antes de enviar.')
    } catch (err: any) {
      console.warn('Erro ao sugerir rascunho com IA:', err)
      setDraftError(err?.message || 'Falha ao sugerir resposta.')
      toast.error('Não foi possível obter sugestão da IA no momento.')
    } finally {
      setGeneratingDraft(false)
    }
  }

  // 3.4. Disparar resposta manual do agente de IA ("Responder com o agente")
  const handleTriggerAiReply = async () => {
    if (!activeThread) return
    const targetPhone = activeThread.phone
    if (!targetPhone) {
      toast.warning('Esta conversa não possui número de telefone válido para envio.')
      return
    }

    setTriggeringAiReply(true)
    const toastId = toast.loading('Acionando o agente Ô Vila! para responder no WhatsApp...')

    try {
      const res = await api.triggerWhatsAppAiReply({
        phone: targetPhone,
        client_id: activeThread.client_id,
        contact_id: activeThread.client_id,
        message_id: activeThread.messages?.[activeThread.messages.length - 1]?.id,
      })

      if (res && res.success) {
        toast.success(
          res.message || 'Resposta do agente gerada e enviada pelo WhatsApp com sucesso!',
          { id: toastId },
        )
        // Recarregar imediatamente as mensagens para exibir a resposta da IA na conversa
        await loadData()
      } else {
        const errMsg =
          res?.error ||
          'Não foi possível concluir o envio da resposta com o agente. Verifique a conexão com a Evolution API.'
        toast.error(errMsg, { id: toastId })
      }
    } catch (err: any) {
      console.error('[WhatsAppPage] Erro ao disparar resposta manual do agente:', err)
      const backendErr =
        err?.data?.error ||
        err?.response?.error ||
        err?.message ||
        'Falha ao acionar o agente de IA para responder.'
      toast.error(backendErr, { id: toastId })
    } finally {
      setTriggeringAiReply(false)
    }
  }

  // Executar Polling Manual ou Periódico na Evolution API
  const handleTriggerPoll = async (isManual = true) => {
    if (pollingActive) return
    setPollingActive(true)
    try {
      const res = await api.pollWhatsAppEvolution()
      if (res && res.success) {
        setLastPollTime(new Date().toISOString())
        if (res.imported_messages > 0) {
          toast.success(
            `Polling: ${res.imported_messages} nova(s) mensagem(ns) importada(s) da Evolution API!`,
          )
          await loadData()
        } else if (isManual) {
          toast.info(res.message || 'Nenhuma nova mensagem na Evolution API.')
        }
      } else if (isManual) {
        toast.warning(res?.message || 'Evolution API consultada.')
      }
    } catch (pollErr: any) {
      if (isManual) {
        console.warn('Erro ao consultar polling:', pollErr)
        toast.error('Falha ao consultar a Evolution API.')
      }
    } finally {
      setPollingActive(false)
    }
  }

  // Polling automático no cliente (resiliência contra webhooks falhos)
  useEffect(() => {
    if (!pollingEnabledState || pollingIntervalSec < 10) return
    const intervalMs = Math.max(10, pollingIntervalSec) * 1000
    const timer = setInterval(() => {
      // Disparar polling silencioso de background
      handleTriggerPoll(false)
    }, intervalMs)

    return () => clearInterval(timer)
  }, [pollingEnabledState, pollingIntervalSec])

  // Salvar ajustes de polling da Evolution API
  const handleSavePollingConfig = async (enabled: boolean, intervalSeconds: number) => {
    try {
      setSavingPollingConfig(true)
      let cfgId = waConfig?.id
      if (!cfgId) {
        const freshList = await api.getWhatsAppConfig()
        if (Array.isArray(freshList) && freshList.length > 0) {
          cfgId = freshList[0].id
        }
      }

      const validatedInterval = Math.max(5, Math.min(3600, Number(intervalSeconds) || 60))
      const payload = {
        polling_enabled: enabled,
        polling_interval_seconds: validatedInterval,
      }

      if (cfgId) {
        const updated = await api.updateWhatsAppConfig(cfgId, payload)
        setWaConfig(updated)
      } else {
        const created = await api.createWhatsAppConfig({
          ...payload,
          provider: 'gateway',
          is_active: true,
        })
        setWaConfig(created)
      }

      setPollingEnabledState(enabled)
      setPollingIntervalSec(intervalSeconds)
      setPollingSettingsOpen(false)
      toast.success('Configurações de polling atualizadas com sucesso!')
    } catch (err: any) {
      console.error('Erro ao salvar configuração de polling:', err)
      toast.error('Erro ao salvar preferências de polling.')
    } finally {
      setSavingPollingConfig(false)
    }
  }

  // Sincronizar Histórico de Conversas via backend
  const handleSyncHistory = async () => {
    if (syncing) return
    setSyncing(true)
    setSyncFeedback(null)

    try {
      toast.info('Iniciando sincronização com o WhatsApp...')
      const res = await api.syncWhatsAppHistory()

      if (res && res.success) {
        setSyncFeedback({
          type: res.imported_messages > 0 ? 'success' : 'info',
          message: res.message || 'Sincronização concluída com sucesso.',
        })
        if (res.imported_messages > 0) {
          toast.success(res.message)
        } else {
          toast.info(res.message)
        }
        // Recarregar mensagens na tela
        await loadData()
      } else {
        const errMsg =
          (res && (res.message || res.error)) ||
          'Falha ao sincronizar histórico. Verifique a conexão com a Evolution API.'
        setSyncFeedback({
          type: 'error',
          message: errMsg,
        })
        toast.error(errMsg)
      }
    } catch (err: any) {
      console.error('Erro na sincronização WhatsApp:', err)
      // Extrair detalhes úteis da resposta sem expor credenciais
      const endpoint = err?.data?.endpoint || err?.data?.last_endpoint || ''
      const rawDetail = err?.data?.error || err?.data?.message || err?.message || ''
      let msg = rawDetail || 'Não foi possível conectar ao servidor para sincronizar o WhatsApp.'
      if (endpoint && !msg.includes(endpoint)) {
        msg = `[${endpoint}] ${msg}`
      }
      setSyncFeedback({
        type: 'error',
        message: msg,
      })
      toast.error(msg)
    } finally {
      setSyncing(false)
    }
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
      const cleanDigits = normalizePhone(quickClientPhone)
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

      // Atualizar todas as mensagens deste número com o novo client_id e classificação = cliente_atual
      const msgsToUpdate = messages.filter((m) => normalizePhone(m.phone) === cleanDigits)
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
    <div className="flex flex-col flex-1 min-h-0 w-full max-w-[1720px] mx-auto gap-2 overflow-hidden">
      {/* Barra superior de cabeçalho e Controles (Linha compacta otimizada) */}
      <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 shadow-xs shrink-0 flex flex-wrap items-center justify-between gap-2">
        {/* Título e Badges em formato compacto */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 bg-emerald-600 text-white rounded-lg shadow-xs shrink-0">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h1 className="text-base font-bold text-slate-900 tracking-tight truncate">
              Caixa de Entrada WhatsApp
            </h1>
            <Badge
              variant="outline"
              className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-semibold px-1.5 py-0 h-5"
            >
              Ô Vila!
            </Badge>
            {totalUnreadConversations > 0 && (
              <Badge className="bg-rose-500 hover:bg-rose-600 text-white text-[10px] font-bold px-1.5 h-5 animate-pulse">
                {totalUnreadConversations}{' '}
                {totalUnreadConversations === 1 ? 'não lida' : 'não lidas'}
              </Badge>
            )}
          </div>
        </div>

        {/* Linha discreta de controles: Atendimento Automático, Consultar API e Sincronizar Histórico */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap shrink-0 ml-auto">
          {/* Switch compacto Atendimento Automático IA */}
          <div
            className="flex items-center gap-1.5 bg-slate-50 border border-slate-200/90 rounded-md px-2 py-1"
            title={
              autoReplyEnabled
                ? 'Atendimento automático ativado pelo Ô Vila!. Clique para alternar.'
                : 'Clique para ligar o atendimento automático por IA.'
            }
          >
            <Bot
              className={`w-3.5 h-3.5 ${autoReplyEnabled ? 'text-emerald-600 animate-pulse' : 'text-slate-400'}`}
            />
            <span className="text-[11px] font-medium text-slate-700 hidden sm:inline">
              Atendimento Automático
            </span>
            <Switch
              checked={autoReplyEnabled}
              disabled={updatingAutoReply}
              onCheckedChange={handleToggleAutoReply}
              className="cursor-pointer scale-75 data-[state=checked]:bg-emerald-600 -mr-1"
              aria-label="Ativar ou desativar atendimento automático do Ô Vila"
            />
          </div>

          {/* Botão Consultar Evolution API */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleTriggerPoll(true)}
            disabled={pollingActive || loading}
            className="text-xs h-7 px-2.5 gap-1.5 border-blue-200 text-blue-900 bg-blue-50/70 hover:bg-blue-100 font-medium"
            title={`Consultar Evolution API agora buscando novas mensagens (Polling a cada ${pollingIntervalSec}s)`}
          >
            <RefreshCw
              className={`w-3 h-3 ${pollingActive ? 'animate-spin text-blue-600' : 'text-blue-700'}`}
            />
            <span className="hidden sm:inline">
              {pollingActive ? 'Consultando...' : 'Consultar API'}
            </span>
            <span className="sm:hidden">Consultar</span>
          </Button>

          {/* Botão Ajustes de Polling */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPollingSettingsOpen(true)}
            className="text-xs h-7 w-7 p-0 text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            title={`Frequência do polling: ${pollingIntervalSec}s (${pollingEnabledState ? 'Ativo' : 'Pausado'})`}
          >
            <Clock className="w-3.5 h-3.5" />
          </Button>

          {/* Botão Sincronizar Histórico */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleSyncHistory}
            disabled={syncing || loading}
            className="text-xs h-7 px-2.5 gap-1.5 border-emerald-200 text-emerald-800 bg-emerald-50/60 hover:bg-emerald-100 font-medium"
            title="Sincronizar histórico completo de conversas da Evolution API"
          >
            <DownloadCloud className={`w-3 h-3 ${syncing ? 'animate-bounce' : ''}`} />
            <span className="hidden md:inline">
              {syncing ? 'Sincronizando...' : 'Sincronizar Histórico'}
            </span>
            <span className="md:hidden">Sync</span>
          </Button>

          {/* Link para Configurações */}
          <Link to="/integracoes?tab=whatsapp">
            <Button
              variant="ghost"
              size="sm"
              className="text-xs h-7 w-7 p-0 text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              title="Configurações do WhatsApp e atendimento"
            >
              <Settings className="w-3.5 h-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Abas Superiores: Conversas vs Fila de Revisão Humana */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-1.5 shrink-0">
        <Button
          variant={mainViewTab === 'conversas' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setMainViewTab('conversas')}
          className={`text-xs gap-1.5 h-8 font-semibold ${
            mainViewTab === 'conversas'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          Conversas & Atendimento
        </Button>

        <Button
          variant={mainViewTab === 'fila_revisao' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => {
            setMainViewTab('fila_revisao')
            loadQueueCount()
          }}
          className={`text-xs gap-1.5 h-8 font-semibold relative ${
            mainViewTab === 'fila_revisao'
              ? 'bg-amber-600 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          Fila de Validação Humana
          {pendingQueueCount > 0 && (
            <Badge className="bg-rose-500 hover:bg-rose-600 text-white text-[10px] px-1.5 py-0 h-4 ml-1">
              {pendingQueueCount}
            </Badge>
          )}
        </Button>
      </div>

      {/* Banner de feedback da sincronização */}
      {syncFeedback && (
        <div
          className={`p-2.5 sm:p-3 rounded-lg border text-xs flex items-start justify-between gap-2 shrink-0 ${
            syncFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : syncFeedback.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-blue-50 border-blue-200 text-blue-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {syncFeedback.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <DownloadCloud className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span className="leading-snug">{syncFeedback.message}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSyncFeedback(null)}
            className="h-6 px-1.5 text-xs opacity-75 hover:opacity-100"
          >
            ✕
          </Button>
        </div>
      )}

      {/* Alerta de erro no carregamento se houver */}
      {loadError && (
        <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            className="h-7 text-xs border-amber-300 text-amber-900 bg-white"
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {mainViewTab === 'fila_revisao' ? (
        <div className="flex-1 min-h-0 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <AIActionQueuePanel onRefreshNeeded={loadQueueCount} />
        </div>
      ) : (
        /* Grid Principal: Lista de Conversas (Esquerda) + Chat da Conversa Ativa (Direita) */
        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 min-h-0 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          {/* Coluna Esquerda: Lista de Conversas (4 colunas no lg/xl, 5 no md, oculta em mobile se chat aberto) */}
          <div
            className={`md:col-span-5 lg:col-span-4 xl:col-span-4 border-r border-slate-200 flex flex-col h-full bg-slate-50/40 min-h-0 overflow-hidden ${
              mobileChatView ? 'hidden md:flex' : 'flex'
            }`}
          >
            {/* Barra de Busca e Filtros */}
            <div className="p-3 border-b border-slate-200 space-y-2.5 bg-white shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <Input
                  placeholder="Buscar conversa ou telefone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 text-xs h-8 bg-slate-50"
                />
              </div>
              {/* Filtros de Atendimento por Agente (IA) e Caixa de Entrada */}
              <div className="flex items-center gap-1 flex-wrap">
                <Button
                  variant={filterType === 'all' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setFilterType('all')}
                  className={`text-[11px] h-7 px-2.5 rounded-md ${
                    filterType === 'all'
                      ? 'bg-slate-900 text-white font-semibold'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Todas ({threads.length})
                </Button>

                {/* Filtro: Não Lidas */}
                <Button
                  variant={filterType === 'unread' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setFilterType('unread')}
                  className={`text-[11px] h-7 px-2.5 rounded-md gap-1 font-semibold ${
                    filterType === 'unread'
                      ? 'bg-blue-600 text-white'
                      : totalUnreadConversations > 0
                        ? 'text-blue-700 bg-blue-50/70 hover:bg-blue-100'
                        : 'text-slate-600 hover:bg-slate-100'
                  }`}
                  title="Conversas com mensagens recebidas ainda não abertas ativamente pelo atendente"
                >
                  <span>Não lidas</span>
                  {totalUnreadConversations > 0 && (
                    <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                      {totalUnreadConversations}
                    </span>
                  )}
                </Button>

                {/* 1. Atendidos pela IA */}
                <Button
                  variant={filterType === 'ai_completed' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setFilterType('ai_completed')}
                  className={`text-[11px] h-7 px-2.5 rounded-md gap-1 font-medium ${
                    filterType === 'ai_completed'
                      ? 'bg-purple-700 text-white font-semibold'
                      : 'text-slate-700 hover:bg-purple-50'
                  }`}
                  title="Conversas em que o Agente de IA já concluiu o fluxo de triagem/atendimento"
                >
                  <Bot className="w-3 h-3 text-purple-600 shrink-0" />
                  <span>Atendidos pela IA ({totalAiCompletedConversations})</span>
                </Button>

                {/* 2. Em Atendimento pela IA */}
                <Button
                  variant={filterType === 'ai_in_progress' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setFilterType('ai_in_progress')}
                  className={`text-[11px] h-7 px-2.5 rounded-md gap-1 font-medium ${
                    filterType === 'ai_in_progress'
                      ? 'bg-teal-700 text-white font-semibold'
                      : 'text-slate-700 hover:bg-teal-50'
                  }`}
                  title="Conversas ativas no momento em que a IA está interagindo diretamente com o cliente"
                >
                  <Sparkles className="w-3 h-3 text-teal-600 shrink-0" />
                  <span>Em Atendimento pela IA ({totalAiInProgressConversations})</span>
                </Button>

                {/* 3. Atendimento Humano / Pendente */}
                <Button
                  variant={filterType === 'human_pending' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setFilterType('human_pending')}
                  className={`text-[11px] h-7 px-2.5 rounded-md gap-1 font-medium ${
                    filterType === 'human_pending'
                      ? 'bg-amber-600 text-white font-semibold'
                      : 'text-slate-700 hover:bg-amber-50'
                  }`}
                  title="Conversas transferidas para atendentes humanos ou onde a IA está desativada"
                >
                  <UserCheck className="w-3 h-3 text-amber-600 shrink-0" />
                  <span>Atendimento Humano / Pendente ({totalHumanPendingConversations})</span>
                </Button>

                <Button
                  variant={filterType === 'clients' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setFilterType('clients')}
                  className={`text-[11px] h-7 px-2 rounded-md ${
                    filterType === 'clients'
                      ? 'bg-emerald-700 text-white font-semibold'
                      : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  Clientes
                </Button>
                <Button
                  variant={filterType === 'unregistered' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setFilterType('unregistered')}
                  className={`text-[11px] h-7 px-2 rounded-md ${
                    filterType === 'unregistered'
                      ? 'bg-slate-800 text-white font-semibold'
                      : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  Não Cadastrados
                </Button>
              </div>
            </div>

            {/* Lista de Threads com scroll interno independente */}
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden divide-y divide-slate-100">
              {loading && threads.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Carregando conversas...
                </div>
              ) : filteredThreads.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 space-y-1">
                  <MessageSquare className="w-8 h-8 mx-auto text-slate-300 mb-1" />
                  <p className="font-semibold text-slate-600">Nenhuma conversa encontrada</p>
                  <p className="text-[11px] text-slate-400">
                    {searchTerm
                      ? 'Nenhum resultado para a busca.'
                      : filterType === 'unread'
                        ? 'Todas as conversas foram lidas!'
                        : 'Mensagens recebidas pelo webhook aparecerão aqui.'}
                  </p>
                </div>
              ) : (
                filteredThreads.map((thread) => {
                  const isSelected = activeThread?.thread_id === thread.thread_id
                  const isClient =
                    thread.classification === 'cliente_atual' || Boolean(thread.client_id)
                  const isIdentified =
                    !isClient &&
                    (thread.messages
                      ? thread.messages.some(
                          (m) =>
                            m.status === 'identificado' ||
                            (m.meta as any)?.client_identified === true ||
                            (m.meta as any)?.validation_status === 'IDENTIFICADO',
                        )
                      : false)
                  const isUrgent = thread.priority === 'alta'
                  const hasUnread = thread.unread_count > 0

                  return (
                    <div
                      key={thread.thread_id || thread.phone || String(thread.contact_name)}
                      onClick={() => {
                        setSelectedThreadId(thread.thread_id)
                        setSendInlineError(null)
                        setMobileChatView(true)
                      }}
                      className={`p-3 cursor-pointer transition-colors relative border-l-4 ${
                        isSelected
                          ? 'bg-blue-50/80 border-l-blue-600'
                          : hasUnread
                            ? 'bg-emerald-50/40 border-l-emerald-600 font-semibold'
                            : isUrgent
                              ? 'border-l-rose-500 hover:bg-slate-100/70'
                              : isClient
                                ? 'border-l-emerald-500 hover:bg-slate-100/70'
                                : 'border-l-amber-500 hover:bg-slate-100/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {/* Identificação Clara do Contato: Nome Destacado e Telefone Formatado */}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-xs truncate ${
                                hasUnread
                                  ? 'font-black text-slate-950 text-[13px]'
                                  : 'font-bold text-slate-900'
                              }`}
                            >
                              {(() => {
                                const rawName = thread.contact_name
                                const isBad =
                                  !rawName ||
                                  rawName.trim().toLowerCase() === 'você' ||
                                  rawName.trim().toLowerCase() === 'voce' ||
                                  rawName.trim().toLowerCase() === 'interlocutor whatsapp'
                                return isBad
                                  ? formatPhoneBR(thread.phone) || 'Contato WhatsApp'
                                  : rawName
                              })()}
                            </span>
                            {/* Badges de classificação */}
                            {isClient ? (
                              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100 text-[10px] px-1.5 py-0 h-4 font-semibold">
                                Cliente
                              </Badge>
                            ) : isIdentified ? (
                              <Badge className="bg-blue-100 text-blue-800 border-blue-200 hover:bg-blue-100 text-[10px] px-1.5 py-0 h-4 font-semibold">
                                IDENTIFICADO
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
                            {/* Badge do estado de IA */}
                            {(() => {
                              const aiState = getThreadAiState(thread)
                              if (aiState === 'conversation_closed') {
                                return (
                                  <Badge
                                    variant="outline"
                                    className="bg-emerald-50 text-emerald-800 border-emerald-300 text-[9px] px-1.5 py-0 h-4 font-semibold flex items-center gap-0.5"
                                    title="Aguardando Cliente / Concluído (Silêncio Ativo)"
                                  >
                                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />{' '}
                                    Concluído
                                  </Badge>
                                )
                              }
                              if (aiState === 'ai_completed') {
                                return (
                                  <Badge
                                    variant="outline"
                                    className="bg-purple-50 text-purple-700 border-purple-200 text-[9px] px-1 py-0 h-4 font-semibold flex items-center gap-0.5"
                                    title="Atendido pela IA (Triagem concluída)"
                                  >
                                    <Bot className="w-2.5 h-2.5 text-purple-600" /> Atendido IA
                                  </Badge>
                                )
                              }
                              if (aiState === 'ai_in_progress') {
                                return (
                                  <Badge
                                    variant="outline"
                                    className="bg-teal-50 text-teal-700 border-teal-200 text-[9px] px-1 py-0 h-4 font-semibold flex items-center gap-0.5 animate-pulse"
                                    title="Em Atendimento pela IA"
                                  >
                                    <Sparkles className="w-2.5 h-2.5 text-teal-600" /> Em IA
                                  </Badge>
                                )
                              }
                              return (
                                <Badge
                                  variant="outline"
                                  className="bg-slate-100 text-slate-700 border-slate-200 text-[9px] px-1 py-0 h-4 font-medium"
                                  title="Atendimento Humano / Pendente"
                                >
                                  Humano
                                </Badge>
                              )
                            })()}
                          </div>
                          {/* Número de Telefone Formatado com Destaque (+55 XX XXXXX-XXXX) */}
                          <p className="text-[11px] font-semibold text-slate-600 font-mono mt-0.5 truncate tracking-tight">
                            {formatPhoneBR(thread.phone)}
                          </p>
                        </div>{' '}
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="text-[10px] text-slate-400 whitespace-nowrap">
                            {formatSafeTime(thread.last_message_at) || '-'}
                          </span>
                          {/* Badge de contador de mensagens não lidas nesta conversa */}
                          {hasUnread && (
                            <span className="inline-flex items-center justify-center min-w-4.5 h-4.5 px-1.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shadow-xs">
                              {thread.unread_count}
                            </span>
                          )}
                        </div>
                      </div>

                      <p
                        className={`text-xs truncate mt-1.5 flex items-center gap-1 ${
                          hasUnread ? 'text-slate-900 font-medium' : 'text-slate-600'
                        }`}
                      >
                        {thread.last_direction === 'inbound' ? (
                          <ArrowDownLeft className="w-3 h-3 text-blue-600 shrink-0" />
                        ) : (
                          <ArrowUpRight className="w-3 h-3 text-emerald-600 shrink-0" />
                        )}
                        <span className="truncate">
                          {thread.last_message || '[Mensagem vazia]'}
                        </span>
                      </p>
                    </div>
                  )
                })
              )}
            </div>
          </div>

          {/* Coluna Direita: Conversa Ativa e Caixa de Resposta (8 colunas no lg/xl, 7 no md, visível se chat ativo no mobile) */}
          <div
            className={`md:col-span-7 lg:col-span-8 xl:col-span-8 flex flex-col h-full bg-slate-50/20 min-h-0 overflow-hidden ${
              !mobileChatView ? 'hidden md:flex' : 'flex'
            }`}
          >
            {activeThread ? (
              <>
                {/* Header da Conversa: Linha horizontal única compacta (Nome, Telefone, Status + Ações de IA e Cadastro) */}
                <div className="px-3 py-2 border-b border-slate-200 bg-white flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {/* Botão Voltar para lista em mobile */}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setMobileChatView(false)}
                      className="md:hidden h-7 w-7 text-slate-700 shrink-0 -ml-1"
                      title="Voltar para lista de conversas"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </Button>

                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 shadow-xs ${
                        activeThread.classification === 'cliente_atual'
                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                          : 'bg-amber-100 text-amber-900 border border-amber-200'
                      }`}
                    >
                      {getSafeInitials(activeThread.contact_name)}
                    </div>
                    <div className="min-w-0 flex items-center gap-2 flex-wrap">
                      {/* Nome do Contato */}
                      <h2 className="text-sm font-bold text-slate-900 truncate max-w-[200px] sm:max-w-[260px] md:max-w-[320px]">
                        {(() => {
                          const rawName = activeThread.contact_name
                          const isBad =
                            !rawName ||
                            rawName.trim().toLowerCase() === 'você' ||
                            rawName.trim().toLowerCase() === 'voce' ||
                            rawName.trim().toLowerCase() === 'interlocutor whatsapp'
                          return isBad
                            ? formatPhoneBR(activeThread.phone) || 'Contato WhatsApp'
                            : rawName
                        })()}
                      </h2>

                      {/* Telefone Formatado */}
                      <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 shrink-0">
                        {formatPhoneBR(activeThread.phone)}
                      </span>

                      {/* Badge Cliente / IDENTIFICADO / Não Cadastrado */}
                      {activeThread.classification === 'cliente_atual' ? (
                        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px] font-semibold px-1.5 py-0 h-4.5">
                          Cliente
                        </Badge>
                      ) : activeThread.messages &&
                        activeThread.messages.some(
                          (m) =>
                            m.status === 'identificado' ||
                            (m.meta as any)?.client_identified === true ||
                            (m.meta as any)?.validation_status === 'IDENTIFICADO',
                        ) ? (
                        <Badge className="bg-blue-100 text-blue-800 border-blue-200 text-[10px] font-semibold px-1.5 py-0 h-4.5">
                          IDENTIFICADO
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px] font-semibold px-1.5 py-0 h-4.5">
                          Não Cadastrado
                        </Badge>
                      )}

                      {/* Estado do atendimento por IA / Encerramento */}
                      {(() => {
                        const state = getThreadAiState(activeThread)
                        if (state === 'conversation_closed') {
                          return (
                            <Badge
                              variant="outline"
                              className="bg-emerald-50 text-emerald-800 border-emerald-300 text-[10px] font-medium px-2 py-0 h-4.5 inline-flex items-center gap-1 shadow-2xs"
                              title="Conversa encerrada e IA em silêncio ativo. Uma nova mensagem do cliente reabre o fluxo."
                            >
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span>Aguardando Cliente / Concluído</span>
                            </Badge>
                          )
                        }
                        if (state === 'ai_completed') {
                          return (
                            <Badge
                              variant="outline"
                              className="bg-purple-50 text-purple-700 border-purple-200 text-[10px] px-1.5 py-0 h-4.5"
                            >
                              <Bot className="w-3 h-3 mr-1 text-purple-600" /> Atendido pela IA
                            </Badge>
                          )
                        }
                        if (state === 'ai_in_progress') {
                          return (
                            <Badge
                              variant="outline"
                              className="bg-teal-50 text-teal-700 border-teal-200 text-[10px] px-1.5 py-0 h-4.5 animate-pulse"
                            >
                              <Sparkles className="w-3 h-3 mr-1 text-teal-600" /> Em Atendimento
                              pela IA
                            </Badge>
                          )
                        }
                        return (
                          <Badge
                            variant="outline"
                            className="bg-amber-50 text-amber-800 border-amber-200 text-[10px] px-1.5 py-0 h-4.5"
                          >
                            <UserCheck className="w-3 h-3 mr-1 text-amber-600" /> Humano
                          </Badge>
                        )
                      })()}
                    </div>
                  </div>

                  {/* Ações da conversa agrupadas em linha compacta */}
                  <div className="flex items-center gap-1.5 ml-auto shrink-0">
                    {/* Menu Dropdown de Ações Rápidas de IA (Responder com agente, Resumir, Checklist, Pauta) */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={triggeringAiReply}
                          className="text-xs h-7 px-2.5 gap-1 border-purple-200 text-purple-800 bg-purple-50/60 hover:bg-purple-100 font-medium"
                          title="Ações de Inteligência Artificial com Ô Vila!"
                        >
                          {triggeringAiReply ? (
                            <RefreshCw className="w-3 h-3 animate-spin text-purple-600" />
                          ) : generatingSummary || generatingChecklist ? (
                            <RefreshCw className="w-3 h-3 animate-spin text-purple-600" />
                          ) : (
                            <Sparkles className="w-3 h-3 text-purple-600" />
                          )}
                          <span>{triggeringAiReply ? 'Respondendo...' : 'Ações de IA'}</span>
                          <ChevronDown className="w-3 h-3 opacity-60" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-64 text-xs">
                        <DropdownMenuLabel className="text-[11px] text-slate-500 font-medium">
                          Assistente Ô Vila!
                        </DropdownMenuLabel>
                        <DropdownMenuItem
                          onClick={handleTriggerAiReply}
                          disabled={triggeringAiReply || !activeThread?.phone}
                          className="cursor-pointer gap-2 py-2 text-emerald-950 hover:bg-emerald-50 focus:bg-emerald-50"
                        >
                          {triggeringAiReply ? (
                            <RefreshCw className="w-3.5 h-3.5 text-emerald-600 animate-spin shrink-0" />
                          ) : (
                            <Bot className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          )}
                          <div className="flex flex-col">
                            <span className="font-semibold text-emerald-900 flex items-center gap-1.5">
                              Responder com IA
                              <Badge
                                variant="outline"
                                className="text-[9px] px-1 py-0 h-4 border-emerald-300 text-emerald-700 bg-emerald-50"
                              >
                                Envio Real
                              </Badge>
                            </span>
                            <span className="text-[10px] text-slate-500">
                              Gera e envia a resposta do agente agora
                            </span>
                          </div>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={handleGenerateSummary}
                          disabled={
                            generatingSummary || activeMessages.length === 0 || triggeringAiReply
                          }
                          className="cursor-pointer gap-2 py-1.5 text-purple-900"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                          <div className="flex flex-col">
                            <span className="font-medium">Resumir conversa</span>
                            <span className="text-[10px] text-slate-400">
                              Síntese rápida dos pontos tratados
                            </span>
                          </div>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={handleGenerateChecklist}
                          disabled={generatingChecklist || triggeringAiReply}
                          className="cursor-pointer gap-2 py-1.5 text-blue-900"
                        >
                          <CheckSquareIcon className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <div className="flex flex-col">
                            <span className="font-medium">Checklist de pendências</span>
                            <span className="text-[10px] text-slate-400">
                              Pendências fiscais e documentais
                            </span>
                          </div>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => setPautaModalOpen(true)}
                          disabled={triggeringAiReply}
                          className="cursor-pointer gap-2 py-1.5 text-emerald-900"
                        >
                          <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <div className="flex flex-col">
                            <span className="font-medium">Gerar Pauta Reunião</span>
                            <span className="text-[10px] text-slate-400">
                              Pauta com base no histórico e faturas
                            </span>
                          </div>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>

                    {/* Botão Cadastrar como Cliente quando não cadastrado */}
                    {activeThread.classification !== 'cliente_atual' && !activeThread.client_id && (
                      <Button
                        size="sm"
                        onClick={() => handleOpenQuickClient(activeThread)}
                        className="bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1 h-7 px-2.5 shadow-2xs font-medium"
                      >
                        <UserPlus className="w-3 h-3" />
                        <span className="hidden sm:inline">Cadastrar</span>
                      </Button>
                    )}
                    {activeThread.client_id && (
                      <Link to="/usuarios">
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs h-7 px-2 gap-1 border-slate-300 text-slate-700"
                          title="Ver cadastro do cliente"
                        >
                          <User className="w-3 h-3" />
                          <span className="hidden sm:inline">Cadastro</span>
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>

                {/* Alertas de erro inline compactos (nunca derrubam a página) */}
                {sendInlineError && (
                  <div className="mx-3 mt-1.5 p-2 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-start justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>
                        <strong>Erro ao enviar:</strong> {sendInlineError}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSendInlineError(null)}
                      className="h-5 px-1 text-xs text-rose-700 hover:bg-rose-100"
                    >
                      ✕
                    </Button>
                  </div>
                )}

                {summaryError && (
                  <div className="mx-3 mt-1.5 p-2 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-800 flex items-center justify-between gap-2 shrink-0">
                    <span>{summaryError}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSummaryError(null)}
                      className="h-5 px-1 text-xs"
                    >
                      ✕
                    </Button>
                  </div>
                )}

                {checklistError && (
                  <div className="mx-3 mt-1.5 p-2 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-800 flex items-center justify-between gap-2 shrink-0">
                    <span>{checklistError}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setChecklistError(null)}
                      className="h-5 px-1 text-xs"
                    >
                      ✕
                    </Button>
                  </div>
                )}

                {draftError && (
                  <div className="mx-3 mt-1.5 p-2 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-800 flex items-center justify-between gap-2 shrink-0">
                    <span>{draftError}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDraftError(null)}
                      className="h-5 px-1 text-xs"
                    >
                      ✕
                    </Button>
                  </div>
                )}

                {/* Painel do Resumo da Conversa (IA) compacto */}
                {conversationSummary && (
                  <div className="mx-3 mt-1.5 p-2.5 bg-purple-50/70 border border-purple-200 rounded-lg text-xs space-y-1.5 shrink-0 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-purple-950 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                        Resumo da Conversa &bull; Ô Vila!
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setConversationSummary(null)}
                        className="h-5 px-1.5 text-xs text-purple-700 hover:bg-purple-100"
                      >
                        ✕ Fechar
                      </Button>
                    </div>
                    <div className="text-slate-800 max-h-36 overflow-y-auto whitespace-pre-wrap leading-relaxed bg-white/80 p-2 rounded border border-purple-100 font-sans">
                      {conversationSummary}
                    </div>
                  </div>
                )}

                {/* Painel do Checklist de Pendências (IA) compacto */}
                {clientChecklist && (
                  <div className="mx-3 mt-1.5 p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg text-xs space-y-1.5 shrink-0 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-blue-950 flex items-center gap-1.5">
                        <CheckSquareIcon className="w-3.5 h-3.5 text-blue-600" />
                        Checklist de Pendências (Rascunho Revisável)
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setClientChecklist(null)}
                        className="h-5 px-1.5 text-xs text-blue-700 hover:bg-blue-100"
                      >
                        ✕ Fechar
                      </Button>
                    </div>
                    <div className="text-slate-800 max-h-36 overflow-y-auto whitespace-pre-wrap leading-relaxed bg-white/80 p-2 rounded border border-blue-100 font-sans">
                      {clientChecklist}
                    </div>
                    <p className="text-[10px] text-blue-700 italic">
                      * Rascunho gerado pela IA. Conferência humana mandatória.
                    </p>
                  </div>
                )}

                {/* Área de Mensagens (Thread) com flex-1, overflow-y-auto e espaçamento otimizado */}
                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2.5 sm:p-3 space-y-2.5 bg-slate-50/40">
                  {/* Botão de carregar histórico anterior se houver mais mensagens */}
                  {hasMoreMessages && (
                    <div className="flex justify-center pb-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setChatPageSize((prev) => prev + 50)}
                        className="text-xs h-7 gap-1.5 border-slate-300 text-slate-700 bg-white shadow-2xs hover:bg-slate-100"
                      >
                        <Clock className="w-3 h-3 text-slate-500" />
                        Carregar mensagens anteriores (
                        {activeMessagesAll.length - activeMessages.length} restantes)
                      </Button>
                    </div>
                  )}

                  {activeMessages.map((msg, idx) => {
                    if (!msg) return null

                    // Tolerância total a dados incompletos: direção padrão é inbound por segurança
                    const isInbound =
                      msg.direction === 'inbound' ||
                      (!msg.direction && msg.direction !== 'outbound')
                    const isAiReply =
                      Boolean(msg.meta?.auto_reply) ||
                      msg.meta?.origin === 'ai_agent' ||
                      msg.meta?.origin === 'ai_auto_reply'
                    const displayTime = msg.message_time || msg.created
                    const timeStr = formatSafeTime(displayTime)
                    const contentText = getSafeText(msg.content)
                    const attachInfo = detectAttachment(contentText)

                    // Cálculo de separador de data quando a mensagem for de um dia diferente da anterior
                    const msgDayKey = (displayTime || '').slice(0, 10)
                    const prevMsgTime =
                      idx > 0
                        ? activeMessages[idx - 1]?.message_time ||
                          activeMessages[idx - 1]?.created ||
                          ''
                        : ''
                    const prevMsgDayKey = prevMsgTime.slice(0, 10)
                    const showDateSeparator =
                      idx === 0 || (msgDayKey && msgDayKey !== prevMsgDayKey)
                    const dateSeparatorLabel = showDateSeparator
                      ? formatMessageDateSeparator(displayTime)
                      : ''

                    return (
                      <div key={msg.id || `msg_${idx}`} className="space-y-3">
                        {/* Separador visual de data */}
                        {showDateSeparator && dateSeparatorLabel && (
                          <div className="flex items-center justify-center my-3">
                            <span className="px-3 py-0.5 text-[10px] font-semibold text-slate-500 bg-white/90 border border-slate-200/80 rounded-full shadow-2xs">
                              {dateSeparatorLabel}
                            </span>
                          </div>
                        )}

                        {/* Linha da Mensagem: Cliente à ESQUERDA, Equipe à DIREITA */}
                        <div
                          className={`flex items-end gap-2 ${
                            isInbound ? 'justify-start' : 'justify-end'
                          }`}
                        >
                          {/* Avatar do cliente à esquerda quando inbound */}
                          {isInbound && (
                            <div
                              className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-[10px] font-bold shrink-0 shadow-2xs"
                              title={(() => {
                                const n = msg.contact_name || activeThread.contact_name
                                const isBad =
                                  !n ||
                                  n.trim().toLowerCase() === 'você' ||
                                  n.trim().toLowerCase() === 'voce'
                                return isBad ? formatPhoneBR(activeThread.phone) || 'Cliente' : n
                              })()}
                            >
                              {getSafeInitials(
                                (() => {
                                  const n = msg.contact_name || activeThread.contact_name
                                  const isBad =
                                    !n ||
                                    n.trim().toLowerCase() === 'você' ||
                                    n.trim().toLowerCase() === 'voce'
                                  return isBad ? formatPhoneBR(activeThread.phone) || 'Cliente' : n
                                })(),
                              )}
                            </div>
                          )}
                          {/* Bolha da Mensagem */}
                          <div
                            className={`max-w-[88%] sm:max-w-[80%] lg:max-w-[75%] rounded-2xl px-3.5 sm:px-4 py-2.5 text-xs shadow-xs space-y-1.5 transition-shadow break-words ${
                              isInbound
                                ? 'bg-white text-slate-900 border border-slate-200 rounded-bl-xs'
                                : isAiReply
                                  ? 'bg-teal-700 text-white rounded-br-xs'
                                  : 'bg-blue-900 text-white rounded-br-xs'
                            }`}
                          >
                            {/* Cabeçalho da bolha: Remetente e Horário */}
                            <div
                              className={`flex items-center justify-between gap-3 text-[10px] pb-0.5 border-b ${
                                isInbound
                                  ? 'text-slate-500 border-slate-100'
                                  : isAiReply
                                    ? 'text-teal-100 border-teal-600/50'
                                    : 'text-blue-100 border-blue-800/60'
                              }`}
                            >
                              <span className="font-semibold flex items-center gap-1 truncate">
                                {isInbound ? (
                                  (() => {
                                    const n = msg.contact_name || activeThread.contact_name
                                    const isBad =
                                      !n ||
                                      n.trim().toLowerCase() === 'você' ||
                                      n.trim().toLowerCase() === 'voce' ||
                                      n.trim().toLowerCase() === 'interlocutor whatsapp'
                                    return isBad
                                      ? formatPhoneBR(activeThread.phone) || 'Cliente'
                                      : n
                                  })()
                                ) : isAiReply ? (
                                  <>
                                    <Bot className="w-3 h-3 text-teal-200" />
                                    <span>
                                      {msg.meta?.agent === 'agente-atendimento'
                                        ? 'Agente de Atendimento (IA)'
                                        : msg.meta?.agent === 'o-vila'
                                          ? 'Ô Vila! Operacional (IA)'
                                          : 'Atendimento Automático (IA)'}
                                    </span>
                                  </>
                                ) : (
                                  'Você'
                                )}
                              </span>

                              <span className="flex items-center gap-1 shrink-0 font-mono">
                                <span>{timeStr || '-'}</span>
                                {/* Check de entrega (check-check) APENAS nas mensagens nossas enviadas */}
                                {!isInbound && (
                                  <CheckCheck className="w-3 h-3 text-emerald-300 inline" />
                                )}
                              </span>
                            </div>

                            {/* Conteúdo da mensagem: Áudio, Imagem, Vídeo, Documento ou Texto */}
                            {(() => {
                              // Extrair URL ou base64 de mídia quando disponível
                              const mediaUrl =
                                (msg.media_file ? pb.files.getURL(msg, msg.media_file) : null) ||
                                msg.meta?.media_data_uri ||
                                msg.meta?.media_url ||
                                null

                              const isAudioOrVoice =
                                msg.media_type === 'voice' ||
                                msg.media_type === 'audio' ||
                                (contentText &&
                                  (contentText.toLowerCase().startsWith('[áudio') ||
                                    contentText.toLowerCase().startsWith('[audio') ||
                                    contentText.toLowerCase().startsWith('[mensagem de voz') ||
                                    contentText.toLowerCase().includes('.ogg') ||
                                    contentText.toLowerCase().includes('.opus') ||
                                    contentText.toLowerCase().includes('.mp3') ||
                                    contentText.toLowerCase().includes('.wav')))

                              const isImage =
                                msg.media_type === 'image' ||
                                (contentText &&
                                  (contentText.toLowerCase().startsWith('[imagem') ||
                                    /\.(jpe?g|png|webp)$/i.test(contentText.trim())))

                              const isVideo =
                                msg.media_type === 'video' ||
                                (contentText &&
                                  (contentText.toLowerCase().startsWith('[vídeo') ||
                                    contentText.toLowerCase().startsWith('[video') ||
                                    /\.(mp4|3gp|mov)$/i.test(contentText.trim())))

                              const isDoc =
                                msg.media_type === 'document' ||
                                attachInfo.isFile ||
                                (contentText &&
                                  (contentText.toLowerCase().startsWith('[documento') ||
                                    /\.(pdf|docx?|xlsx?|pptx?|txt|csv|zip)$/i.test(
                                      contentText.trim(),
                                    )))

                              // Caso 1: Mensagem de Áudio / Mensagem de Voz
                              if (isAudioOrVoice) {
                                return (
                                  <div className="space-y-1 py-0.5">
                                    <WhatsAppAudioPlayer
                                      src={mediaUrl}
                                      variant={isInbound ? 'inbound' : 'outbound'}
                                      title={msg.media_name || contentText || 'Mensagem de voz'}
                                    />
                                    {/* Opção consistente de download do áudio */}
                                    <WhatsAppMediaAttachmentBubble
                                      mediaType="audio"
                                      mediaUrl={mediaUrl}
                                      mediaName={msg.media_name || 'audio_whatsapp.ogg'}
                                      mediaSize={msg.media_size}
                                      caption={msg.meta?.caption}
                                      isInbound={isInbound}
                                      isAiReply={isAiReply}
                                      messageId={msg.id}
                                      onRequestFetchMedia={handleRequestFetchMedia}
                                    />
                                  </div>
                                )
                              }

                              // Caso 2: Imagem
                              if (isImage) {
                                return (
                                  <WhatsAppMediaAttachmentBubble
                                    mediaType="image"
                                    mediaUrl={mediaUrl}
                                    mediaName={msg.media_name || 'imagem.jpg'}
                                    mediaSize={msg.media_size}
                                    caption={
                                      msg.meta?.caption ||
                                      (contentText && !contentText.startsWith('[Imagem]')
                                        ? contentText
                                        : undefined)
                                    }
                                    isInbound={isInbound}
                                    isAiReply={isAiReply}
                                    messageId={msg.id}
                                    onOpenViewer={(src, title) =>
                                      handleOpenImageViewer(
                                        src,
                                        title,
                                        isInbound
                                          ? msg.contact_name || activeThread.contact_name
                                          : 'Equipe Ô Vila!',
                                        timeStr,
                                      )
                                    }
                                    onRequestFetchMedia={handleRequestFetchMedia}
                                  />
                                )
                              }

                              // Caso 3: Documento (PDF, DOCX, XLS, CSV, ZIP, etc.)
                              if (isDoc) {
                                const docName = msg.media_name || attachInfo.fileName || contentText
                                return (
                                  <WhatsAppMediaAttachmentBubble
                                    mediaType="document"
                                    mediaUrl={mediaUrl}
                                    mediaName={docName}
                                    mediaSize={msg.media_size}
                                    caption={
                                      msg.meta?.caption && msg.meta.caption !== docName
                                        ? msg.meta.caption
                                        : undefined
                                    }
                                    isInbound={isInbound}
                                    isAiReply={isAiReply}
                                    messageId={msg.id}
                                    onRequestFetchMedia={handleRequestFetchMedia}
                                  />
                                )
                              }

                              // Caso 4: Texto regular
                              return (
                                <p className="whitespace-pre-wrap leading-relaxed text-[12px] break-words font-sans">
                                  {contentText || '[Mensagem sem texto]'}
                                </p>
                              )
                            })()}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* Caixa de Entrada de Resposta & Envio de Documentos / Áudio (Rodapé Compacto) */}
                <div className="p-2 sm:p-2.5 bg-white border-t border-slate-200 shrink-0 space-y-1.5">
                  {/* Input invisível para seleção de anexos (todos os formatos aceitos pelo WhatsApp) */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    accept={WHATSAPP_INPUT_ACCEPT}
                    onChange={handleFileSelect}
                  />

                  {/* Estado 1: Modal/Caixa de prévia e confirmação de arquivo anexo */}
                  {pendingMediaFile && pendingMediaValidation && (
                    <MediaPreviewDialog
                      validation={pendingMediaValidation}
                      previewUrl={pendingMediaPreviewUrl}
                      sending={sendingMedia}
                      onConfirmSend={handleConfirmSendMedia}
                      onCancel={handleCancelMedia}
                    />
                  )}

                  {/* Estado 2: Gravador de voz ativo */}
                  {isRecordingAudio && (
                    <AudioRecorderBar
                      onAudioReady={handleSendVoiceNote}
                      onCancel={() => setIsRecordingAudio(false)}
                      sending={sendingAudio}
                    />
                  )}

                  {/* Estado 3: Composer padrão com botões de Anexo (clipe), Microfone e Envio */}
                  {!pendingMediaFile && !isRecordingAudio && (
                    <form onSubmit={handleSendMessage} className="space-y-1.5">
                      <div className="relative flex items-center gap-1">
                        {/* Botão de Anexo (Clipe) */}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={sending || sendingMedia || sendingAudio}
                          className="h-8 w-8 p-0 rounded-full text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 shrink-0 transition-colors"
                          title="Anexar documento, imagem, vídeo ou áudio (PDF, DOCX, XLS, ZIP, JPG, MP4, etc.)"
                        >
                          <Paperclip className="w-4 h-4" />
                        </Button>

                        {/* Botão de Gravação de Áudio (Microfone) */}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setIsRecordingAudio(true)}
                          disabled={sending || sendingMedia || sendingAudio}
                          className="h-8 w-8 p-0 rounded-full text-slate-500 hover:text-rose-600 hover:bg-rose-50 shrink-0 transition-colors"
                          title="Gravar mensagem de voz (WhatsApp Voice Note)"
                        >
                          <Mic className="w-4 h-4" />
                        </Button>

                        {/* Campo de Texto auto-expansível para digitação da resposta */}
                        <Textarea
                          placeholder={`Responder para ${activeThread.contact_name || 'contato'}... (Enter para enviar)`}
                          value={replyText}
                          onChange={(e) => {
                            setReplyText(e.target.value)
                            // Auto-expansão controlada de altura
                            e.target.style.height = 'auto'
                            e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`
                          }}
                          rows={1}
                          style={{ minHeight: '36px', maxHeight: '120px' }}
                          className="text-xs py-2 px-3 resize-none bg-slate-50 border-slate-200 focus-visible:ring-1 focus-visible:ring-slate-900 flex-1 min-w-0 leading-relaxed overflow-y-auto"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault()
                              handleSendMessage(e)
                            }
                          }}
                        />
                      </div>

                      {/* Feedback de erro de envio inline se houver */}
                      {sendInlineError && (
                        <div className="flex items-center gap-1.5 text-xs text-rose-600 bg-rose-50 px-2 py-1 rounded border border-rose-200">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{sendInlineError}</span>
                        </div>
                      )}

                      {/* Linha inferior compactada: Sugerir resposta (IA) à esquerda e Enviar à direita */}
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleSuggestDraft}
                            disabled={!autoReplyEnabled || generatingDraft}
                            className={`text-[11px] h-6 px-2 gap-1 border-purple-200 text-purple-800 bg-purple-50/50 hover:bg-purple-100 transition-opacity ${
                              !autoReplyEnabled ? 'opacity-50 cursor-not-allowed' : ''
                            }`}
                            title={
                              !autoReplyEnabled
                                ? 'Assistente Ô Vila! desativado nas integrações'
                                : 'O Ô Vila preenche um rascunho de resposta para você editar'
                            }
                          >
                            <Wand2 className={`w-3 h-3 ${generatingDraft ? 'animate-spin' : ''}`} />
                            <span>Sugerir resposta (IA)</span>
                          </Button>
                          <span className="text-[10px] text-slate-400 hidden md:inline">
                            Envio manual após revisão
                          </span>
                        </div>

                        <div className="flex items-center gap-1 ml-auto">
                          <Button
                            type="submit"
                            disabled={sending || !replyText.trim()}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 h-7 px-3 font-semibold shadow-xs"
                          >
                            {sending ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            <span>{sending ? 'Enviando...' : 'Enviar'}</span>
                          </Button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
                <MessageSquare className="w-12 h-12 text-slate-300 mb-2" />
                <p className="font-semibold text-slate-600">Nenhuma conversa selecionada</p>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  Selecione uma conversa na barra lateral para visualizar o histórico e responder
                  via WhatsApp.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Diálogo de Ajuste do Polling da Evolution API */}
      <Dialog open={pollingSettingsOpen} onOpenChange={setPollingSettingsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-900 text-base">
              <Clock className="w-5 h-5 text-blue-600" />
              Configurar Polling da Evolution API
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Ajuste a consulta periódica ativa para buscar novas mensagens diretamente na Evolution
              API, prevenindo falhas de entrega em webhooks.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50">
              <div>
                <Label className="text-xs font-semibold block text-slate-900">
                  Polling Periódico Ativo
                </Label>
                <p className="text-[11px] text-slate-500">
                  Consulta a Evolution API em segundo plano
                </p>
              </div>
              <Switch
                checked={pollingEnabledState}
                onCheckedChange={setPollingEnabledState}
                className="data-[state=checked]:bg-blue-600"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <Label className="text-xs font-semibold">
                  Intervalo de Consulta:{' '}
                  <span className="text-blue-700 font-bold">{pollingIntervalSec} segundos</span>
                </Label>
                <span className="text-[11px] text-slate-500">
                  {pollingIntervalSec >= 60
                    ? `${(pollingIntervalSec / 60).toFixed(1)} minuto(s)`
                    : `${pollingIntervalSec}s`}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[15, 30, 60, 120].map((sec) => (
                  <Button
                    key={sec}
                    type="button"
                    variant={pollingIntervalSec === sec ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setPollingIntervalSec(sec)}
                    className={`text-xs h-8 ${
                      pollingIntervalSec === sec ? 'bg-blue-600 text-white' : 'text-slate-700'
                    }`}
                  >
                    {sec}s
                  </Button>
                ))}
              </div>

              <div className="space-y-1.5 pt-1">
                <Label
                  htmlFor="custom-polling-interval"
                  className="text-xs font-semibold text-slate-700 block"
                >
                  Intervalo personalizado (segundos)
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="custom-polling-interval"
                    type="number"
                    min={5}
                    max={3600}
                    step={1}
                    value={pollingIntervalSec || ''}
                    onChange={(e) => {
                      const val = e.target.value
                      if (val === '') {
                        setPollingIntervalSec(0)
                        return
                      }
                      const num = Number(val)
                      if (!isNaN(num)) {
                        const clamped = Math.max(5, Math.min(3600, num))
                        setPollingIntervalSec(clamped)
                      }
                    }}
                    placeholder="Mínimo 5s, máximo 3600s"
                    className="text-xs h-8 font-mono max-w-[180px]"
                  />
                  <span className="text-[11px] text-slate-500">segundos (mín: 5s, máx: 3600s)</span>
                </div>
              </div>

              <p className="text-[10px] text-slate-400 mt-1">
                O polling utiliza validação por ID oficial da mensagem, garantindo que nenhuma
                mensagem recebida seja duplicada.
              </p>
            </div>

            {lastPollTime && (
              <div className="p-2.5 rounded-md bg-slate-100 text-[11px] text-slate-600 flex items-center justify-between">
                <span>Última execução:</span>
                <span className="font-mono font-medium">
                  {new Date(lastPollTime).toLocaleTimeString('pt-BR', {
                    timeZone: OFFICE_TIMEZONE,
                  })}
                </span>
              </div>
            )}
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPollingSettingsOpen(false)}
              className="text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={savingPollingConfig}
              onClick={() => handleSavePollingConfig(pollingEnabledState, pollingIntervalSec)}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs gap-1.5 font-semibold"
            >
              {savingPollingConfig ? 'Salvando...' : 'Salvar Preferências'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

      {/* Diálogo de Visualização Ampliada de Imagens Recebidas com Zoom, Girar e Baixar */}
      <WhatsAppImageViewerDialog
        open={imageViewerOpen}
        onOpenChange={setImageViewerOpen}
        src={imageViewerSrc}
        title={imageViewerTitle}
        senderName={imageViewerSender}
        timeStr={imageViewerTime}
      />

      {/* Diálogo da Pauta Automática de Reunião com IA */}
      {activeThread && (
        <WhatsAppPautaModal
          open={pautaModalOpen}
          onOpenChange={setPautaModalOpen}
          clientName={activeThread.contact_name}
          clientId={activeThread.client_id}
          phone={activeThread.phone}
          lastMessage={activeThread.last_message}
          onAppointmentCreated={() => {
            toast.success('Compromisso agendado com sucesso e visível na Agenda!')
          }}
          onSendToChat={(pautaText) => {
            setReplyText(pautaText)
          }}
        />
      )}
    </div>
  )
}

// Export com ErrorBoundary de topo com botão Tentar Novamente sem recarregar o app inteiro
export default function WhatsAppPage() {
  const [resetKey, setResetKey] = useState(0)

  return (
    <ErrorBoundary
      key={resetKey}
      fallbackTitle="Caixa de Entrada WhatsApp"
      fallbackMessage="Ocorreu uma instabilidade ao renderizar as mensagens do WhatsApp. Clique em Tentar Novamente para recarregar esta tela sem fechar o sistema."
      onReset={() => setResetKey((k) => k + 1)}
    >
      <WhatsAppView />
    </ErrorBoundary>
  )
}
