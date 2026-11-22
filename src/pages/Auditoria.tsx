import { useState, useEffect, useCallback } from 'react'
import { auditService, AuditLog } from '@/services/audit'
import { aiGovernanceService, AIUsageLog } from '@/services/ai-governance'
import { useAuth } from '@/hooks/use-auth'
import { exportAllTablesToCsv } from '@/services/global-backup'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  ShieldCheck,
  Search,
  Filter,
  RefreshCw,
  Cpu,
  FileText,
  User,
  Clock,
  Sparkles,
  ArrowRight,
  Database,
  Calendar,
  Layers,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Download,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatBRDateTime } from '@/lib/date-utils'

export function Auditoria() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState<'system' | 'ai'>('system')

  // Estado da aba Sistema (audit_logs)
  const [systemLogs, setSystemLogs] = useState<AuditLog[]>([])
  const [systemLoading, setSystemLoading] = useState(true)
  const [systemPage, setSystemPage] = useState(1)
  const [systemTotalPages, setSystemTotalPages] = useState(1)
  const [systemTotalItems, setSystemTotalItems] = useState(0)
  const [selectedCollection, setSelectedCollection] = useState('all')
  const [selectedAction, setSelectedAction] = useState('all')
  const [selectedOrigin, setSelectedOrigin] = useState('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  // Estado da aba IA (ai_usage_logs)
  const [aiLogs, setAiLogs] = useState<AIUsageLog[]>([])
  const [aiLoading, setAiLoading] = useState(true)
  const [aiPage, setAiPage] = useState(1)
  const [aiTotalPages, setAiTotalPages] = useState(1)
  const [aiTotalItems, setAiTotalItems] = useState(0)
  const [selectedAiAction, setSelectedAiAction] = useState('all')

  // Modal / Detalhe de log
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLog | null>(null)
  const [selectedAiLog, setSelectedAiLog] = useState<AIUsageLog | null>(null)

  // Backup CSV global (Proprietário)
  const { isProprietario } = useAuth()
  const [exportingBackup, setExportingBackup] = useState(false)
  const [backupProgress, setBackupProgress] = useState<string>('')

  // Carregar audit_logs
  const loadSystemLogs = useCallback(async () => {
    setSystemLoading(true)
    try {
      const res = await auditService.getAuditLogs({
        page: systemPage,
        perPage: 25,
        collectionName: selectedCollection,
        action: selectedAction,
        origin: selectedOrigin,
        search: searchTerm,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      })
      setSystemLogs(Array.isArray(res?.items) ? res.items : [])
      setSystemTotalPages(Number(res?.totalPages) || 1)
      setSystemTotalItems(Number(res?.totalItems) || 0)
    } catch (err) {
      console.error('Erro ao carregar logs de auditoria:', err)
      setSystemLogs([])
      setSystemTotalPages(1)
      setSystemTotalItems(0)
    } finally {
      setSystemLoading(false)
    }
  }, [
    systemPage,
    selectedCollection,
    selectedAction,
    selectedOrigin,
    searchTerm,
    startDate,
    endDate,
  ])

  // Carregar ai_usage_logs
  const loadAiLogs = useCallback(async () => {
    setAiLoading(true)
    try {
      const res = await aiGovernanceService.getAIUsageLogs({
        page: aiPage,
        perPage: 25,
        actionType: selectedAiAction,
      })
      setAiLogs(Array.isArray(res?.items) ? res.items : [])
      setAiTotalPages(Number(res?.totalPages) || 1)
      setAiTotalItems(Number(res?.totalItems) || 0)
    } catch (err) {
      console.error('Erro ao carregar logs de uso de IA:', err)
      setAiLogs([])
      setAiTotalPages(1)
      setAiTotalItems(0)
    } finally {
      setAiLoading(false)
    }
  }, [aiPage, selectedAiAction])

  useEffect(() => {
    if (activeTab === 'system') {
      loadSystemLogs()
    } else {
      loadAiLogs()
    }
  }, [activeTab, loadSystemLogs, loadAiLogs])

  const getActionBadge = (action?: string) => {
    switch (action || '') {
      case 'create':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-none">
            Criação
          </Badge>
        )
      case 'update':
        return (
          <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100 border-none">
            Atualização
          </Badge>
        )
      case 'liquidate':
        return (
          <Badge className="bg-teal-100 text-teal-800 hover:bg-teal-100 border-none font-semibold">
            Baixa / Liquidação
          </Badge>
        )
      case 'unliquidate':
        return (
          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border-none">
            Estorno Baixa
          </Badge>
        )
      case 'delete':
        return (
          <Badge className="bg-rose-100 text-rose-800 hover:bg-rose-100 border-none">
            Exclusão
          </Badge>
        )
      case 'system_alert':
        return (
          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border-none">
            Alerta
          </Badge>
        )
      default:
        return <Badge variant="outline">{action}</Badge>
    }
  }

  const getOriginBadge = (origin?: string) => {
    switch (origin) {
      case 'ai_agent':
        return (
          <Badge className="bg-purple-100 text-purple-800 border-none flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> Agente IA
          </Badge>
        )
      case 'webhook':
        return <Badge className="bg-amber-100 text-amber-800 border-none">Webhook / WhatsApp</Badge>
      case 'api':
        return <Badge className="bg-indigo-100 text-indigo-800 border-none">API</Badge>
      case 'app':
      case 'web':
        return <Badge className="bg-slate-100 text-slate-800 border-none">Web / Sistema</Badge>
      default:
        return (
          <Badge variant="outline" className="text-slate-500">
            {origin || 'Sistema'}
          </Badge>
        )
    }
  }

  const getAiActionLabel = (actionType?: string) => {
    switch (actionType || '') {
      case 'whatsapp_auto_reply':
        return 'Resposta Automática WhatsApp'
      case 'conversation_summary':
        return 'Resumo de Histórico da Conversa'
      case 'pending_checklist':
        return 'Checklist de Pendências'
      case 'response_draft':
        return 'Rascunho de Resposta'
      case 'critical_action_proposed':
        return 'Ação Crítica Proposta (Fila)'
      case 'chat_direct':
        return 'Chat com Assistente Ô Vila'
      case 'document_analysis':
        return 'Análise de Documento'
      default:
        return actionType
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho da Governança */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-slate-900 text-white rounded-lg">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Governança & Trilha de Auditoria
            </h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Registro imutável de operações do sistema, acesso a dados de clientes e trilha de uso do
            agente Ô Vila!
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (activeTab === 'system') loadSystemLogs()
              else loadAiLogs()
            }}
            className="gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Atualizar
          </Button>

          {isProprietario && (
            <Button
              size="sm"
              disabled={exportingBackup}
              onClick={async () => {
                try {
                  setExportingBackup(true)
                  toast.info('Iniciando exportação CSV de todas as tabelas para backup...')
                  await exportAllTablesToCsv((curr, total, name) => {
                    setBackupProgress(`${curr}/${total}: ${name}`)
                  })
                  toast.success('Backup CSV completo gerado com sucesso!')
                } catch (e: any) {
                  toast.error('Erro ao gerar backup CSV: ' + (e?.message || 'Falha'))
                } finally {
                  setExportingBackup(false)
                  setBackupProgress('')
                }
              }}
              className="bg-emerald-700 hover:bg-emerald-800 text-white gap-2 font-medium"
              title="Exportação de todas as tabelas em CSV (Acesso exclusivo Proprietário)"
            >
              <Download className="w-4 h-4" />
              {exportingBackup ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1" />
                  {backupProgress || 'Exportando tabelas...'}
                </>
              ) : (
                'Exportar Backup CSV Completo'
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Princípios de Governança do Ô Vila */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl border border-blue-100 bg-blue-50/50 flex items-start gap-3">
          <div className="p-2 rounded-lg bg-blue-100 text-blue-800 shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-blue-900 uppercase tracking-wide">
              Princípio 1 &bull; Acesso Restrito
            </h3>
            <p className="text-xs text-blue-700 mt-0.5">
              A IA só acessa e consulta dados estritamente necessários e autorizados para cada
              cliente ou operador.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-purple-100 bg-purple-50/50 flex items-start gap-3">
          <div className="p-2 rounded-lg bg-purple-100 text-purple-800 shrink-0">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-purple-900 uppercase tracking-wide">
              Princípio 2 &bull; 100% Auditável
            </h3>
            <p className="text-xs text-purple-700 mt-0.5">
              Todo uso da IA, dados lidos, prompts e respostas geradas ficam registrados para
              compliance contábil e LGPD.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-amber-100 bg-amber-50/50 flex items-start gap-3">
          <div className="p-2 rounded-lg bg-amber-100 text-amber-800 shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wide">
              Princípio 3 &bull; Validação Humana
            </h3>
            <p className="text-xs text-amber-700 mt-0.5">
              A IA sugere, o contador aprova. Atos fiscais e tributários críticos nunca são
              executados sem chancela humana.
            </p>
          </div>
        </div>
      </div>

      {/* Tabs: Operações do Sistema vs Uso da IA */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'system' | 'ai')}>
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="system" className="flex items-center gap-2">
            <Database className="w-4 h-4" />
            Operações do Sistema ({systemTotalItems || 0})
          </TabsTrigger>
          <TabsTrigger value="ai" className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-600" />
            Uso do Agente IA ({aiTotalItems || 0})
          </TabsTrigger>{' '}
        </TabsList>

        {/* TAB 1: OPERAÇÕES DO SISTEMA (audit_logs) */}
        <TabsContent value="system" className="space-y-4 pt-2">
          {/* Barra de Filtros */}
          <Card>
            <CardContent className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div className="lg:col-span-2 relative">
                  <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <Input
                    placeholder="Buscar por detalhe, ator ou ID..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>

                <div>
                  <Select value={selectedCollection} onValueChange={setSelectedCollection}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Entidade" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as Entidades</SelectItem>
                      <SelectItem value="transactions">Transações & Baixas</SelectItem>
                      <SelectItem value="users">Usuários / Clientes</SelectItem>
                      <SelectItem value="contracts">Contratos</SelectItem>
                      <SelectItem value="documents">Documentos</SelectItem>
                      <SelectItem value="invoices">Faturas</SelectItem>
                      <SelectItem value="whatsapp_messages">Mensagens WhatsApp</SelectItem>
                      <SelectItem value="ai_action_queue">Fila de Ações IA</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Select value={selectedAction} onValueChange={setSelectedAction}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Ação" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as Ações</SelectItem>
                      <SelectItem value="create">Criação</SelectItem>
                      <SelectItem value="update">Atualização</SelectItem>
                      <SelectItem value="liquidate">Baixa / Liquidação</SelectItem>
                      <SelectItem value="unliquidate">Estorno de Baixa</SelectItem>
                      <SelectItem value="delete">Exclusão</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Select value={selectedOrigin} onValueChange={setSelectedOrigin}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Origem" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as Origens</SelectItem>
                      <SelectItem value="web">Web / Sistema</SelectItem>
                      <SelectItem value="ai_agent">Agente IA</SelectItem>
                      <SelectItem value="webhook">Webhook / Gateway</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex gap-2">
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-9 text-xs"
                    title="Data início"
                  />
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="h-9 text-xs"
                    title="Data fim"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Tabela de Logs */}
          <Card>
            <CardHeader className="py-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold text-slate-800">
                  Trilha de Auditoria do Sistema
                </CardTitle>
                <CardDescription className="text-xs">
                  Mostrando {(systemLogs || []).length} de {systemTotalItems || 0} registros
                  encontrados
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {systemLoading ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-400" />
                  Carregando registros de auditoria...
                </div>
              ) : (systemLogs || []).length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  Nenhum registro de auditoria encontrado com os filtros selecionados.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {(systemLogs || []).map((log) => {
                    if (!log) return null
                    const logId = log?.id || String(Math.random())
                    const colName = log?.collection_name || 'sistema'
                    const recId = log?.record_id || ''
                    return (
                      <div
                        key={logId}
                        onClick={() => setSelectedAuditLog(log)}
                        className="p-4 hover:bg-slate-50/80 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1.5 flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {getActionBadge(log?.action)}
                            <span className="font-semibold text-slate-800 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                              {colName}
                            </span>
                            {getOriginBadge(log?.origin)}
                            <span className="text-slate-400">&bull;</span>
                            <span className="text-slate-500 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {log?.created ? formatBRDateTime(log.created) : 'Data n/d'}
                            </span>
                          </div>
                          <p className="text-slate-700 font-medium truncate">
                            {log?.details || `Operação em ${colName} (ID: ${recId})`}
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <p className="text-xs font-semibold text-slate-800 flex items-center justify-end gap-1">
                              <User className="w-3 h-3 text-slate-400" />
                              {log?.actor_name || 'Sistema'}
                            </p>
                            <p className="text-[10px] text-slate-400 font-mono">
                              ID:{' '}
                              {recId
                                ? recId.length > 10
                                  ? `${recId.slice(0, 10)}...`
                                  : recId
                                : '-'}
                            </p>
                          </div>
                          <ArrowRight className="w-4 h-4 text-slate-400" />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Paginação */}
              {systemTotalPages > 1 && (
                <div className="p-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Página {systemPage} de {systemTotalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={systemPage <= 1}
                      onClick={() => setSystemPage((p) => Math.max(1, p - 1))}
                      className="h-8 w-8 p-0"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={systemPage >= systemTotalPages}
                      onClick={() => setSystemPage((p) => p + 1)}
                      className="h-8 w-8 p-0"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: USO DO AGENTE IA (ai_usage_logs) */}
        <TabsContent value="ai" className="space-y-4 pt-2">
          {/* Filtros de IA */}
          <Card>
            <CardContent className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Select value={selectedAiAction} onValueChange={setSelectedAiAction}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Tipo de Operação da IA" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as Operações IA</SelectItem>
                      <SelectItem value="whatsapp_auto_reply">
                        Resposta Automática WhatsApp
                      </SelectItem>
                      <SelectItem value="conversation_summary">Resumo de Histórico</SelectItem>
                      <SelectItem value="pending_checklist">Checklist de Pendências</SelectItem>
                      <SelectItem value="response_draft">Rascunho de Resposta</SelectItem>
                      <SelectItem value="critical_action_proposed">
                        Ação Crítica Proposta
                      </SelectItem>
                      <SelectItem value="chat_direct">Conversa Direta (Chat)</SelectItem>
                      <SelectItem value="document_analysis">Análise de Documento</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Lista de Registros de IA */}
          <Card>
            <CardHeader className="py-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-600" />
                  Registro de Invocação e Consulta de Dados pelo Ô Vila!
                </CardTitle>
                <CardDescription className="text-xs">
                  Transparência total sobre quais dados de clientes o assistente consultou e
                  respostas formuladas
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {aiLoading ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-400" />
                  Carregando trilha da inteligência artificial...
                </div>
              ) : (aiLogs || []).length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  Nenhuma invocação da IA registrada até o momento.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {(aiLogs || []).map((log) => {
                    if (!log) return null
                    const logId = log?.id || String(Math.random())
                    const clientName = log?.expand?.client_id?.name || ''
                    const accessedData =
                      log?.accessed_data && typeof log.accessed_data === 'object'
                        ? log.accessed_data
                        : null
                    const accessedKeys = accessedData ? Object.keys(accessedData) : []

                    return (
                      <div
                        key={logId}
                        onClick={() => setSelectedAiLog(log)}
                        className="p-4 hover:bg-slate-50/80 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1.5 flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge className="bg-purple-100 text-purple-800 border-none font-semibold">
                              {getAiActionLabel(log?.action_type)}
                            </Badge>
                            {clientName && (
                              <Badge variant="outline" className="border-slate-300 text-slate-700">
                                Cliente: {clientName}
                              </Badge>
                            )}
                            <span className="text-slate-400">&bull;</span>
                            <span className="text-slate-500 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {log?.created ? formatBRDateTime(log.created) : 'Data n/d'}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                              <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                                Entrada / Solicitação:
                              </span>
                              <p className="text-slate-700 line-clamp-2">
                                {log?.input_summary || 'Sem registro de entrada'}
                              </p>
                            </div>
                            <div className="bg-purple-50/40 p-2.5 rounded-lg border border-purple-100/60">
                              <span className="text-[10px] font-bold uppercase text-purple-600 block mb-0.5">
                                Saída Gerada / Ação da IA:
                              </span>
                              <p className="text-slate-800 font-medium line-clamp-2">
                                {log?.output_summary || 'Sem registro de saída'}
                              </p>
                            </div>
                          </div>

                          {accessedKeys.length > 0 && (
                            <div className="pt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                              <Database className="w-3.5 h-3.5 text-slate-400" />
                              <span>Dados consultados:</span>
                              <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-[10px]">
                                {accessedKeys.join(', ')}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0 pt-1">
                          <Badge
                            variant="outline"
                            className={
                              log?.status === 'success'
                                ? 'text-emerald-700 border-emerald-300 bg-emerald-50'
                                : 'text-amber-700 border-amber-300 bg-amber-50'
                            }
                          >
                            {log?.status === 'success' ? 'Sucesso' : log?.status || 'Registrado'}
                          </Badge>
                          <ArrowRight className="w-4 h-4 text-slate-400" />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
              {/* Paginação IA */}
              {aiTotalPages > 1 && (
                <div className="p-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Página {aiPage} de {aiTotalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={aiPage <= 1}
                      onClick={() => setAiPage((p) => Math.max(1, p - 1))}
                      className="h-8 w-8 p-0"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={aiPage >= aiTotalPages}
                      onClick={() => setAiPage((p) => p + 1)}
                      className="h-8 w-8 p-0"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Painel Lateral / Drawer de Detalhe de Auditoria do Sistema */}
      {selectedAuditLog && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-lg bg-white h-full shadow-2xl p-6 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Detalhe do Log de Auditoria</h2>
                <p className="text-xs text-slate-500 font-mono">ID: {selectedAuditLog.id}</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedAuditLog(null)}
                className="h-8 w-8 p-0"
              >
                ✕
              </Button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50">
                <div>
                  <span className="text-slate-400 block">Entidade</span>
                  <span className="font-semibold text-slate-800">
                    {selectedAuditLog.collection_name}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Ação</span>
                  <span>{getActionBadge(selectedAuditLog.action)}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Ator / Usuário</span>
                  <span className="font-semibold text-slate-800">
                    {selectedAuditLog.actor_name || 'Sistema'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Origem</span>
                  <span>{getOriginBadge(selectedAuditLog.origin)}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 block">Data e Hora</span>
                  <span className="font-mono text-slate-700">
                    {formatBRDateTime(selectedAuditLog.created)}
                  </span>
                </div>
              </div>

              <div>
                <span className="font-semibold text-slate-700 block mb-1">Resumo da Operação</span>
                <p className="p-3 bg-slate-50 rounded-lg text-slate-800 border border-slate-200">
                  {selectedAuditLog.details || 'Sem descrição adicional'}
                </p>
              </div>

              {selectedAuditLog.changes && Object.keys(selectedAuditLog.changes).length > 0 && (
                <div>
                  <span className="font-semibold text-slate-700 block mb-1">
                    Alterações Registradas (Diff)
                  </span>
                  <pre className="p-3 bg-slate-900 text-emerald-400 rounded-lg font-mono text-[11px] overflow-x-auto max-h-72">
                    {JSON.stringify(selectedAuditLog.changes, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setSelectedAuditLog(null)}>
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Painel Lateral / Drawer de Detalhe de Log de IA */}
      {selectedAiLog && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-lg bg-white h-full shadow-2xl p-6 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-600" />
                  Invocação de IA &bull; Ô Vila!
                </h2>
                <p className="text-xs text-slate-500 font-mono">ID: {selectedAiLog?.id || '-'}</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedAiLog(null)}
                className="h-8 w-8 p-0"
              >
                ✕
              </Button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-purple-50/40 border border-purple-100">
                <div>
                  <span className="text-slate-400 block">Tipo de Operação</span>
                  <span className="font-semibold text-purple-900">
                    {getAiActionLabel(selectedAiLog?.action_type)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Status</span>
                  <Badge variant="outline" className="border-purple-300 text-purple-800">
                    {selectedAiLog?.status || 'success'}
                  </Badge>
                </div>
                {selectedAiLog?.expand?.client_id?.name && (
                  <div className="col-span-2">
                    <span className="text-slate-400 block">Cliente Vinculado</span>
                    <span className="font-semibold text-slate-800">
                      {selectedAiLog.expand.client_id.name}
                    </span>
                  </div>
                )}
                <div className="col-span-2">
                  <span className="text-slate-400 block">Data e Hora</span>
                  <span className="font-mono text-slate-700">
                    {selectedAiLog?.created ? formatBRDateTime(selectedAiLog.created) : 'Data n/d'}
                  </span>
                </div>
              </div>

              <div>
                <span className="font-semibold text-slate-700 block mb-1">
                  Entrada Fornecida à IA
                </span>
                <p className="p-3 bg-slate-50 rounded-lg text-slate-800 border border-slate-200 whitespace-pre-wrap">
                  {selectedAiLog?.input_summary || 'Nenhum resumo de entrada'}
                </p>
              </div>

              <div>
                <span className="font-semibold text-purple-900 block mb-1">
                  Saída / Resposta da IA
                </span>
                <div className="p-3 bg-purple-50/50 rounded-lg text-slate-800 border border-purple-100 whitespace-pre-wrap">
                  {selectedAiLog?.output_summary || 'Nenhum resumo de saída'}
                </div>
              </div>

              {selectedAiLog?.accessed_data && (
                <div>
                  <span className="font-semibold text-slate-700 block mb-1">
                    Dados Consultados do Cliente
                  </span>
                  <pre className="p-3 bg-slate-900 text-purple-300 rounded-lg font-mono text-[11px] overflow-x-auto max-h-60">
                    {JSON.stringify(selectedAiLog.accessed_data, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setSelectedAiLog(null)}>
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
export default Auditoria
