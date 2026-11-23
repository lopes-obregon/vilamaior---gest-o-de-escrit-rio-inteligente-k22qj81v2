import { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Plug,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Key,
  Globe,
  FileCheck,
  Send,
  Building,
  Info,
  ExternalLink,
  ShieldCheck,
  PlusCircle,
  Smartphone,
  Copy,
  Check,
  Bot,
  ArrowDownLeft,
  ArrowUpRight,
  Flame,
  Radio,
  Sliders,
  Save,
  Calendar,
  Unlink,
  Link2,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  TARGET_SERVICES,
  IntegrationServiceConfig,
  FiscalDocument,
  WhatsAppConfigData,
  WhatsAppMessageItem,
  getIntegrations,
  saveIntegration,
  testIntegrationConnection,
  getFiscalDocuments,
  createFiscalDocument,
} from '@/services/integrations'
import {
  googleCalendarService,
  type GoogleCalendarStatus,
  type GoogleSyncLogItem,
} from '@/services/google-calendar'
import { api } from '@/services/api'
import { getUsers } from '@/services/users'
import { formatBRDate, formatBRDateTime, formatBRTime } from '@/lib/date-utils'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import { ErrorBoundary } from '@/components/error-boundary'
import {
  asaasService,
  type AsaasConfig,
  type AsaasSyncSummary,
  type AsaasTestResult,
} from '@/services/asaas'
import { interService, type InterConfig, type InterTestResult } from '@/services/inter'
import {
  INTER_PRODUCTION_BASE_URL,
  INTER_SANDBOX_BASE_URL,
  INTER_DEFAULT_ENDPOINT_PATH,
  resolveInterEndpointPath,
} from '@/services/inter-endpoints'
import type { InterCertificateFileReadResult } from '@/services/inter-certificates'
import { readInterCertificateFile } from '@/services/inter-certificates'
import { INTER_CERTIFICATE_ACCEPT } from '@/services/inter-certificates'

export function Integracoes() {
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')

  const validTabs = ['asaas', 'inter', 'google', 'services', 'whatsapp', 'fiscal', 'webhook']
  const initialTab = tabParam && validTabs.includes(tabParam) ? tabParam : 'asaas'
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
  const [integrations, setIntegrations] = useState<IntegrationServiceConfig[]>([])
  const [fiscalDocs, setFiscalDocs] = useState<FiscalDocument[]>([])
  const [clients, setClients] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // WhatsApp State
  const [waConfig, setWaConfig] = useState<WhatsAppConfigData | null>(null)
  const [waForm, setWaForm] = useState<WhatsAppConfigData>({
    provider: 'none',
    phone_number_id: '',
    api_token: '',
    webhook_secret: '',
    sender_number: '',
    api_url: '',
    instance_name: '',
    default_greeting:
      'Olá! Agradecemos o contato com a Vilamaior Contabilidade. Sua solicitação foi recebida e nossa equipe já está verificando.',
    escalation_keywords: 'urgente, multa, prazo, fiscal, autuação, rescisão, dívida',
    auto_reply_enabled: true,
    auto_reply_recurrent_contacts: true,
    is_active: true,
  })
  const [waMessages, setWaMessages] = useState<WhatsAppMessageItem[]>([])
  const [waTesting, setWaTesting] = useState(false)
  const [waTestResult, setWaTestResult] = useState<{
    success: boolean
    message: string
    connected?: boolean
  } | null>(null)
  const [waSaving, setWaSaving] = useState(false)
  const [copiedWebhook, setCopiedWebhook] = useState(false)

  // Google Calendar State
  const [googleStatus, setGoogleStatus] = useState<GoogleCalendarStatus | null>(null)
  const [googleLogs, setGoogleLogs] = useState<GoogleSyncLogItem[]>([])
  const [googleLoading, setGoogleLoading] = useState(false)
  const [googleSyncing, setGoogleSyncing] = useState(false)
  const [googleDisconnecting, setGoogleDisconnecting] = useState(false)
  const [googleCredsForm, setGoogleCredsForm] = useState({ client_id: '', client_secret: '' })
  const [savingGoogleCreds, setSavingGoogleCreds] = useState(false)
  const [copiedGoogleCallback, setCopiedGoogleCallback] = useState(false)

  // Configuração de serviço selecionado
  const [editingService, setEditingService] = useState<any | null>(null)
  const [formData, setFormData] = useState({
    base_url: '',
    api_key: '',
    api_secret: '',
    certificate_filename: '',
    enabled: false,
  })
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null)
  const [saving, setSaving] = useState(false)

  // Emissão de Nota Fiscal Dialog
  const [openEmitDialog, setOpenEmitDialog] = useState(false)
  const [emitForm, setEmitForm] = useState({
    client_id: '',
    type: 'NFS-e' as 'NF-e' | 'NFS-e',
    number: '',
    value: '',
  })
  const [emitting, setEmitting] = useState(false)

  // Asaas (Pagamentos) State
  const [asaasConfig, setAsaasConfig] = useState<AsaasConfig | null>(null)
  const [asaasBaseUrl, setAsaasBaseUrl] = useState('')
  const [asaasApiKeyInput, setAsaasApiKeyInput] = useState('')
  const [asaasEnvironment, setAsaasEnvironment] = useState<'sandbox' | 'production'>('production')
  const [asaasLoading, setAsaasLoading] = useState(false)
  const [asaasSaving, setAsaasSaving] = useState(false)
  const [asaasTesting, setAsaasTesting] = useState(false)
  const [asaasTestResult, setAsaasTestResult] = useState<AsaasTestResult | null>(null)
  const [asaasSyncing, setAsaasSyncing] = useState(false)
  const [asaasSyncError, setAsaasSyncError] = useState<string | null>(null)
  const [asaasLastSyncResult, setAsaasLastSyncResult] = useState<AsaasSyncSummary | null>(null)
  const [asaasConfirmSyncOpen, setAsaasConfirmSyncOpen] = useState(false)

  // Banco Inter State
  const [interConfig, setInterConfig] = useState<InterConfig | null>(null)
  const [interBaseUrl, setInterBaseUrl] = useState(INTER_PRODUCTION_BASE_URL)
  const [interClientId, setInterClientId] = useState('')
  const [interClientSecretInput, setInterClientSecretInput] = useState('')
  const [interCertPemInput, setInterCertPemInput] = useState('')
  const [interKeyPemInput, setInterKeyPemInput] = useState('')
  const [interPixKeyInput, setInterPixKeyInput] = useState('')
  const [interAccountNumberInput, setInterAccountNumberInput] = useState('')
  const [interEnvironment, setInterEnvironment] = useState<'sandbox' | 'production'>('production')
  const [interEndpointPath, setInterEndpointPath] = useState(INTER_DEFAULT_ENDPOINT_PATH)
  const [interHttpMethod, setInterHttpMethod] = useState<'PUT' | 'POST' | 'GET' | 'DELETE'>('PUT')
  const [interPfxPasswordInput, setInterPfxPasswordInput] = useState('')
  const [interDefaultProvider, setInterDefaultProvider] = useState<'asaas' | 'inter'>('asaas')
  const [interLoading, setInterLoading] = useState(false)
  const [interSaving, setInterSaving] = useState(false)
  const [interTesting, setInterTesting] = useState(false)
  const [interTestResult, setInterTestResult] = useState<InterTestResult | null>(null)

  const loadAsaasData = useCallback(async () => {
    try {
      setAsaasLoading(true)
      const cfg = await asaasService.getConfig()
      setAsaasConfig(cfg)
      setAsaasBaseUrl(cfg.base_url || '')
      setAsaasEnvironment((cfg.environment as any) || 'production')
      setAsaasLastSyncResult(cfg.last_sync_result || null)
    } catch (err: any) {
      console.warn('Não foi possível carregar configurações Asaas:', err?.message)
    } finally {
      setAsaasLoading(false)
    }
  }, [])

  const loadInterData = useCallback(async () => {
    try {
      setInterLoading(true)
      const cfg = await interService.getConfig()
      setInterConfig(cfg)
      setInterBaseUrl(cfg.base_url || INTER_PRODUCTION_BASE_URL)
      setInterClientId(cfg.client_id || '')
      setInterPixKeyInput(cfg.pix_key || '')
      setInterAccountNumberInput(cfg.account_number || '')
      setInterEnvironment((cfg.environment as any) || 'production')
      setInterDefaultProvider((cfg.default_payment_provider as any) || 'asaas')
    } catch (err: any) {
      console.warn('Não foi possível carregar configurações Banco Inter:', err?.message)
    } finally {
      setInterLoading(false)
    }
  }, [])

  // R1: trocar o Ambiente auto-preenche a URL base com o endereço oficial
  // (Produção ou Sandbox). O campo continua 100% editável à mão — este
  // preenchimento roda só NO MOMENTO da troca do select (ação explícita do
  // usuário), preservando um path editado além do domínio.
  const handleInterEnvironmentChange = (val: 'sandbox' | 'production') => {
    setInterEnvironment(val)
    let editedPath = ''
    try {
      const parsed = new URL(interBaseUrl)
      if (parsed.pathname && parsed.pathname !== '/') editedPath = parsed.pathname
    } catch (_) {
      const slash = interBaseUrl.indexOf('/')
      if (slash > -1) editedPath = interBaseUrl.slice(slash)
    }
    const base = val === 'sandbox' ? INTER_SANDBOX_BASE_URL : INTER_PRODUCTION_BASE_URL
    setInterBaseUrl(editedPath ? `${base}${editedPath}` : base)
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  // campo de texto PEM já persistido no backend (cert_pem / key_pem).
  const handleInterCertificateFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
    target: 'cert' | 'key',
  ) => {
    const file = event.target.files && event.target.files[0]
    // Permite reanexar o MESMO arquivo depois (limpa o value do input).
    event.target.value = ''
    if (!file) return
    try {
      const result: InterCertificateFileReadResult = await readInterCertificateFile(file)
      if (target === 'cert') {
        setInterCertPemInput(result.content)
      } else {
        setInterKeyPemInput(result.content)
      }
      toast.success(
        `Arquivo "${result.fileName}" carregado. Clique em "Salvar Configuração Banco Inter" para gravar.`,
      )
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível ler o arquivo de certificado.')
    }
  }

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const results = await Promise.allSettled([
        getIntegrations().catch(() => []),
        getFiscalDocuments().catch(() => []),
        getUsers({ role: 'client' }).catch(() => []),
        api.getWhatsAppConfig().catch(() => []),
        api.getAllWhatsAppMessages(50).catch(() => ({ items: [] })),
        googleCalendarService.getStatus().catch(() => null),
        googleCalendarService.getSyncLogs(15).catch(() => []),
      ])

      const savedIntegrations =
        results[0].status === 'fulfilled' && Array.isArray(results[0].value) ? results[0].value : []
      const docs =
        results[1].status === 'fulfilled' && Array.isArray(results[1].value) ? results[1].value : []
      const users =
        results[2].status === 'fulfilled' && Array.isArray(results[2].value) ? results[2].value : []
      const waConfigs =
        results[3].status === 'fulfilled' && Array.isArray(results[3].value) ? results[3].value : []
      const waMsgs =
        results[4].status === 'fulfilled' && results[4].value ? results[4].value : { items: [] }
      const gStatus = results[5].status === 'fulfilled' ? results[5].value : null
      const gLogs =
        results[6].status === 'fulfilled' && Array.isArray(results[6].value) ? results[6].value : []

      setIntegrations(savedIntegrations)
      setFiscalDocs(docs)
      setClients(users)
      setGoogleStatus(gStatus)
      setGoogleLogs(gLogs)

      if (waConfigs && waConfigs.length > 0) {
        const c = waConfigs[0] as any
        setWaConfig(c)
        setWaForm({
          id: c.id,
          provider: (c.provider as any) || 'none',
          phone_number_id: c.phone_number_id || '',
          api_token: c.api_token || '',
          webhook_secret: c.webhook_secret || '',
          sender_number: c.sender_number || '',
          api_url: c.api_url || '',
          instance_name: c.instance_name || '',
          default_greeting:
            c.default_greeting ||
            'Olá! Agradecemos o contato com a Vilamaior Contabilidade. Sua solicitação foi recebida e nossa equipe já está verificando.',
          escalation_keywords:
            c.escalation_keywords || 'urgente, multa, prazo, fiscal, autuação, rescisão, dívida',
          auto_reply_enabled: c.auto_reply_enabled ?? true,
          auto_reply_recurrent_contacts: c.auto_reply_recurrent_contacts ?? true,
          is_active: c.is_active ?? true,
        })
      }
      setWaMessages((waMsgs?.items as any) || [])
    } catch (err) {
      console.error('Erro ao carregar dados de integrações:', err)
      toast.error('Erro ao carregar dados de integrações.')
    } finally {
      setLoading(false)
    }
  }, [])

  useRealtime(
    'whatsapp_messages',
    () => {
      api
        .getAllWhatsAppMessages(50)
        .then((res) => {
          setWaMessages((res?.items as any) || [])
        })
        .catch(() => {})
    },
    isAdmin,
  )

  useEffect(() => {
    loadData()
    loadAsaasData()
    loadInterData()
  }, [loadData, loadAsaasData, loadInterData])

  const loadGoogleStatus = useCallback(async () => {
    try {
      setGoogleLoading(true)
      const [st, logs] = await Promise.all([
        googleCalendarService.getStatus(),
        googleCalendarService.getSyncLogs(15),
      ])
      setGoogleStatus(st)
      setGoogleLogs(logs)
    } catch {
      // Ignorar erros transitórios
    } finally {
      setGoogleLoading(false)
    }
  }, [])

  const handleConnectGoogle = async () => {
    try {
      setGoogleLoading(true)
      const res = await googleCalendarService.getAuthUrl('/integracoes')
      if (res.auth_url) {
        window.location.href = res.auth_url
      }
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao gerar URL de autorização do Google')
    } finally {
      setGoogleLoading(false)
    }
  }

  const handleDisconnectGoogle = async () => {
    if (
      !confirm(
        'Deseja realmente desconectar a conta do Google Calendar? A agenda interna continuará funcionando.',
      )
    ) {
      return
    }
    try {
      setGoogleDisconnecting(true)
      await googleCalendarService.disconnect()
      toast.success('Google Calendar desconectado com sucesso.')
      loadGoogleStatus()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao desconectar Google Calendar')
    } finally {
      setGoogleDisconnecting(false)
    }
  }

  const handleSyncGoogleNow = async () => {
    try {
      setGoogleSyncing(true)
      const res = await googleCalendarService.syncNow()
      toast.success(res.message)
      loadGoogleStatus()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao sincronizar com Google Calendar')
    } finally {
      setGoogleSyncing(false)
    }
  }

  const handleSaveGoogleCreds = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!googleCredsForm.client_id || !googleCredsForm.client_secret) {
      toast.warning('Preencha o Client ID e Client Secret do Google.')
      return
    }
    try {
      setSavingGoogleCreds(true)
      await googleCalendarService.saveCredentials(
        googleCredsForm.client_id,
        googleCredsForm.client_secret,
      )
      toast.success('Credenciais salvas com sucesso! Agora clique em "Conectar com Google".')
      setGoogleCredsForm({ client_id: '', client_secret: '' })
      loadGoogleStatus()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar credenciais do Google')
    } finally {
      setSavingGoogleCreds(false)
    }
  }

  const copyGoogleCallback = (url: string) => {
    navigator.clipboard.writeText(url)
    setCopiedGoogleCallback(true)
    toast.success('URI de Redirecionamento copiada!')
    setTimeout(() => setCopiedGoogleCallback(false), 2500)
  }

  const openConfigModal = (serviceDef: any) => {
    const existing = integrations.find((i) => i.service === serviceDef.service)
    setEditingService({ ...serviceDef, existingId: existing?.id })
    setFormData({
      base_url: existing?.base_url || serviceDef.suggestedUrl,
      api_key: existing?.api_key || '',
      api_secret: existing?.api_secret || '',
      certificate_filename: existing?.certificate_filename || '',
      enabled: existing?.enabled ?? false,
    })
    setTestResult(null)
  }

  const handleTestConnection = async () => {
    if (!formData.base_url) {
      toast.warning('Preencha a Base URL antes de testar a conexão.')
      return
    }
    setTesting(true)
    setTestResult(null)
    try {
      const res = await testIntegrationConnection(formData.base_url, formData.api_key)
      setTestResult(res)
      if (res.success) {
        toast.success('Comunicação com o endpoint testada com sucesso!')
      } else {
        toast.error('O serviço externo não respondeu ou recusou a requisição.')
      }
    } catch {
      setTestResult({
        success: false,
        message: 'Erro desconhecido ao tentar conectar ao servidor.',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleSaveConfig = async () => {
    if (!editingService) return
    setSaving(true)
    try {
      const isConnected = testResult?.success || formData.enabled
      await saveIntegration({
        id: editingService.existingId,
        service: editingService.service,
        base_url: formData.base_url,
        api_key: formData.api_key,
        api_secret: formData.api_secret,
        certificate_filename: formData.certificate_filename,
        enabled: formData.enabled,
        status: isConnected ? 'conectado' : 'desconectado',
        last_sync: isConnected ? new Date().toISOString() : '',
      })
      toast.success(`Configurações de ${editingService.name} salvas com sucesso!`)
      setEditingService(null)
      loadData()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar configuração da integração.')
    } finally {
      setSaving(false)
    }
  }

  const handleEmitInvoice = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!emitForm.client_id) {
      toast.warning('Selecione o cliente tomador da nota.')
      return
    }
    const val = Number(emitForm.value)
    if (isNaN(val) || val <= 0) {
      toast.warning('Informe um valor válido maior que zero.')
      return
    }

    setEmitting(true)
    try {
      await createFiscalDocument({
        client_id: emitForm.client_id,
        type: emitForm.type,
        number: emitForm.number || `RPS-${Date.now().toString().slice(-6)}`,
        value: val,
      })
      toast.success(
        'Registro de emissão criado em status "Pendente de Envio". Para transmissão direta à SEFAZ/Prefeitura, certifique-se de configurar a API e certificado na aba Serviços.',
      )
      setOpenEmitDialog(false)
      setEmitForm({ client_id: '', type: 'NFS-e', number: '', value: '' })
      loadData()
    } catch (err: any) {
      toast.error(err?.message || 'Falha ao registrar emissão.')
    } finally {
      setEmitting(false)
    }
  }

  const webhookUrl = `${import.meta.env.VITE_POCKETBASE_URL || ''}/backend/v1/whatsapp/webhook`

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopiedWebhook(true)
    toast.success('URL do webhook copiada para a área de transferência!')
    setTimeout(() => setCopiedWebhook(false), 2500)
  }

  const handleTestWhatsApp = async () => {
    setWaTesting(true)
    setWaTestResult(null)
    try {
      const res = await api.testWhatsAppConnection({
        provider: waForm.provider,
        phone_number_id: waForm.phone_number_id,
        api_token: waForm.api_token,
        api_url: waForm.api_url,
        instance_name: waForm.instance_name,
      })
      setWaTestResult(res)
      if (res.success) {
        toast.success(res.message)
      } else {
        toast.warning(res.message)
      }
    } catch (err: any) {
      setWaTestResult({
        success: false,
        message: err?.message || 'Erro ao testar comunicação com o WhatsApp.',
      })
      toast.error('Falha no teste de conexão')
    } finally {
      setWaTesting(false)
    }
  }

  const handleSaveWhatsAppConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    setWaSaving(true)
    try {
      const payload = {
        provider: waForm.provider,
        phone_number_id: waForm.phone_number_id,
        api_token: waForm.api_token,
        webhook_secret: waForm.webhook_secret,
        sender_number: waForm.sender_number,
        api_url: waForm.api_url,
        instance_name: waForm.instance_name,
        default_greeting: waForm.default_greeting,
        escalation_keywords: waForm.escalation_keywords,
        auto_reply_enabled: waForm.auto_reply_enabled ?? true,
        // Ao ligar o auto_reply_enabled, garante auto_reply_recurrent_contacts = true
        auto_reply_recurrent_contacts:
          waForm.auto_reply_enabled !== false
            ? true
            : (waConfig?.auto_reply_recurrent_contacts ??
              waForm.auto_reply_recurrent_contacts ??
              true),
        is_active: waForm.is_active,
      }

      if (waConfig?.id) {
        await api.updateWhatsAppConfig(waConfig.id, payload)
      } else {
        await api.createWhatsAppConfig(payload)
      }

      toast.success('Configurações de integração do WhatsApp salvas!')
      loadData()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar configuração do WhatsApp')
    } finally {
      setWaSaving(false)
    }
  }

  // Handlers Asaas
  const handleSaveAsaasConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!asaasBaseUrl.trim()) {
      toast.warning('Informe a URL base da API do Asaas.')
      return
    }
    setAsaasSaving(true)
    try {
      const payload: {
        base_url?: string
        environment?: string
        api_key?: string
      } = {
        base_url: asaasBaseUrl.trim(),
        environment: asaasEnvironment,
      }
      if (asaasApiKeyInput.trim()) {
        payload.api_key = asaasApiKeyInput.trim()
      }
      const updated = await asaasService.saveConfig(payload)
      setAsaasConfig({
        base_url: updated.base_url,
        masked_api_key: updated.masked_api_key,
        has_api_key: updated.has_api_key,
        environment: updated.environment,
        configured: updated.configured,
        last_sync: asaasConfig?.last_sync || '',
        last_sync_result: asaasConfig?.last_sync_result || null,
      })
      setAsaasBaseUrl(updated.base_url || '')
      setAsaasEnvironment((updated.environment as any) || 'production')
      setAsaasApiKeyInput('')
      toast.success('Configurações do Asaas salvas com sucesso!')
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar configuração do Asaas.')
    } finally {
      setAsaasSaving(false)
    }
  }

  const handleTestAsaasConnection = async () => {
    setAsaasTesting(true)
    setAsaasTestResult(null)
    try {
      const res = await asaasService.testConnection()
      setAsaasTestResult(res)
      if (res.success) {
        toast.success(res.message || 'Conexão com Asaas realizada com sucesso!')
      } else if (res.status_code === 401) {
        toast.error('Chave de API inválida ou não autorizada no Asaas (401).')
      } else if (res.status_code === 403) {
        toast.error('Acesso negado no Asaas (403). Verifique as permissões da chave.')
      } else {
        toast.error(res.message || 'Falha ao testar conexão com o Asaas.')
      }
    } catch (err: any) {
      const msg = err?.message || 'Falha de rede ao conectar ao servidor do Asaas.'
      setAsaasTestResult({
        success: false,
        message: msg,
      })
      toast.error(msg)
    } finally {
      setAsaasTesting(false)
    }
  }

  const handleSyncAsaasCustomers = async () => {
    setAsaasSyncing(true)
    setAsaasSyncError(null)
    try {
      const res = await asaasService.syncCustomers()
      const summary = res.result
      if (summary) {
        setAsaasLastSyncResult(summary)
        setAsaasConfig((prev) =>
          prev
            ? {
                ...prev,
                last_sync: summary.timestamp,
                last_sync_result: summary,
              }
            : null,
        )
        toast.success(
          `Sincronização concluída! Criados: ${summary.created ?? 0}, Atualizados: ${summary.updated ?? 0}, Ignorados: ${summary.ignored ?? 0}, Erros: ${summary.errors ?? 0}`,
        )
      } else {
        toast.success(res.message || 'Sincronização de clientes finalizada!')
      }
      loadAsaasData()
      loadData()
    } catch (err: any) {
      const errorMsg =
        err?.message || 'Erro ao sincronizar clientes com o Asaas. Verifique os dados de conexão.'
      setAsaasSyncError(errorMsg)
      toast.error(errorMsg)
    } finally {
      setAsaasSyncing(false)
      setAsaasConfirmSyncOpen(false)
    }
  }

  const hasAsaasConfigured = Boolean(asaasConfig?.has_api_key && asaasConfig?.base_url)
  const hasInterConfigured = Boolean(
    interConfig?.configured ||
    (interConfig?.client_id &&
      interConfig?.has_client_secret &&
      interConfig?.has_cert &&
      interConfig?.has_key),
  )
  const hasInterCertSaved = Boolean(interConfig?.has_cert) || interCertPemInput.trim().length > 0
  const hasInterKeySaved = Boolean(interConfig?.has_key) || interKeyPemInput.trim().length > 0

  const handleSaveInterConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!interBaseUrl.trim()) {
      toast.warning('Informe a URL base da API do Banco Inter.')
      return
    }
    if (!interClientId.trim()) {
      toast.warning('Informe o Client ID do Banco Inter.')
      return
    }
    setInterSaving(true)
    try {
      const payload: {
        base_url?: string
        client_id?: string
        environment?: string
        client_secret?: string
        cert_pem?: string
        key_pem?: string
        pix_key?: string
        account_number?: string
        endpoint_path?: string
        endpoint_method?: string
        pfx_password?: string
        default_payment_provider?: 'asaas' | 'inter'
      } = {
        base_url: interBaseUrl.trim(),
        client_id: interClientId.trim(),
        environment: interEnvironment,
        pix_key: interPixKeyInput.trim(),
        account_number: interAccountNumberInput.trim(),
        default_payment_provider: interDefaultProvider,
      }
      if (interClientSecretInput.trim()) {
        payload.client_secret = interClientSecretInput.trim()
      }
      if (interCertPemInput.trim()) {
        payload.cert_pem = interCertPemInput.trim()
      }
      if (interKeyPemInput.trim()) {
        payload.key_pem = interKeyPemInput.trim()
      }
      // R1: path de endpoint separado da URL base (placeholders como
      // {tipoWebhook} preservados para o usuário preencher/editar).
      const resolvedPath = resolveInterEndpointPath(interEndpointPath)
      if (resolvedPath) {
        payload.endpoint_path = resolvedPath
        payload.endpoint_method = interHttpMethod
      }
      // R2: senha do arquivo .pfx/.p12 (registro para import futuro; a JSVM
      // do PocketBase ainda não importa PFX/P12 — ver aviso na tela).
      if (interPfxPasswordInput.trim()) {
        payload.pfx_password = interPfxPasswordInput.trim()
      }

      const updated = await interService.saveConfig(payload)
      setInterConfig({
        base_url: updated.base_url,
        client_id: updated.client_id,
        masked_client_secret: updated.masked_client_secret,
        has_client_secret: updated.has_client_secret,
        has_cert: updated.has_cert,
        has_key: updated.has_key,
        pix_key: updated.pix_key,
        account_number: updated.account_number,
        environment: updated.environment,
        configured: updated.configured,
        last_sync: interConfig?.last_sync || '',
        default_payment_provider: updated.default_payment_provider,
        is_asaas_configured: hasAsaasConfigured,
        is_inter_configured: updated.configured,
      })
      setInterClientSecretInput('')
      setInterCertPemInput('')
      setInterKeyPemInput('')
      toast.success('Configurações do Banco Inter salvas com sucesso!')
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar configuração do Banco Inter.')
    } finally {
      setInterSaving(false)
    }
  }

  const handleTestInterConnection = async () => {
    setInterTesting(true)
    setInterTestResult(null)
    try {
      const res = await interService.testConnection()
      setInterTestResult(res)
      if (res.success) {
        toast.success(res.message || 'Conexão com Banco Inter autenticada com sucesso!')
      } else if (res.status_code === 401) {
        toast.error('Client ID ou Client Secret inválido no Banco Inter (401).')
      } else if (res.status_code === 403) {
        toast.error('Acesso negado no Banco Inter (403). Verifique os escopos da aplicação.')
      } else {
        toast.error(res.message || 'Falha ao testar conexão com o Banco Inter.')
      }
    } catch (err: any) {
      const msg = err?.message || 'Falha de rede ao conectar ao Banco Inter.'
      setInterTestResult({
        success: false,
        message: msg,
      })
      toast.error(msg)
    } finally {
      setInterTesting(false)
    }
  }

  const handleSetPreferredProvider = async (provider: 'asaas' | 'inter') => {
    if (provider === 'asaas' && !hasAsaasConfigured) {
      toast.error('Configure e salve as credenciais do Asaas antes de defini-lo como preferido.')
      return
    }
    if (provider === 'inter' && !hasInterConfigured) {
      toast.error(
        'Configure e salve as credenciais do Banco Inter antes de defini-lo como preferido.',
      )
      return
    }
    try {
      await interService.saveConfig({ default_payment_provider: provider })
      setInterDefaultProvider(provider)
      toast.success(
        `Provedor de pagamento preferido definido para: ${provider === 'inter' ? 'Banco Inter' : 'Asaas'}`,
      )
      loadInterData()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao alterar provedor preferido.')
    }
  }

  if (!isAdmin) {
    return (
      <div className="p-8 max-w-4xl mx-auto text-center">
        <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
        <h2 className="text-xl font-bold text-slate-800">Acesso Restrito ao Gestor</h2>
        <p className="text-slate-500 text-sm mt-1">
          Apenas administradores e gestores do escritório têm acesso às configurações de integrações
          externas e webhooks fiscais.
        </p>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header com ErrorBoundary */}
      <ErrorBoundary
        inline
        fallbackTitle="Erro no cabeçalho de integrações"
        fallbackMessage="Ocorreu uma falha ao renderizar os controles do cabeçalho."
        onReset={loadData}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-blue-900 text-white rounded-lg">
                <Plug className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Integrações & Conexões Fiscais
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Conectores de pagamentos (Asaas e Banco Inter), Google Calendar, WhatsApp e
                  Serviços Fiscais.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                loadData()
                loadAsaasData()
                loadInterData()
              }}
              disabled={loading || asaasLoading || interLoading}
              className="text-xs"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 mr-1.5 ${loading || asaasLoading || interLoading ? 'animate-spin' : ''}`}
              />
              Atualizar Status
            </Button>
            <Button
              onClick={() => setOpenEmitDialog(true)}
              size="sm"
              className="bg-blue-900 hover:bg-blue-950 text-white text-xs gap-1.5 shadow-xs"
            >
              <Send className="w-3.5 h-3.5" />
              Emitir Nota Fiscal
            </Button>
          </div>
        </div>
      </ErrorBoundary>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <ErrorBoundary
          inline
          fallbackTitle="Erro na barra de abas"
          fallbackMessage="Não foi possível renderizar a lista de abas."
          onReset={loadData}
        >
          <TabsList className="bg-slate-100 p-1 border border-slate-200 flex flex-wrap h-auto gap-1">
            <TabsTrigger value="asaas" className="text-xs font-semibold gap-1.5">
              <Building className="w-3.5 h-3.5 text-emerald-600" />
              Asaas (Pagamentos)
              <Badge
                variant="outline"
                className={`text-[10px] ml-1 ${
                  hasAsaasConfigured
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {hasAsaasConfigured ? 'Configurado' : 'Pendente'}
              </Badge>
              {interDefaultProvider === 'asaas' && hasAsaasConfigured && (
                <Badge className="bg-emerald-600 text-white text-[9px] px-1 py-0 h-4">
                  Preferido
                </Badge>
              )}
            </TabsTrigger>

            <TabsTrigger value="inter" className="text-xs font-semibold gap-1.5">
              <Building className="w-3.5 h-3.5 text-orange-600" />
              Banco Inter (Boleto/Pix)
              <Badge
                variant="outline"
                className={`text-[10px] ml-1 ${
                  hasInterConfigured
                    ? 'bg-orange-50 border-orange-200 text-orange-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {hasInterConfigured ? 'Configurado' : 'Pendente'}
              </Badge>
              {interDefaultProvider === 'inter' && hasInterConfigured && (
                <Badge className="bg-orange-600 text-white text-[9px] px-1 py-0 h-4">
                  Preferido
                </Badge>
              )}
            </TabsTrigger>

            <TabsTrigger value="google" className="text-xs font-semibold gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              Google Calendar
              <Badge
                variant="outline"
                className={`text-[10px] ml-1 ${
                  (googleStatus?.status || '') === 'conectado'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : (googleStatus?.status || '') === 'expirado'
                      ? 'bg-amber-50 border-amber-200 text-amber-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {(googleStatus?.status || '') === 'conectado'
                  ? 'Conectado'
                  : (googleStatus?.status || '') === 'expirado'
                    ? 'Reconectar'
                    : googleStatus?.configured
                      ? 'Pronto p/ conectar'
                      : 'Não configurado'}
              </Badge>
            </TabsTrigger>

            <TabsTrigger value="services" className="text-xs font-semibold gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              Serviços Fiscais (6)
            </TabsTrigger>

            <TabsTrigger value="whatsapp" className="text-xs font-semibold gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-green-600" />
              WhatsApp & Ô Vila!
              <Badge
                variant="outline"
                className="text-[10px] ml-1 bg-green-50 border-green-200 text-green-700"
              >
                {(waForm?.provider || 'none') === 'none'
                  ? 'Estrutura Pronta'
                  : waForm?.provider || 'Estrutura Pronta'}
              </Badge>
            </TabsTrigger>

            <TabsTrigger value="fiscal" className="text-xs font-semibold gap-1.5">
              <FileCheck className="w-3.5 h-3.5" />
              Documentos Fiscais ({fiscalDocs?.length || 0})
            </TabsTrigger>

            <TabsTrigger value="webhook" className="text-xs font-semibold gap-1.5">
              <Plug className="w-3.5 h-3.5" />
              Webhook Fiscal
            </TabsTrigger>
          </TabsList>
        </ErrorBoundary>

        {/* TAB ASAAS PAGAMENTOS */}
        <TabsContent value="asaas" className="space-y-6">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba Asaas (Pagamentos)"
            fallbackMessage="Ocorreu uma falha ao renderizar as configurações do Asaas. Você pode tentar recarregar esta aba ou verificar os dados de conexão."
            onReset={loadAsaasData}
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Colunas 1 e 2: Formulário e Ações */}
              <div className="lg:col-span-2 space-y-6">
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={
                              hasAsaasConfigured
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-bold'
                                : 'bg-slate-100 text-slate-700 border-slate-200 text-[10px] font-bold'
                            }
                          >
                            {hasAsaasConfigured
                              ? '● Chave de Acesso Configurada'
                              : '○ Configuração Pendente'}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] font-bold uppercase"
                          >
                            {asaasEnvironment === 'sandbox'
                              ? 'Ambiente Sandbox'
                              : 'Ambiente Produção'}
                          </Badge>
                        </div>
                        <CardTitle className="text-lg font-bold text-slate-900 mt-1">
                          Integração com Asaas (Cobranças & Pagamentos)
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                          Sincronização cadastral de clientes do escritório com o Asaas via
                          CPF/CNPJ.
                        </CardDescription>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleTestAsaasConnection}
                          disabled={asaasTesting || asaasLoading}
                          className="text-xs font-semibold"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 mr-1.5 ${asaasTesting ? 'animate-spin' : ''}`}
                          />
                          {asaasTesting ? 'Testando...' : 'Testar Conexão'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setAsaasConfirmSyncOpen(true)}
                          disabled={asaasSyncing || !hasAsaasConfigured}
                          className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 mr-1.5 ${asaasSyncing ? 'animate-spin' : ''}`}
                          />
                          {asaasSyncing ? 'Sincronizando...' : 'Sincronizar Clientes Agora'}
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-5">
                    <form onSubmit={handleSaveAsaasConfig} className="space-y-4 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">URL Base</Label>
                          <Input
                            value={asaasBaseUrl}
                            onChange={(e) => setAsaasBaseUrl(e.target.value)}
                            placeholder="https://api.asaas.com/v3"
                            className="font-mono text-xs"
                          />
                          <p className="text-[10px] text-slate-400">
                            Produção oficial: https://api.asaas.com/v3
                          </p>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">
                            Ambiente do Asaas
                          </Label>
                          <Select
                            value={asaasEnvironment || 'production'}
                            onValueChange={(val: any) => setAsaasEnvironment(val)}
                          >
                            <SelectTrigger className="bg-white text-xs">
                              <SelectValue placeholder="Selecione o ambiente..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="production">Produção (Oficial)</SelectItem>
                              <SelectItem value="sandbox">Sandbox (Testes)</SelectItem>
                            </SelectContent>
                          </Select>
                          <p className="text-[10px] text-slate-400">
                            Seletor informativo para auditoria e controle visual.
                          </p>
                        </div>

                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                            <span>Chave de API (access_token)</span>
                            {asaasConfig?.has_api_key && (
                              <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                Atual: {asaasConfig?.masked_api_key}
                              </span>
                            )}
                          </Label>
                          <Input
                            type="password"
                            value={asaasApiKeyInput}
                            onChange={(e) => setAsaasApiKeyInput(e.target.value)}
                            placeholder={
                              asaasConfig?.has_api_key
                                ? '●●●●●●●●●● (Digite uma nova chave para alterar)'
                                : '$aact_YTU5YTE0M2M2N2I4MTQ...'
                            }
                            className="font-mono text-xs"
                          />
                          <p className="text-[10px] text-slate-400">
                            Chave gerada no painel Asaas em Configurações da Conta &gt; Integrações.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        <div className="text-[11px] text-slate-500">
                          {asaasConfig?.last_sync ? (
                            <span>
                              Última sincronização:{' '}
                              <strong>
                                {formatBRDateTime(asaasConfig?.last_sync, { fallback: 'Pendente' })}
                              </strong>
                            </span>
                          ) : (
                            <span>Nenhuma sincronização de clientes realizada ainda.</span>
                          )}
                        </div>

                        <Button
                          type="submit"
                          disabled={asaasSaving}
                          className="bg-blue-900 hover:bg-blue-950 text-white text-xs gap-1.5"
                        >
                          {asaasSaving ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          {asaasSaving ? 'Salvando...' : 'Salvar Configuração Asaas'}
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>

                {/* Card-Resumo do Resultado da Última Sincronização */}
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                          <FileCheck className="w-4 h-4 text-blue-700" />
                          Resultado da Última Sincronização de Clientes
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                          Métricas e relatório de auditoria do último processamento em lote.
                        </CardDescription>
                      </div>
                      {asaasLastSyncResult?.timestamp && (
                        <Badge variant="outline" className="text-[10px] font-mono">
                          {formatBRDateTime(asaasLastSyncResult?.timestamp, { fallback: '-' })}
                        </Badge>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="pt-4 space-y-4 text-xs">
                    {asaasLastSyncResult ? (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg text-center">
                            <span className="text-[11px] text-emerald-800 font-semibold block">
                              Criados no Asaas
                            </span>
                            <span className="text-xl font-bold text-emerald-950 font-mono">
                              {asaasLastSyncResult.created ?? 0}
                            </span>
                          </div>
                          <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg text-center">
                            <span className="text-[11px] text-blue-800 font-semibold block">
                              Atualizados / Vinculados
                            </span>
                            <span className="text-xl font-bold text-blue-950 font-mono">
                              {asaasLastSyncResult.updated ?? 0}
                            </span>
                          </div>
                          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-center">
                            <span className="text-[11px] text-amber-800 font-semibold block">
                              Ignorados (sem CPF/CNPJ)
                            </span>
                            <span className="text-xl font-bold text-amber-950 font-mono">
                              {asaasLastSyncResult.ignored ?? 0}
                            </span>
                          </div>
                          <div className="p-3 bg-rose-50/70 border border-rose-200 rounded-lg text-center">
                            <span className="text-[11px] text-rose-800 font-semibold block">
                              Erros
                            </span>
                            <span className="text-xl font-bold text-rose-950 font-mono">
                              {asaasLastSyncResult.errors ?? 0}
                            </span>
                          </div>
                        </div>

                        {asaasLastSyncResult.details && asaasLastSyncResult.details.length > 0 && (
                          <div className="border border-slate-100 rounded-lg divide-y divide-slate-50 max-h-48 overflow-y-auto">
                            {asaasLastSyncResult.details.map((d, i) => (
                              <div
                                key={`${d.client_id}-${i}`}
                                className="p-2 flex items-center justify-between gap-2"
                              >
                                <span className="truncate text-[11px] text-slate-700">
                                  {d.name}
                                </span>
                                <Badge
                                  variant="outline"
                                  className={`text-[9px] ${
                                    d.status === 'created'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : d.status === 'updated'
                                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                                        : d.status === 'ignored'
                                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                                          : 'bg-rose-50 text-rose-700 border-rose-200'
                                  }`}
                                >
                                  {d.status === 'created'
                                    ? 'Criado'
                                    : d.status === 'updated'
                                      ? 'Atualizado'
                                      : d.status === 'ignored'
                                        ? 'Ignorado'
                                        : 'Erro'}
                                </Badge>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-center py-6 text-slate-400">
                        <Info className="w-8 h-8 mx-auto mb-2 opacity-50" />
                        <p>
                          Nenhuma sincronização registrada. Configure a chave de API e clique em
                          "Sincronizar Clientes Agora".
                        </p>
                      </div>
                    )}

                    {asaasSyncError && (
                      <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-start gap-2">
                        <XCircle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                        <span>{asaasSyncError}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Coluna 3: Dicas & Status */}
              <div className="space-y-6">
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-blue-700" />
                      Como Conectar
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4 space-y-3 text-[11px] text-slate-600">
                    <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-600"></span> 1. Gerar
                        Chave
                      </p>
                      <p className="text-slate-500 leading-relaxed">
                        No painel Asaas (Configurações &gt; Integrações), gere uma chave de API e
                        cole no campo ao lado.
                      </p>
                    </div>
                    <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span> 2. Testar
                        Conexão
                      </p>
                      <p className="text-slate-500 leading-relaxed">
                        Clique em "Testar Conexão" para validar a chave e a URL base antes de
                        sincronizar.
                      </p>
                    </div>
                    <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-orange-600"></span> 3.
                        Sincronizar
                      </p>
                      <p className="text-slate-500 leading-relaxed">
                        Clique em "Sincronizar Clientes Agora" para enviar os cadastros com CPF/CNPJ
                        ao Asaas.
                      </p>
                    </div>

                    {asaasTestResult && (
                      <div
                        className={`p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
                          asaasTestResult.success
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                        }`}
                      >
                        {asaasTestResult.success ? (
                          <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        )}
                        <span>{asaasTestResult.message}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </ErrorBoundary>
        </TabsContent>

        {/* TAB BANCO INTER */}
        <TabsContent value="inter" className="space-y-6">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba Banco Inter"
            fallbackMessage="Ocorreu uma falha ao renderizar as configurações do Banco Inter. Você pode tentar recarregar esta aba."
            onReset={loadInterData}
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Colunas 1 e 2: Formulário */}
              <div className="lg:col-span-2 space-y-6">
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={
                              hasInterConfigured
                                ? 'bg-orange-50 text-orange-700 border-orange-200 text-[10px] font-bold'
                                : 'bg-slate-100 text-slate-700 border-slate-200 text-[10px] font-bold'
                            }
                          >
                            {hasInterConfigured
                              ? '● Credenciais Configuradas'
                              : '○ Configuração Pendente'}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] font-bold uppercase"
                          >
                            {interEnvironment === 'sandbox'
                              ? 'Ambiente Sandbox'
                              : 'Ambiente Produção'}
                          </Badge>
                        </div>
                        <CardTitle className="text-lg font-bold text-slate-900 mt-1">
                          Banco Inter — Cobrança (Boleto & Pix)
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                          Geração de boletos e Pix Copia e Cola com baixa automática via webhook do
                          Inter.
                        </CardDescription>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleTestInterConnection}
                        disabled={interTesting || interLoading}
                        className="text-xs font-semibold"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 mr-1.5 ${interTesting ? 'animate-spin' : ''}`}
                        />
                        {interTesting ? 'Testando...' : 'Testar Conexão'}
                      </Button>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-5">
                    <form onSubmit={handleSaveInterConfig} className="space-y-4 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* R1: Ambiente com auto-preenchimento da URL base */}
                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">
                            Ambiente do Banco Inter
                          </Label>
                          <Select
                            value={interEnvironment || 'production'}
                            onValueChange={(val: any) => handleInterEnvironmentChange(val)}
                          >
                            <SelectTrigger className="bg-white text-xs">
                              <SelectValue placeholder="Selecione o ambiente..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="production">Produção (Oficial)</SelectItem>
                              <SelectItem value="sandbox">Sandbox (Testes)</SelectItem>
                            </SelectContent>
                          </Select>
                          <p className="text-[10px] text-slate-400">
                            Trocar o ambiente auto-preenche a URL base abaixo (editável).
                          </p>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">URL Base</Label>
                          <Input
                            value={interBaseUrl}
                            onChange={(e) => setInterBaseUrl(e.target.value)}
                            placeholder={INTER_PRODUCTION_BASE_URL}
                            className="font-mono text-xs"
                          />
                          <p className="text-[10px] text-slate-400">
                            Produção: {INTER_PRODUCTION_BASE_URL} · Sandbox:{' '}
                            {INTER_SANDBOX_BASE_URL}
                          </p>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">Client ID</Label>
                          <Input
                            value={interClientId}
                            onChange={(e) => setInterClientId(e.target.value)}
                            placeholder="ID da aplicação criada no Internet Banking"
                            className="font-mono text-xs"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                            <span>Client Secret</span>
                            {interConfig?.has_client_secret && (
                              <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                Atual: {interConfig?.masked_client_secret}
                              </span>
                            )}
                          </Label>
                          <Input
                            type="password"
                            value={interClientSecretInput}
                            onChange={(e) => setInterClientSecretInput(e.target.value)}
                            placeholder={
                              interConfig?.has_client_secret
                                ? '●●●●●●●●●● (Digite um novo para alterar)'
                                : 'Secret da aplicação'
                            }
                            className="font-mono text-xs"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">
                            Chave Pix (recebimento)
                          </Label>
                          <Input
                            value={interPixKeyInput}
                            onChange={(e) => setInterPixKeyInput(e.target.value)}
                            placeholder="CNPJ do escritório ou chave aleatória"
                            className="font-mono text-xs"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">
                            Número da Conta (com dígito)
                          </Label>
                          <Input
                            value={interAccountNumberInput}
                            onChange={(e) => setInterAccountNumberInput(e.target.value)}
                            placeholder="Ex.: 12345678-9"
                            className="font-mono text-xs"
                          />
                        </div>
                      </div>

                      {/* R2: Certificados — colar OU anexar arquivo */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                            <span>Certificado (cert.crt / .pem)</span>
                            {hasInterCertSaved && (
                              <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0 h-4">
                                Certificado Salvo
                              </Badge>
                            )}
                          </Label>
                          <Textarea
                            value={interCertPemInput}
                            onChange={(e) => setInterCertPemInput(e.target.value)}
                            placeholder={
                              interConfig?.has_cert
                                ? '●●● (certificado já salvo — cole um novo para alterar)'
                                : '-----BEGIN CERTIFICATE----- ...'
                            }
                            rows={3}
                            className="font-mono text-[10px]"
                          />
                          <div className="flex items-center gap-2">
                            <Input
                              type="file"
                              accept={INTER_CERTIFICATE_ACCEPT}
                              onChange={(e) => handleInterCertificateFile(e, 'cert')}
                              className="text-[10px] h-7 file:text-[10px] file:px-2 file:py-0.5"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                            <span>Chave Privada (key.key / .pem)</span>
                            {hasInterKeySaved && (
                              <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0 h-4">
                                Chave Privada Salva
                              </Badge>
                            )}
                          </Label>
                          <Textarea
                            value={interKeyPemInput}
                            onChange={(e) => setInterKeyPemInput(e.target.value)}
                            placeholder={
                              interConfig?.has_key
                                ? '●●● (chave já salva — cole uma nova para alterar)'
                                : '-----BEGIN PRIVATE KEY----- ...'
                            }
                            rows={3}
                            className="font-mono text-[10px]"
                          />
                          <div className="flex items-center gap-2">
                            <Input
                              type="file"
                              accept={INTER_CERTIFICATE_ACCEPT}
                              onChange={(e) => handleInterCertificateFile(e, 'key')}
                              className="text-[10px] h-7 file:text-[10px] file:px-2 file:py-0.5"
                            />
                          </div>
                        </div>

                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-xs font-semibold text-slate-800">
                            Senha do arquivo .pfx/.p12 (opcional)
                          </Label>
                          <Input
                            type="password"
                            value={interPfxPasswordInput}
                            onChange={(e) => setInterPfxPasswordInput(e.target.value)}
                            placeholder="Somente se o anexo for .pfx/.p12"
                            className="font-mono text-xs"
                          />
                        </div>
                      </div>

                      <div className="p-2.5 bg-amber-50/70 rounded-lg border border-amber-200/70 text-[11px] text-amber-900 flex items-start gap-2">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-700 mt-0.5 shrink-0" />
                        <span>
                          <strong>Aviso mTLS:</strong> a API do Banco Inter exige certificado
                          digital (mTLS) em cada requisição. A plataforma atual grava e guarda as
                          credenciais e os PEMs, mas o servidor de execução ainda não anexa
                          certificado cliente às chamadas — a cobrança efetiva pelo Inter pode
                          falhar. Enquanto isso, use o <strong>Asaas</strong> (aba ao lado) como
                          provedor funcional.
                        </span>
                      </div>

                      {/* R3: Método HTTP + path do endpoint separados da URL base */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">
                            Método HTTP (webhook)
                          </Label>
                          <Select
                            value={interHttpMethod}
                            onValueChange={(val: any) => setInterHttpMethod(val)}
                          >
                            <SelectTrigger className="bg-white text-xs">
                              <SelectValue placeholder="Método..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="PUT">PUT (oficial p/ cadastrar)</SelectItem>
                              <SelectItem value="POST">POST</SelectItem>
                              <SelectItem value="GET">GET (consulta)</SelectItem>
                              <SelectItem value="DELETE">DELETE (remover)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-xs font-semibold text-slate-800">
                            Path do Endpoint (separado da URL base)
                          </Label>
                          <Input
                            value={interEndpointPath}
                            onChange={(e) => setInterEndpointPath(e.target.value)}
                            placeholder={INTER_DEFAULT_ENDPOINT_PATH}
                            className="font-mono text-xs"
                          />
                          <p className="text-[10px] text-slate-400">
                            Preencha {'{tipoWebhook}'} conforme o Inter (ex.: boleto.incluido,
                            boleto.pago). O token OAuth é sempre POST em /oauth/v2/token.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                          Credenciais armazenadas cifradas nas configurações do escritório.
                        </div>

                        <Button
                          type="submit"
                          disabled={interSaving}
                          className="bg-orange-700 hover:bg-orange-800 text-white text-xs gap-1.5"
                        >
                          {interSaving ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          {interSaving ? 'Salvando...' : 'Salvar Configuração Banco Inter'}
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              </div>

              {/* Coluna 3: Provedor preferido + dicas */}
              <div className="space-y-6">
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Sliders className="w-4 h-4 text-orange-700" />
                      Provedor de Pagamento Preferido
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      Define qual emissor é usado ao enviar cobranças e faturas.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-4 space-y-3 text-xs">
                    <div
                      className={`p-3 rounded-lg border space-y-2 ${
                        interDefaultProvider === 'asaas'
                          ? 'bg-emerald-50/70 border-emerald-300'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5">
                          <Building className="w-3.5 h-3.5 text-emerald-600" /> Asaas
                        </span>
                        {interDefaultProvider === 'asaas' && (
                          <Badge className="bg-emerald-600 text-white text-[9px]">Em uso</Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Provedor funcional: emite e dá baixa automática (webhook).
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={interDefaultProvider === 'asaas' || !hasAsaasConfigured}
                        onClick={() => handleSetPreferredProvider('asaas')}
                        className="text-[11px]"
                      >
                        Definir como preferido
                      </Button>
                    </div>

                    <div
                      className={`p-3 rounded-lg border space-y-2 ${
                        interDefaultProvider === 'inter'
                          ? 'bg-orange-50/70 border-orange-300'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5">
                          <Building className="w-3.5 h-3.5 text-orange-600" /> Banco Inter
                        </span>
                        {interDefaultProvider === 'inter' && (
                          <Badge className="bg-orange-600 text-white text-[9px]">Em uso</Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Requer mTLS funcional — consulte o aviso na coluna ao lado.
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={interDefaultProvider === 'inter' || !hasInterConfigured}
                        onClick={() => handleSetPreferredProvider('inter')}
                        className="text-[11px]"
                      >
                        Definir como preferido
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-orange-700" />
                      Como Conectar
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4 space-y-3 text-[11px] text-slate-600">
                    <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-orange-600"></span> 1.
                        Aplicação no Inter
                      </p>
                      <p className="text-slate-500 leading-relaxed">
                        No Internet Banking Inter (Desenvolvedor &gt; Aplicações), crie a aplicação
                        e habilite o escopo de cobrança boleto/PIX.
                      </p>
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span> 2.
                        Certificados
                      </p>
                      <p className="text-slate-500 leading-relaxed">
                        Baixe o certificado (.crt) e a chave privada (.key) gerados pelo Inter e
                        anexe-os nos campos ao lado (ou cole o conteúdo PEM).
                      </p>
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-600"></span> 3. Client
                        ID & Secret
                      </p>
                      <p className="text-slate-500 leading-relaxed">
                        Copie o Client ID e Client Secret gerados pelo Inter e cole nos campos ao
                        lado junto com o conteúdo dos certificados PEM.
                      </p>
                    </div>

                    <div className="p-2.5 bg-orange-50/60 rounded-lg border border-orange-200/60 text-[11px] text-orange-950 space-y-1">
                      <p className="font-bold flex items-center gap-1">
                        <Info className="w-3.5 h-3.5 text-orange-700" /> Bolepix e Baixa Automática:
                      </p>
                      <p className="text-slate-600 text-[10px] leading-relaxed">
                        As cobranças geradas geram tanto o código de barras tradicional quanto o QR
                        Code Pix Copia e Cola. Quando o cliente paga, a fatura recebe baixa
                        automática e gera o lançamento financeiro de receita.
                      </p>
                    </div>

                    {interTestResult && (
                      <div
                        className={`p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
                          interTestResult.success
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                        }`}
                      >
                        {interTestResult.success ? (
                          <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        )}
                        <span>{interTestResult.message}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </ErrorBoundary>
        </TabsContent>

        {/* TAB GOOGLE CALENDAR */}
        <TabsContent value="google" className="space-y-6">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba Google Calendar"
            fallbackMessage="Ocorreu um problema ao carregar os dados do Google Calendar. As demais abas do sistema continuam operando normalmente."
            onReset={loadGoogleStatus}
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Coluna 1 & 2: Status da Conexão & Credenciais OAuth */}
              <div className="lg:col-span-2 space-y-6">
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={
                              googleStatus?.status === 'conectado'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-bold'
                                : googleStatus?.status === 'expirado'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200 text-[10px] font-bold'
                                  : 'bg-slate-100 text-slate-700 border-slate-200 text-[10px] font-bold'
                            }
                          >
                            {googleStatus?.status === 'conectado'
                              ? '● Conectado & Sincronizando'
                              : googleStatus?.status === 'expirado'
                                ? '⚠ Sessão Expirada'
                                : '○ Desconectado'}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] font-bold"
                          >
                            Google Calendar API v3
                          </Badge>
                        </div>
                        <CardTitle className="text-lg font-bold text-slate-900 mt-1">
                          Vínculo Direto com Google Calendar
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                          Sincronização bidirecional em tempo real entre a aba Agenda do sistema e o
                          Google Agenda.
                        </CardDescription>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleSyncGoogleNow}
                          disabled={googleSyncing || googleStatus?.status !== 'conectado'}
                          className="text-xs font-semibold"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 mr-1.5 ${googleSyncing ? 'animate-spin' : ''}`}
                          />
                          {googleSyncing ? 'Sincronizando...' : 'Sincronizar Agora'}
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-5 space-y-5 text-xs">
                    {/* Card de Estado Conectado / Ação Principal */}
                    {googleStatus?.status === 'conectado' ? (
                      <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
                              <Calendar className="w-5 h-5" />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-emerald-950">
                                Conta Google Conectada
                              </p>
                              <p className="text-xs text-emerald-800 font-mono mt-0.5">
                                {googleStatus?.connected_email || 'Conta Principal (primary)'}
                              </p>
                            </div>
                          </div>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleDisconnectGoogle}
                            disabled={googleDisconnecting}
                            className="text-xs text-rose-700 border-rose-200 hover:bg-rose-50 hover:text-rose-800"
                          >
                            <Unlink className="w-3.5 h-3.5 mr-1" />
                            {googleDisconnecting ? 'Desconectando...' : 'Desconectar'}
                          </Button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-emerald-200/60 text-[11px] text-emerald-900">
                          <div>
                            <span className="text-emerald-700/80 block">Última Sincronização:</span>
                            <span className="font-semibold">
                              {formatBRDateTime(googleStatus?.last_sync, { fallback: 'Pendente' })}
                            </span>
                          </div>
                          <div>
                            <span className="text-emerald-700/80 block">
                              Eventos Sincronizados:
                            </span>
                            <span className="font-semibold">
                              {googleStatus?.synced_appointments_count ?? 0} compromisso(s)
                            </span>
                          </div>
                          <div>
                            <span className="text-emerald-700/80 block">Calendário:</span>
                            <span className="font-semibold font-mono">
                              {googleStatus?.calendar_id || 'primary'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-3">
                        <Calendar className="w-10 h-10 text-slate-300 mx-auto" />
                        <p className="text-sm text-slate-600 max-w-md mx-auto">
                          Conecte uma conta Google para espelhar automaticamente a agenda do
                          escritório. As credenciais OAuth do aplicativo devem estar configuradas
                          (abaixo).
                        </p>
                        <Button
                          onClick={handleConnectGoogle}
                          disabled={googleLoading || !googleStatus?.configured}
                          className="bg-blue-700 hover:bg-blue-800 text-white text-xs gap-1.5"
                        >
                          {googleLoading ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Link2 className="w-3.5 h-3.5" />
                          )}
                          {googleStatus?.configured
                            ? 'Conectar com Google'
                            : 'Configure as credenciais abaixo'}
                        </Button>
                      </div>
                    )}

                    {/* Credenciais OAuth */}
                    <div className="pt-2 border-t border-slate-100 space-y-3">
                      <Label className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                        Credenciais OAuth do Aplicativo (Google Cloud)
                      </Label>
                      {googleStatus?.configured && (
                        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-800 flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Credenciais configuradas
                          {googleStatus?.using_env_credentials
                            ? ' via variáveis de ambiente do servidor.'
                            : ' e salvas nas configurações do escritório.'}
                        </div>
                      )}

                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-700">
                            URI de Redirecionamento Autorizada
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => copyGoogleCallback(googleStatus?.callback_url || '')}
                            className="h-7 text-[10px] text-blue-700"
                          >
                            {copiedGoogleCallback ? (
                              <Check className="w-3 h-3 mr-1" />
                            ) : (
                              <Copy className="w-3 h-3 mr-1" />
                            )}
                            Copiar
                          </Button>
                        </div>
                        <code className="block text-[10px] font-mono bg-white p-2 rounded border border-slate-200 break-all">
                          {googleStatus?.callback_url || 'Indisponível'}
                        </code>
                        <p className="text-[10px] text-slate-500">
                          Adicione exatamente esta URI em "Authorized redirect URIs" no Google Cloud
                          Console.
                        </p>
                      </div>

                      {!googleStatus?.configured && (
                        <form
                          onSubmit={handleSaveGoogleCreds}
                          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                        >
                          <div className="space-y-1">
                            <Label className="text-[11px] font-semibold text-slate-800">
                              Client ID
                            </Label>
                            <Input
                              value={googleCredsForm.client_id}
                              onChange={(e) =>
                                setGoogleCredsForm((f) => ({ ...f, client_id: e.target.value }))
                              }
                              placeholder="xxxxx.apps.googleusercontent.com"
                              className="font-mono text-[11px]"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px] font-semibold text-slate-800">
                              Client Secret
                            </Label>
                            <Input
                              type="password"
                              value={googleCredsForm.client_secret}
                              onChange={(e) =>
                                setGoogleCredsForm((f) => ({ ...f, client_secret: e.target.value }))
                              }
                              placeholder="GOCSPX-..."
                              className="font-mono text-[11px]"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <Button
                              type="submit"
                              size="sm"
                              disabled={savingGoogleCreds}
                              className="bg-blue-900 hover:bg-blue-950 text-white text-xs gap-1.5"
                            >
                              {savingGoogleCreds ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Save className="w-3.5 h-3.5" />
                              )}
                              {savingGoogleCreds ? 'Salvando...' : 'Salvar Credenciais'}
                            </Button>
                          </div>
                        </form>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* Logs de Sincronização */}
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Radio className="w-4 h-4 text-blue-700" />
                      Histórico de Sincronização
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      Últimos eventos trocados com o Google Calendar.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-4">
                    {googleLogs && googleLogs.length > 0 ? (
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {googleLogs.map((log) => (
                          <div
                            key={log.id}
                            className="p-2.5 border border-slate-100 rounded-lg flex items-start justify-between gap-2"
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                {log.direction === 'inbound' ? (
                                  <ArrowDownLeft className="w-3 h-3 text-blue-600" />
                                ) : log.direction === 'outbound' ? (
                                  <ArrowUpRight className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <RefreshCw className="w-3 h-3 text-purple-600" />
                                )}
                                <span className="text-[11px] font-semibold text-slate-800">
                                  {log.direction === 'inbound'
                                    ? 'Google → Sistema'
                                    : log.direction === 'outbound'
                                      ? 'Sistema → Google'
                                      : 'Bidirecional'}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-500">
                                {log.details || log.error_message || '—'}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <Badge
                                variant="outline"
                                className={`text-[9px] ${
                                  log.status === 'sucesso'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : log.status === 'erro'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}
                              >
                                {log.status}
                              </Badge>
                              <p className="text-[9px] text-slate-400 mt-1">
                                {formatBRDateTime(log.created, { fallback: '-' })}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-6 text-slate-400 text-xs">
                        Nenhum evento de sincronização registrado ainda.
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Coluna 3: dicas Google */}
              <div className="space-y-6">
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-blue-700" />
                      Requisitos
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4 space-y-3 text-[11px] text-slate-600">
                    <ol className="list-decimal list-inside space-y-2">
                      <li>
                        No Google Cloud Console, habilite a <strong>Calendar API v3</strong>.
                      </li>
                      <li>
                        Crie um OAuth Client (Web) e cadastre a URI de redirecionamento exibida ao
                        lado.
                      </li>
                      <li>
                        Cole Client ID e Client Secret aqui e clique em "Conectar com Google".
                      </li>
                    </ol>
                    <p className="text-[10px] text-slate-500">
                      A sincronização automática ocorre em tempo real (criação/edição de
                      compromissos) e pode ser disparada manualmente a qualquer momento.
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </ErrorBoundary>
        </TabsContent>

        {/* TAB SERVIÇOS FISCAIS */}
        <TabsContent value="services" className="space-y-6">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba Serviços Fiscais"
            fallbackMessage="Não foi possível renderizar a lista de conectores fiscais."
            onReset={loadData}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {TARGET_SERVICES.map((svc) => {
                const saved = integrations.find((i) => i.service === svc.service)
                return (
                  <Card key={svc.service} className="border-slate-200 shadow-xs bg-white">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                          <Globe className="w-4 h-4 text-blue-700" />
                          {svc.name}
                        </CardTitle>
                        <Badge
                          variant="outline"
                          className={`text-[9px] ${
                            saved?.enabled
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {saved?.enabled ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </div>
                      <CardDescription className="text-[11px]">{svc.tag}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        {svc.description}
                      </p>
                      {saved?.certificate_filename && (
                        <p className="text-[10px] font-mono text-slate-400">
                          Cert: {saved.certificate_filename}
                        </p>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openConfigModal(svc)}
                        className="w-full text-xs"
                      >
                        {saved ? 'Editar Configuração' : 'Configurar Serviço'}
                      </Button>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          </ErrorBoundary>
        </TabsContent>

        {/* TAB WHATSAPP & Ô VILA */}
        <TabsContent value="whatsapp" className="space-y-6">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba WhatsApp"
            fallbackMessage="Ocorreu uma falha ao renderizar as configurações do WhatsApp."
            onReset={loadData}
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-green-600" />
                      Configuração do WhatsApp Business
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      API oficial Meta Cloud (graph.facebook.com). Envia cobranças, avisos e tria
                      mensagens de clientes.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-5">
                    <form onSubmit={handleSaveWhatsAppConfig} className="space-y-4 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">Provedor</Label>
                          <Select
                            value={waForm.provider || 'none'}
                            onValueChange={(val: any) =>
                              setWaForm((f) => ({ ...f, provider: val }))
                            }
                          >
                            <SelectTrigger className="bg-white text-xs">
                              <SelectValue placeholder="Selecione..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Não configurado</SelectItem>
                              <SelectItem value="meta_cloud">
                                Meta Cloud API (Oficial — recomendado)
                              </SelectItem>
                              <SelectItem value="gateway">
                                Gateway (Estrutura experimental)
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">
                            Número do Remetente
                          </Label>
                          <Input
                            value={waForm.sender_number || ''}
                            onChange={(e) =>
                              setWaForm((f) => ({ ...f, sender_number: e.target.value }))
                            }
                            placeholder="55 67 99999-0000"
                            className="text-xs"
                          />
                        </div>

                        {waForm.provider === 'meta_cloud' && (
                          <>
                            <div className="space-y-1">
                              <Label className="text-xs font-semibold text-slate-800">
                                Phone Number ID (Meta)
                              </Label>
                              <Input
                                value={waForm.phone_number_id || ''}
                                onChange={(e) =>
                                  setWaForm((f) => ({ ...f, phone_number_id: e.target.value }))
                                }
                                placeholder="ID do número no painel Meta for Developers"
                                className="font-mono text-xs"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs font-semibold text-slate-800">
                                Token de Acesso (Meta)
                              </Label>
                              <Input
                                type="password"
                                value={waForm.api_token || ''}
                                onChange={(e) =>
                                  setWaForm((f) => ({ ...f, api_token: e.target.value }))
                                }
                                placeholder="EAAG..."
                                className="font-mono text-xs"
                              />
                            </div>
                            <div className="space-y-1 sm:col-span-2">
                              <Label className="text-xs font-semibold text-slate-800">
                                Webhook Secret (Verify Token)
                              </Label>
                              <Input
                                value={waForm.webhook_secret || ''}
                                onChange={(e) =>
                                  setWaForm((f) => ({ ...f, webhook_secret: e.target.value }))
                                }
                                placeholder="Segredo para validação do webhook no Meta"
                                className="font-mono text-xs"
                              />
                            </div>
                          </>
                        )}

                        {waForm.provider === 'gateway' && (
                          <>
                            <div className="space-y-1">
                              <Label className="text-xs font-semibold text-slate-800">
                                URL da API do Gateway
                              </Label>
                              <Input
                                value={waForm.api_url || ''}
                                onChange={(e) =>
                                  setWaForm((f) => ({ ...f, api_url: e.target.value }))
                                }
                                placeholder="https://..."
                                className="font-mono text-xs"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs font-semibold text-slate-800">
                                Nome da Instância
                              </Label>
                              <Input
                                value={waForm.instance_name || ''}
                                onChange={(e) =>
                                  setWaForm((f) => ({ ...f, instance_name: e.target.value }))
                                }
                                placeholder="vilamaior"
                                className="font-mono text-xs"
                              />
                            </div>
                          </>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">
                            Saudação Padrão (novo contato)
                          </Label>
                          <Textarea
                            value={waForm.default_greeting || ''}
                            onChange={(e) =>
                              setWaForm((f) => ({ ...f, default_greeting: e.target.value }))
                            }
                            rows={3}
                            className="text-[11px]"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">
                            Palavras-chave de Escalonamento (separadas por vírgula)
                          </Label>
                          <Textarea
                            value={waForm.escalation_keywords || ''}
                            onChange={(e) =>
                              setWaForm((f) => ({ ...f, escalation_keywords: e.target.value }))
                            }
                            rows={3}
                            className="text-[11px]"
                          />
                        </div>
                        <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200">
                          <div>
                            <p className="text-[11px] font-bold text-slate-800">
                              Auto-resposta ativa
                            </p>
                            <p className="text-[10px] text-slate-500">
                              Responde automaticamente com a saudação padrão.
                            </p>
                          </div>
                          <Switch
                            checked={waForm.auto_reply_enabled ?? true}
                            onCheckedChange={(v) =>
                              setWaForm((f) => ({ ...f, auto_reply_enabled: v }))
                            }
                          />
                        </div>
                        <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200">
                          <div>
                            <p className="text-[11px] font-bold text-slate-800">
                              Responder a contatos recorrentes
                            </p>
                            <p className="text-[10px] text-slate-500">
                              Envia a saudação também a quem já foi atendido antes.
                            </p>
                          </div>
                          <Switch
                            checked={waForm.auto_reply_recurrent_contacts ?? true}
                            disabled={!waForm.auto_reply_enabled}
                            onCheckedChange={(v) =>
                              setWaForm((f) => ({ ...f, auto_reply_recurrent_contacts: v }))
                            }
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleTestWhatsApp}
                          disabled={waTesting}
                          className="text-xs"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 mr-1.5 ${waTesting ? 'animate-spin' : ''}`}
                          />
                          {waTesting ? 'Testando...' : 'Testar Conexão'}
                        </Button>
                        <Button
                          type="submit"
                          disabled={waSaving}
                          className="bg-green-700 hover:bg-green-800 text-white text-xs gap-1.5"
                        >
                          {waSaving ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          {waSaving ? 'Salvando...' : 'Salvar Configuração WhatsApp'}
                        </Button>
                      </div>

                      {waTestResult && (
                        <div
                          className={`p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
                            waTestResult.success
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-rose-50 border-rose-200 text-rose-800'
                          }`}
                        >
                          {waTestResult.success ? (
                            <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                          )}
                          <span>{waTestResult.message}</span>
                        </div>
                      )}
                    </form>
                  </CardContent>
                </Card>

                {/* Mensagens recentes */}
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Bot className="w-4 h-4 text-green-700" />
                      Triagem Recente (Ô Vila!)
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      Últimas mensagens recebidas e classificadas automaticamente.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-4">
                    {waMessages && waMessages.length > 0 ? (
                      <div className="space-y-2 max-h-72 overflow-y-auto">
                        {waMessages.slice(0, 20).map((m) => (
                          <div
                            key={m.id}
                            className="p-2.5 border border-slate-100 rounded-lg flex items-start justify-between gap-2"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-1.5">
                                {m.direction === 'inbound' ? (
                                  <ArrowDownLeft className="w-3 h-3 text-blue-600" />
                                ) : (
                                  <ArrowUpRight className="w-3 h-3 text-green-600" />
                                )}
                                <span className="text-[11px] font-semibold text-slate-800 truncate">
                                  {m.expand?.client_id?.name ||
                                    m.contact_name ||
                                    m.phone ||
                                    'Sem nome'}
                                </span>
                                {m.priority === 'alta' && (
                                  <Flame className="w-3 h-3 text-rose-500" />
                                )}
                              </div>
                              <p className="text-[10px] text-slate-500 truncate">{m.content}</p>
                            </div>
                            <div className="text-right shrink-0 space-y-1">
                              <Badge
                                variant="outline"
                                className="text-[9px] bg-slate-50 text-slate-600 border-slate-200"
                              >
                                {m.classification || m.status}
                              </Badge>
                              <p className="text-[9px] text-slate-400">
                                {formatBRTime(m.created, { fallback: '-' })}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-6 text-slate-400 text-xs">
                        Nenhuma mensagem recebida ainda.
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Coluna 3: Webhook URL */}
              <div className="space-y-6">
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Radio className="w-4 h-4 text-green-700" />
                      URL do Webhook (Meta)
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4 space-y-2 text-[11px] text-slate-600">
                    <code className="block text-[10px] font-mono bg-slate-50 p-2 rounded border border-slate-200 break-all">
                      {webhookUrl}
                    </code>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copyToClipboard(webhookUrl)}
                      className="w-full text-xs"
                    >
                      {copiedWebhook ? (
                        <Check className="w-3.5 h-3.5 mr-1.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 mr-1.5" />
                      )}
                      Copiar URL
                    </Button>
                    <p className="text-[10px] text-slate-500">
                      Cadastre esta URL no painel Meta for Developers (WhatsApp &gt; Webhooks) com o
                      verify token informado na configuração.
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </ErrorBoundary>
        </TabsContent>

        {/* TAB DOCUMENTOS FISCAIS */}
        <TabsContent value="fiscal" className="space-y-6">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba Documentos Fiscais"
            fallbackMessage="Não foi possível carregar a lista de documentos fiscais."
            onReset={loadData}
          >
            <Card className="border-slate-200 shadow-xs bg-white">
              <CardHeader className="pb-3 border-b border-slate-100">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <FileCheck className="w-4 h-4 text-blue-700" />
                      Documentos Fiscais Emitidos
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      Registros de NF-e / NFS-e e seus status de transmissão.
                    </CardDescription>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => setOpenEmitDialog(true)}
                    className="bg-blue-900 hover:bg-blue-950 text-white text-xs gap-1.5"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    Registrar Emissão
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                {fiscalDocs && fiscalDocs.length > 0 ? (
                  <div className="border border-slate-100 rounded-lg divide-y divide-slate-50">
                    {fiscalDocs.map((doc) => (
                      <div key={doc.id} className="p-3 flex items-center justify-between gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-xs font-semibold text-slate-800 truncate">
                            {doc.type} {doc.number} —{' '}
                            {doc.expand?.client_id?.name || 'Cliente não vinculado'}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {formatBRDate(doc.issue_date)} ·{' '}
                            {doc.value?.toLocaleString('pt-BR', {
                              style: 'currency',
                              currency: 'BRL',
                            })}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={`text-[9px] ${
                            doc.status === 'autorizada'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : doc.status === 'rejeitada' || doc.status === 'cancelada'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {doc.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-slate-400 text-xs space-y-2">
                    <FileCheck className="w-8 h-8 mx-auto opacity-50" />
                    <p>Nenhum documento fiscal registrado. Use "Registrar Emissão" acima.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </ErrorBoundary>
        </TabsContent>

        {/* TAB WEBHOOK FISCAL */}
        <TabsContent value="webhook" className="space-y-6">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba Webhook Fiscal"
            fallbackMessage="Não foi possível renderizar a configuração do webhook fiscal."
            onReset={loadData}
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="border-slate-200 shadow-xs bg-white">
                <CardHeader className="pb-3 border-b border-slate-100">
                  <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Plug className="w-4 h-4 text-blue-700" />
                    Endereço do Webhook Fiscal
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Endereço que provedores externos devem chamar para reportar eventos fiscais.
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-4 space-y-2 text-[11px] text-slate-600">
                  <code className="block text-[10px] font-mono bg-slate-50 p-2 rounded border border-slate-200 break-all">
                    {webhookUrl}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyToClipboard(webhookUrl)}
                    className="w-full text-xs"
                  >
                    {copiedWebhook ? (
                      <Check className="w-3.5 h-3.5 mr-1.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    Copiar URL
                  </Button>
                  <p className="text-[10px] text-slate-500">
                    Este endpoint valida a autenticidade do remetente (quando o provedor enviar
                    assinatura) e atualiza o status dos documentos fiscais vinculados.
                  </p>
                </CardContent>
              </Card>

              <Card className="border-slate-200 shadow-xs bg-white">
                <CardHeader className="pb-3 border-b border-slate-100">
                  <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <ExternalLink className="w-4 h-4 text-slate-600" />
                    Eventos Recentes
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                  {fiscalDocs && fiscalDocs.length > 0 ? (
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {fiscalDocs.slice(0, 10).map((doc) => (
                        <div
                          key={doc.id}
                          className="p-2.5 border border-slate-100 rounded-lg flex items-center justify-between gap-2"
                        >
                          <span className="text-[11px] text-slate-700 truncate">
                            {doc.type} {doc.number}
                          </span>
                          <Badge variant="outline" className="text-[9px]">
                            {doc.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-6 text-slate-400 text-xs">
                      Nenhum evento registrado ainda.
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </ErrorBoundary>
        </TabsContent>

        {/* DIALOG: Confirmação de Sincronização Asaas */}
        <Dialog open={asaasConfirmSyncOpen} onOpenChange={setAsaasConfirmSyncOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-900">
                Sincronizar clientes com o Asaas?
              </DialogTitle>
              <DialogDescription className="text-xs">
                O sistema enviará os cadastros de clientes do escritório (apenas os que possuem
                CPF/CNPJ) para o Asaas, criando ou vinculando registros. A operação é segura e pode
                ser repetida.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAsaasConfirmSyncOpen(false)}
                disabled={asaasSyncing}
              >
                Cancelar
              </Button>
              <Button
                size="sm"
                onClick={handleSyncAsaasCustomers}
                disabled={asaasSyncing}
                className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs"
              >
                {asaasSyncing ? <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1.5" /> : null}
                {asaasSyncing ? 'Sincronizando...' : 'Sincronizar Agora'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* DIALOG: Emissão de Nota Fiscal */}
        <Dialog open={openEmitDialog} onOpenChange={setOpenEmitDialog}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-900">
                Registrar Emissão de Nota Fiscal
              </DialogTitle>
              <DialogDescription className="text-xs">
                Cria um registro de NF-e/NFS-e em "Pendente de Envio" vinculado ao cliente.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleEmitInvoice} className="space-y-3 text-xs">
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-slate-800">
                  Cliente (tomador)
                </Label>
                <Select
                  value={emitForm.client_id}
                  onValueChange={(val) => setEmitForm((f) => ({ ...f, client_id: val }))}
                >
                  <SelectTrigger className="bg-white text-xs">
                    <SelectValue placeholder="Selecione o cliente..." />
                  </SelectTrigger>
                  <SelectContent>
                    {clients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold text-slate-800">Tipo</Label>
                  <Select
                    value={emitForm.type}
                    onValueChange={(val: any) => setEmitForm((f) => ({ ...f, type: val }))}
                  >
                    <SelectTrigger className="bg-white text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NFS-e">NFS-e</SelectItem>
                      <SelectItem value="NF-e">NF-e</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold text-slate-800">
                    Número (opcional)
                  </Label>
                  <Input
                    value={emitForm.number}
                    onChange={(e) => setEmitForm((f) => ({ ...f, number: e.target.value }))}
                    placeholder="Automático"
                    className="text-xs"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-slate-800">Valor (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={emitForm.value}
                  onChange={(e) => setEmitForm((f) => ({ ...f, value: e.target.value }))}
                  placeholder="0,00"
                  className="text-xs"
                />
              </div>
              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setOpenEmitDialog(false)}
                  disabled={emitting}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={emitting}
                  className="bg-blue-900 hover:bg-blue-950 text-white text-xs"
                >
                  {emitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1.5" /> : null}
                  {emitting ? 'Registrando...' : 'Registrar'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* DIALOG: Configuração de Serviço Fiscal */}
        <Dialog open={!!editingService} onOpenChange={(o) => !o && setEditingService(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-900">
                {editingService?.name}
              </DialogTitle>
              <DialogDescription className="text-xs">
                {editingService?.description}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-slate-800">Base URL</Label>
                <Input
                  value={formData.base_url}
                  onChange={(e) => setFormData((f) => ({ ...f, base_url: e.target.value }))}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-slate-800">API Key</Label>
                <Input
                  value={formData.api_key}
                  onChange={(e) => setFormData((f) => ({ ...f, api_key: e.target.value }))}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-slate-800">API Secret</Label>
                <Input
                  type="password"
                  value={formData.api_secret}
                  onChange={(e) => setFormData((f) => ({ ...f, api_secret: e.target.value }))}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-slate-800">
                  Certificado Digital (nome do arquivo)
                </Label>
                <Input
                  value={formData.certificate_filename}
                  onChange={(e) =>
                    setFormData((f) => ({ ...f, certificate_filename: e.target.value }))
                  }
                  placeholder="certificado.pfx"
                  className="font-mono text-xs"
                />
              </div>
              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[11px] font-bold text-slate-800">Serviço Ativo</span>
                <Switch
                  checked={formData.enabled}
                  onCheckedChange={(v) => setFormData((f) => ({ ...f, enabled: v }))}
                />
              </div>

              {testResult && (
                <div
                  className={`p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
                    testResult.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {testResult.success ? (
                    <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  )}
                  <span>{testResult.message}</span>
                </div>
              )}
            </div>
            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleTestConnection}
                disabled={testing}
                className="text-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${testing ? 'animate-spin' : ''}`} />
                {testing ? 'Testando...' : 'Testar Conexão'}
              </Button>
              <Button
                size="sm"
                onClick={handleSaveConfig}
                disabled={saving}
                className="bg-blue-900 hover:bg-blue-950 text-white text-xs"
              >
                {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1.5" /> : null}
                {saving ? 'Salvando...' : 'Salvar'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Tabs>
    </div>
  )
}

export default Integracoes
