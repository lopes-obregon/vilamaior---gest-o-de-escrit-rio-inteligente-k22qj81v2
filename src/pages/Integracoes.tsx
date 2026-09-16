import { useState, useEffect, useCallback } from 'react'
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
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
  getIntegrations,
  saveIntegration,
  testIntegrationConnection,
  getFiscalDocuments,
  createFiscalDocument,
} from '@/services/integrations'
import { getUsers } from '@/services/users'
import { formatBRDate } from '@/lib/date-utils'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/use-auth'

export function Integracoes() {
  const { isAdmin } = useAuth()
  const [integrations, setIntegrations] = useState<IntegrationServiceConfig[]>([])
  const [fiscalDocs, setFiscalDocs] = useState<FiscalDocument[]>([])
  const [clients, setClients] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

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

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const [savedIntegrations, docs, users] = await Promise.all([
        getIntegrations(),
        getFiscalDocuments(),
        getUsers({ role: 'client' }),
      ])
      setIntegrations(savedIntegrations)
      setFiscalDocs(docs)
      setClients(users)
    } catch (err) {
      console.error(err)
      toast.error('Erro ao carregar dados de integrações.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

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
      {/* Header */}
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
                Conectores de dados para e-Social, SEFAZ, ANTT, Domínio, SIEG e emissão fiscal.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={loading}
            className="text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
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

      <Tabs defaultValue="services" className="space-y-6">
        <TabsList className="bg-slate-100 p-1 border border-slate-200">
          <TabsTrigger value="services" className="text-xs font-semibold gap-1.5">
            <Globe className="w-3.5 h-3.5" />
            Serviços Externos (6)
          </TabsTrigger>
          <TabsTrigger value="fiscal" className="text-xs font-semibold gap-1.5">
            <FileCheck className="w-3.5 h-3.5" />
            Documentos Fiscais ({fiscalDocs.length})
          </TabsTrigger>
          <TabsTrigger value="webhook" className="text-xs font-semibold gap-1.5">
            <Plug className="w-3.5 h-3.5" />
            Webhook de Entrada
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: 6 SERVIÇOS EXTERNOS */}
        <TabsContent value="services" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {TARGET_SERVICES.map((s) => {
              const saved = integrations.find((i) => i.service === s.service)
              const isConnected = saved?.status === 'conectado' && saved?.enabled

              return (
                <Card
                  key={s.service}
                  className="border border-slate-200 shadow-xs hover:shadow-md transition-all flex flex-col justify-between bg-white"
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Badge
                          variant="outline"
                          className="text-[10px] uppercase font-bold text-blue-900 border-blue-200 bg-blue-50/50 mb-1.5"
                        >
                          {s.tag}
                        </Badge>
                        <CardTitle className="text-base font-bold text-slate-900">
                          {s.name}
                        </CardTitle>
                      </div>
                      <div>
                        {isConnected ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Conectado
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                            <XCircle className="w-3 h-3 text-slate-400" /> Desconectado
                          </span>
                        )}
                      </div>
                    </div>
                    <CardDescription className="text-xs text-slate-600 leading-relaxed mt-2 min-h-[44px]">
                      {s.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="pt-0 space-y-3">
                    <div className="text-[11px] bg-slate-50 p-2 rounded-md border border-slate-100 space-y-1 font-mono text-slate-600 break-all">
                      <div className="flex items-center justify-between text-[10px] text-slate-400 font-sans uppercase font-bold">
                        <span>Endpoint Base</span>
                        {saved?.enabled && (
                          <span className="text-emerald-700 font-semibold lowercase">ativo</span>
                        )}
                      </div>
                      <p className="truncate">{saved?.base_url || s.suggestedUrl}</p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        {saved?.last_sync
                          ? `Sync: ${new Date(saved.last_sync).toLocaleTimeString('pt-BR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}`
                          : 'Sem sincronização recente'}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openConfigModal(s)}
                        className="text-xs font-semibold h-8 border-slate-300 hover:bg-blue-50 hover:text-blue-900"
                      >
                        Configurar
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </TabsContent>

        {/* TAB 2: DOCUMENTOS FISCAIS */}
        <TabsContent value="fiscal" className="space-y-4">
          <Card className="border-slate-200 shadow-xs bg-white">
            <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <CardTitle className="text-base font-bold text-slate-900">
                  Documentos & Notas Fiscais
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Histórico de NF-e e NFS-e emitidas ou recebidas via integrações.
                </CardDescription>
              </div>
              <Button
                size="sm"
                onClick={() => setOpenEmitDialog(true)}
                className="bg-blue-900 hover:bg-blue-950 text-white text-xs gap-1.5"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Nova Nota Fiscal
              </Button>
            </CardHeader>
            <CardContent className="pt-4">
              {fiscalDocs.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-xs">
                  <FileCheck className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                  Nenhum documento fiscal registrado ainda.
                  <div className="mt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setOpenEmitDialog(true)}
                      className="text-xs"
                    >
                      Cadastrar ou emitir primeira nota
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                      <tr>
                        <th className="p-2.5">Tipo</th>
                        <th className="p-2.5">Número</th>
                        <th className="p-2.5">Cliente / Tomador</th>
                        <th className="p-2.5">Data Emissão</th>
                        <th className="p-2.5">Valor (R$)</th>
                        <th className="p-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {fiscalDocs.map((doc) => (
                        <tr key={doc.id} className="hover:bg-slate-50/70">
                          <td className="p-2.5">
                            <Badge
                              variant="outline"
                              className={
                                doc.type === 'NF-e'
                                  ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                                  : 'border-cyan-200 bg-cyan-50 text-cyan-800'
                              }
                            >
                              {doc.type}
                            </Badge>
                          </td>
                          <td className="p-2.5 font-mono font-semibold text-slate-900">
                            {doc.number || '-'}
                          </td>
                          <td className="p-2.5 font-medium text-slate-900">
                            {doc.expand?.client_id?.name || 'Cliente'}
                            {doc.expand?.client_id?.tax_id && (
                              <span className="block text-[11px] text-slate-400 font-mono">
                                {doc.expand.client_id.tax_id}
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 text-slate-500">
                            {doc.issue_date ? formatBRDate(doc.issue_date) : '-'}
                          </td>
                          <td className="p-2.5 font-bold text-slate-900">
                            {new Intl.NumberFormat('pt-BR', {
                              style: 'currency',
                              currency: 'BRL',
                            }).format(doc.value || 0)}
                          </td>
                          <td className="p-2.5">
                            <Badge
                              className={
                                doc.status === 'autorizada'
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                  : doc.status === 'pendente_envio'
                                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200'
                              }
                            >
                              {doc.status === 'pendente_envio' ? 'Pendente de Envio' : doc.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: WEBHOOK DE ENTRADA */}
        <TabsContent value="webhook" className="space-y-4">
          <Card className="border-slate-200 shadow-xs bg-white">
            <CardHeader>
              <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Plug className="w-5 h-5 text-blue-900" />
                Endpoint de Webhook para Recepção Automática
              </CardTitle>
              <CardDescription className="text-xs text-slate-600 leading-relaxed">
                Configure este endpoint nas plataformas externas (SIEG HUB, SEFAZ, e-Social ou
                integradores de XML) para receber notas fiscais e dados trabalhistas automaticamente
                no sistema da Vilamaior.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="p-3 bg-slate-900 text-slate-100 rounded-lg font-mono text-[11px] space-y-1">
                <span className="text-emerald-400 font-bold">POST</span>{' '}
                <span>{window.location.origin}/backend/v1/integrations/webhook/fiscal</span>
              </div>

              <div className="p-3.5 bg-blue-50/70 border border-blue-100 rounded-lg text-slate-700 space-y-2">
                <p className="font-bold text-blue-950 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-700" /> Como funciona a recepção
                  automática:
                </p>
                <ul className="list-disc pl-4 space-y-1 text-slate-600">
                  <li>
                    O serviço externo envia o JSON com o CNPJ do cliente e dados da NF-e / NFS-e.
                  </li>
                  <li>
                    O webhook valida a carga e localiza o cliente no sistema Vilamaior pelo CNPJ
                    informado.
                  </li>
                  <li>
                    Cria automaticamente o documento na pasta do cliente (coleção Documentos).
                  </li>
                  <li>
                    Gera o registro financeiro na coleção Transações quando houver valor cobrado.
                  </li>
                  <li>
                    Grava o registro de auditoria da importação com data e identificador do serviço.
                  </li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* MODAL CONFIGURAR SERVIÇO */}
      {editingService && (
        <Dialog open={!!editingService} onOpenChange={() => setEditingService(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Key className="w-5 h-5 text-blue-900" />
                Configurar {editingService.name}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Preencha a Base URL e credenciais de acesso fornecidas pelo serviço externo.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3.5 text-xs py-2">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Base URL do Serviço (API)</Label>
                <Input
                  value={formData.base_url}
                  onChange={(e) => setFormData({ ...formData, base_url: e.target.value })}
                  placeholder="https://api.servico.com.br"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">API Key / Token</Label>
                  <Input
                    type="password"
                    value={formData.api_key}
                    onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
                    placeholder="Chave pública ou token"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">API Secret / Webhook Secret</Label>
                  <Input
                    type="password"
                    value={formData.api_secret}
                    onChange={(e) => setFormData({ ...formData, api_secret: e.target.value })}
                    placeholder="Chave secreta"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Certificado Digital (A1 / Arquivo)</Label>
                <Input
                  value={formData.certificate_filename}
                  onChange={(e) =>
                    setFormData({ ...formData, certificate_filename: e.target.value })
                  }
                  placeholder="Nome do arquivo ou identificador do certificado na nuvem"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="enabled-toggle"
                  checked={formData.enabled}
                  onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                  className="rounded border-slate-300 text-blue-900 focus:ring-blue-900 w-4 h-4"
                />
                <Label htmlFor="enabled-toggle" className="cursor-pointer font-medium text-xs">
                  Ativar integração para sincronização contínua
                </Label>
              </div>

              {testResult && (
                <div
                  className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                    testResult.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {testResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span>{testResult.message}</span>
                </div>
              )}
            </div>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTestConnection}
                disabled={testing}
                className="text-xs mr-auto"
              >
                {testing ? (
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Plug className="w-3.5 h-3.5 mr-1.5" />
                )}
                {testing ? 'Testando conexão...' : 'Testar Conexão'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setEditingService(null)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveConfig}
                disabled={saving}
                className="bg-blue-900 hover:bg-blue-950 text-white text-xs"
              >
                {saving ? 'Salvando...' : 'Salvar Configuração'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* MODAL EMITIR NOTA FISCAL */}
      <Dialog open={openEmitDialog} onOpenChange={setOpenEmitDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-blue-900" />
              Emitir Documento Fiscal
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Gere o registro fiscal no sistema. A transmissão direta à SEFAZ depende da conexão
              ativa na aba de serviços.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleEmitInvoice} className="space-y-3.5 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Cliente / Tomador do Serviço</Label>
              <Select
                value={emitForm.client_id}
                onValueChange={(val) => setEmitForm({ ...emitForm, client_id: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o cliente..." />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} {c.tax_id ? `(${c.tax_id})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Modelo Fiscal</Label>
                <Select
                  value={emitForm.type}
                  onValueChange={(val: any) => setEmitForm({ ...emitForm, type: val })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NFS-e">NFS-e (Serviços)</SelectItem>
                    <SelectItem value="NF-e">NF-e (Produtos / Mercadorias)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Número / RPS (opcional)</Label>
                <Input
                  value={emitForm.number}
                  onChange={(e) => setEmitForm({ ...emitForm, number: e.target.value })}
                  placeholder="Ex: 1052"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Valor Total dos Serviços (R$)</Label>
              <Input
                type="number"
                step="0.01"
                required
                value={emitForm.value}
                onChange={(e) => setEmitForm({ ...emitForm, value: e.target.value })}
                placeholder="0,00"
              />
            </div>

            {/* Aviso visual obrigatório conforme especificação */}
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 space-y-1 text-xs">
              <p className="font-bold flex items-center gap-1.5 text-amber-950">
                <AlertCircle className="w-4 h-4 text-amber-600" /> Aviso de Envio SEFAZ:
              </p>
              <p className="text-[11px] leading-relaxed">
                Este registro será criado com status <strong>"Pendente de Envio"</strong>. O envio e
                transmissão em lote à SEFAZ ou Prefeitura dependem de conectar o serviço com
                credenciais e certificado na aba <strong>Integrações</strong>.
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setOpenEmitDialog(false)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={emitting}
                className="bg-blue-900 hover:bg-blue-950 text-white text-xs"
              >
                {emitting ? 'Registrando...' : 'Registrar Emissão'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
export default Integracoes
