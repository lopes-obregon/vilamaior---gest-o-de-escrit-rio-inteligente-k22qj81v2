import { useState, useEffect, useCallback, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  FileText,
  Plus,
  Search,
  Filter,
  ArrowRight,
  TrendingUp,
  Layers,
  AlertCircle,
  Building,
  User,
  Calendar,
  CheckCircle2,
  Clock,
  Ban,
  Archive,
  RefreshCw,
  Trash2,
  Printer,
  Building2,
  Settings2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import {
  getContracts,
  createContract,
  deleteContract,
  type Contract,
  type ContractStatus,
  type BillingPeriod,
  type ContractorType,
} from '@/services/contracts'
import { getUsers } from '@/services/users'
import { useRealtime } from '@/hooks/use-realtime'
import { useAuth } from '@/hooks/use-auth'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { printContractDocument, type ContractorInfo } from '@/lib/contract-document'
import { getMeuEscritorio, getEscritorioTaxId, type Escritorio } from '@/services/escritorios'
import { OfficeSettingsDialog } from '@/components/office-settings-dialog'
import { SavedFiltersMenu } from '@/components/saved-filters-menu'
import { ExportDropdown } from '@/components/export-dropdown'
import { exportToCsv, exportToPrint, ExportColumn } from '@/lib/export-utils'
import { getContractFinalValue } from '@/lib/contract-value'
import { formatBRDate } from '@/lib/date-utils'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { ContractTemplatesManager } from '@/components/contract-templates-manager'
import { ContractVariablesManager } from '@/components/contract-variables-manager'
import { maskTaxId } from '@/lib/tax-id-mask'
import { TaxIdCell } from '@/components/TaxIdCell'

export default function Contratos() {
  const navigate = useNavigate()
  const { user: currentUser, canWrite, canDelete } = useAuth()
  const [contracts, setContracts] = useState<Contract[]>([])
  const [clients, setClients] = useState<any[]>([])
  const [officeSettings, setOfficeSettings] = useState<Escritorio | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')

  // Office settings dialog
  const [isOfficeModalOpen, setIsOfficeModalOpen] = useState(false)

  // Create modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [createLoading, setCreateLoading] = useState(false)
  const [newTitle, setNewTitle] = useState('Contrato de Prestação de Serviços')
  const [newClientId, setNewClientId] = useState('')
  const [newMonthlyFee, setNewMonthlyFee] = useState<number>(0)
  const [newBillingPeriod, setNewBillingPeriod] = useState<BillingPeriod>('mensal')
  const [newStatus, setNewStatus] = useState<ContractStatus>('rascunho')
  const [newStartDate, setNewStartDate] = useState(new Date().toISOString().slice(0, 10))
  const [newContractorType, setNewContractorType] = useState<ContractorType>('office')
  const [newCustomContractorName, setNewCustomContractorName] = useState('')
  const [newCustomContractorDocType, setNewCustomContractorDocType] = useState<'CNPJ' | 'CPF'>(
    'CNPJ',
  )
  const [newCustomContractorTaxId, setNewCustomContractorTaxId] = useState('')

  // Delete modal state
  const [contractToDelete, setContractToDelete] = useState<Contract | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const [contractsList, usersList, officeData] = await Promise.all([
        getContracts(),
        getUsers({ sort: 'name' }),
        getMeuEscritorio(),
      ])
      setContracts(contractsList)
      setClients(usersList.filter((u) => u.role === 'client' || !u.role))
      setOfficeSettings(officeData)
    } catch (err) {
      toast.error('Erro ao carregar contratos: ' + getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  useRealtime('contracts', loadData)
  useRealtime('users', loadData)
  useRealtime('office_settings', loadData)

  const filteredContracts = useMemo(() => {
    return contracts.filter((c) => {
      const clientName = c.expand?.client_id?.name?.toLowerCase() || ''
      const title = (c.title || '').toLowerCase()
      const searchLower = search.toLowerCase()
      const matchesSearch =
        !search || clientName.includes(searchLower) || title.includes(searchLower)

      const matchesStatus = statusFilter === 'all' || (c.status || 'rascunho') === statusFilter

      return matchesSearch && matchesStatus
    })
  }, [contracts, search, statusFilter])

  // Summary Metrics
  const metrics = useMemo(() => {
    const total = contracts.length
    const active = contracts.filter((c) => c.status === 'ativo').length
    const draft = contracts.filter((c) => (c.status || 'rascunho') === 'rascunho').length
    // Calculate monthly equivalent considering periodicity
    const monthlyTotal = contracts
      .filter((c) => c.status === 'ativo')
      .reduce((sum, c) => {
        const val = getContractFinalValue(c)
        const period = c.billing_period || 'mensal'
        if (period === 'anual') return sum + val / 12
        if (period === 'trimestral') return sum + val / 3
        return sum + val
      }, 0)

    return { total, active, draft, monthlyTotal }
  }, [contracts])

  const handleOpenCreate = () => {
    setNewTitle('Contrato de Prestação de Serviços')
    setNewClientId(clients[0]?.id || '')
    const firstClient = clients[0]
    setNewMonthlyFee(firstClient?.contract_value || 0)
    setNewBillingPeriod((firstClient?.billing_period as BillingPeriod) || 'mensal')
    setNewStatus('rascunho')
    setNewStartDate(new Date().toISOString().slice(0, 10))
    setNewContractorType('office')
    setNewCustomContractorName('')
    setNewCustomContractorDocType('CNPJ')
    setNewCustomContractorTaxId('')
    setIsCreateOpen(true)
  }

  const handleClientChange = (clientId: string) => {
    setNewClientId(clientId)
    const selected = clients.find((c) => c.id === clientId)
    if (selected) {
      if (selected.contract_value) setNewMonthlyFee(selected.contract_value)
      if (selected.billing_period) setNewBillingPeriod(selected.billing_period as BillingPeriod)
    }
  }

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsedFee = Number(newMonthlyFee)
    if (isNaN(parsedFee) || parsedFee < 0) {
      toast.error('O valor não pode ser negativo.')
      return
    }
    if (!newClientId) {
      toast.error('Selecione um cliente para vincular ao contrato')
      return
    }

    try {
      setCreateLoading(true)
      const newContract = await createContract({
        title: newTitle || 'Contrato de Prestação de Serviços',
        client_id: newClientId,
        monthly_fee: Number(newMonthlyFee) || 0,
        billing_period: newBillingPeriod,
        value: Number(newMonthlyFee) || 0,
        status: newStatus,
        start_date: newStartDate,
        is_global: false,
        contractor_type: newContractorType,
        contractor_name: newCustomContractorName,
        contractor_doc_type: newCustomContractorDocType,
        contractor_tax_id: newCustomContractorTaxId,
      })

      toast.success('Contrato criado com sucesso!')
      setIsCreateOpen(false)
      navigate(`/contratos/${newContract.id}`)
    } catch (err) {
      toast.error('Erro ao criar contrato: ' + getErrorMessage(err))
    } finally {
      setCreateLoading(false)
    }
  }

  const handleDelete = async () => {
    if (!contractToDelete) return
    try {
      setDeleteLoading(true)
      await deleteContract(contractToDelete.id)
      toast.success('Contrato excluído com sucesso')
      setContractToDelete(null)
      loadData()
    } catch (err) {
      toast.error('Erro ao excluir contrato: ' + getErrorMessage(err))
    } finally {
      setDeleteLoading(false)
    }
  }

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(val || 0)

  // Handlers for Saved Filters & Export
  const currentFiltersObj = useMemo(
    () => ({
      search,
      statusFilter,
    }),
    [search, statusFilter],
  )

  const handleApplySavedFilter = (filters: Record<string, any>) => {
    if (filters.search !== undefined) setSearch(filters.search)
    if (filters.statusFilter !== undefined) setStatusFilter(filters.statusFilter)
  }

  const exportColumns: ExportColumn<Contract>[] = [
    { header: 'Título', format: (c) => c.title || 'Contrato de Prestação de Serviços' },
    { header: 'Cliente', format: (c) => c.expand?.client_id?.name || 'Não informado' },
    // LGPD: exportação sempre com documento mascarado (revelação é ação
    // explícita na tela, com trilha em audit_logs).
    { header: 'CPF/CNPJ', format: (c) => maskTaxId(c.expand?.client_id?.tax_id) || '-' },
    {
      header: 'Valor',
      format: (c) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
          getContractFinalValue(c),
        ),
    },
    { header: 'Periodicidade', format: (c) => c.billing_period || 'mensal' },
    { header: 'Status', format: (c) => c.status || 'rascunho' },
    {
      header: 'Início',
      format: (c) => formatBRDate(c.start_date || c.created),
    },
  ]

  const handleExportCsv = () => {
    exportToCsv('relatorio_contratos', exportColumns, filteredContracts)
    toast.success('Planilha de contratos exportada com sucesso!')
  }

  const handleExportPrint = () => {
    const totalVal = filteredContracts.reduce((sum, c) => sum + getContractFinalValue(c), 0)
    const summary = `<span>Total de contratos listados: ${filteredContracts.length}</span><span>Soma dos Valores: ${formatCurrency(totalVal)}</span>`
    exportToPrint(
      'Relatório de Contratos de Clientes',
      'Listagem analítica de contratos e honorários contábeis',
      exportColumns,
      filteredContracts,
      summary,
    )
    toast.success('Relatório de impressão gerado com sucesso!')
  }

  const getPeriodBadge = (period?: string) => {
    const p = period || 'mensal'
    if (p === 'anual') {
      return (
        <Badge
          variant="outline"
          className="bg-purple-50 text-purple-700 border-purple-200 text-[10px] font-semibold"
        >
          Anual
        </Badge>
      )
    }
    if (p === 'trimestral') {
      return (
        <Badge
          variant="outline"
          className="bg-sky-50 text-sky-700 border-sky-200 text-[10px] font-semibold"
        >
          Trimestral
        </Badge>
      )
    }
    return (
      <Badge
        variant="outline"
        className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] font-semibold"
      >
        Mensal
      </Badge>
    )
  }

  const getStatusBadge = (status: ContractStatus | string) => {
    switch (status) {
      case 'ativo':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border border-emerald-300 gap-1 font-medium">
            <CheckCircle2 className="w-3 h-3" /> Ativo
          </Badge>
        )
      case 'rascunho':
        return (
          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border border-amber-300 gap-1 font-medium">
            <Clock className="w-3 h-3" /> Rascunho
          </Badge>
        )
      case 'suspenso':
        return (
          <Badge className="bg-orange-100 text-orange-800 hover:bg-orange-100 border border-orange-300 gap-1 font-medium">
            <AlertCircle className="w-3 h-3" /> Suspenso
          </Badge>
        )
      case 'encerrado':
      case 'inativo':
        return (
          <Badge className="bg-slate-100 text-slate-700 hover:bg-slate-100 border border-slate-300 gap-1 font-medium">
            <Archive className="w-3 h-3" /> {status === 'encerrado' ? 'Encerrado' : 'Inativo'}
          </Badge>
        )
      default:
        return (
          <Badge variant="outline" className="text-slate-600">
            {status}
          </Badge>
        )
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <Tabs defaultValue="contratos" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
              <FileText className="w-8 h-8 text-blue-700" />
              Gestão de Contratos
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Gerencie contratos de clientes, serviços prestados, mensalidades e minutas com IA.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <TabsList className="bg-slate-100 p-1">
              <TabsTrigger value="contratos" className="text-xs font-semibold">
                Contratos de Clientes ({contracts.length})
              </TabsTrigger>
              <TabsTrigger value="modelos" className="text-xs font-semibold">
                Modelos de Contrato
              </TabsTrigger>
              <TabsTrigger value="variaveis" className="text-xs font-semibold">
                Variáveis de Minuta
              </TabsTrigger>
            </TabsList>
          </div>
        </div>

        <TabsContent value="contratos" className="space-y-6 mt-0">
          {/* Top Actions Bar */}
          <div className="flex items-center justify-end gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsOfficeModalOpen(true)}
              className="border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold"
              title="Configurar Razão Social, CNPJ/CPF e cabeçalho do escritório"
            >
              <Building2 className="w-3.5 h-3.5 mr-1.5 text-blue-700" />
              Dados do Escritório
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={loadData}
              disabled={loading}
              className="text-slate-600 hover:text-slate-900 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
            {canWrite && (
              <Button
                size="sm"
                onClick={handleOpenCreate}
                className="bg-blue-900 hover:bg-blue-800 text-white font-medium shadow-xs"
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                Novo Contrato
              </Button>
            )}
          </div>

          {/* Metrics Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border-slate-200 shadow-sm bg-white">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Total de Contratos
                  </p>
                  <h3 className="text-2xl font-bold text-slate-800 mt-1">{metrics.total}</h3>
                </div>
                <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-700">
                  <Layers className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-sm bg-white">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Contratos Ativos
                  </p>
                  <h3 className="text-2xl font-bold text-emerald-700 mt-1">{metrics.active}</h3>
                </div>
                <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-700">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-sm bg-white">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Em Rascunho
                  </p>
                  <h3 className="text-2xl font-bold text-amber-700 mt-1">{metrics.draft}</h3>
                </div>
                <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center text-amber-700">
                  <Clock className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-sm bg-white">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Receita Mensal Equiv.
                  </p>
                  <h3 className="text-xl font-bold text-slate-900 mt-1">
                    {formatCurrency(metrics.monthlyTotal)}
                  </h3>
                </div>
                <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-700">
                  <TrendingUp className="w-5 h-5" />
                </div>
              </CardContent>{' '}
            </Card>
          </div>

          {/* Filters and Search Bar */}
          <Card className="border-slate-200 shadow-sm bg-white">
            <CardContent className="p-4">
              <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input
                    placeholder="Buscar por cliente ou título do contrato..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9 bg-slate-50/70 border-slate-200 focus:bg-white"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium whitespace-nowrap">
                    <Filter className="w-3.5 h-3.5" />
                    Status:
                  </div>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-36 bg-slate-50/70 border-slate-200 text-sm">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos</SelectItem>
                      <SelectItem value="ativo">Ativo</SelectItem>
                      <SelectItem value="rascunho">Rascunho</SelectItem>
                      <SelectItem value="suspenso">Suspenso</SelectItem>
                      <SelectItem value="encerrado">Encerrado</SelectItem>
                      <SelectItem value="inativo">Inativo</SelectItem>
                    </SelectContent>
                  </Select>

                  {/* Saved Filters Menu */}
                  <SavedFiltersMenu
                    page="contratos"
                    currentFilters={currentFiltersObj}
                    onApplyFilter={handleApplySavedFilter}
                  />

                  {/* Export Button */}
                  <ExportDropdown
                    onExportCsv={handleExportCsv}
                    onExportPrint={handleExportPrint}
                    disabled={filteredContracts.length === 0}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Contracts List / Table */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400 bg-white rounded-xl border border-slate-200 shadow-sm">
              <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mb-2" />
              <p className="text-sm">Carregando contratos...</p>
            </div>
          ) : filteredContracts.length === 0 ? (
            <Card className="border-slate-200 border-dashed bg-white py-12 text-center shadow-sm">
              <CardContent className="space-y-4">
                <div className="w-14 h-14 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                  <FileText className="w-7 h-7" />
                </div>
                <div className="max-w-md mx-auto">
                  <h3 className="text-base font-semibold text-slate-800">
                    {contracts.length === 0
                      ? 'Nenhum contrato cadastrado'
                      : 'Nenhum contrato encontrado'}
                  </h3>
                  <p className="text-sm text-slate-500 mt-1">
                    {contracts.length === 0
                      ? 'Cadastre o primeiro contrato vinculando a um cliente com serviços e mensalidade.'
                      : 'Tente alterar os filtros de busca ou status.'}
                  </p>
                </div>
                {contracts.length === 0 && (
                  <Button
                    onClick={handleOpenCreate}
                    className="bg-blue-700 hover:bg-blue-800 text-white font-medium shadow-sm"
                  >
                    <Plus className="w-4 h-4 mr-1.5" />
                    Cadastrar Primeiro Contrato
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredContracts.map((contract) => {
                const client = contract.expand?.client_id
                const monthlyValue = getContractFinalValue(contract)
                const startDateFormatted = formatBRDate(contract.start_date || contract.created)

                return (
                  <Card
                    key={contract.id}
                    className="border-slate-200 bg-white hover:border-blue-300 hover:shadow-md transition-all flex flex-col justify-between group"
                  >
                    <CardHeader className="p-5 pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                              Contrato
                            </span>
                            {getPeriodBadge(contract.billing_period)}
                            {getStatusBadge(contract.status || 'rascunho')}
                          </div>
                          <CardTitle className="text-base font-bold text-slate-900 group-hover:text-blue-700 transition-colors line-clamp-1 mt-1">
                            {contract.title || 'Contrato de Prestação de Serviços'}
                          </CardTitle>
                        </div>
                      </div>
                      <CardDescription className="flex items-center gap-1.5 text-xs text-slate-600 mt-2">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="font-medium text-slate-800 truncate">
                          {client?.name || 'Cliente não associado'}
                        </span>
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="p-5 pt-2 pb-4 space-y-3 flex-1">
                      <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                        <div>
                          <span className="text-slate-500 block">
                            Valor ({contract.billing_period || 'mensal'})
                          </span>
                          <span className="font-bold text-slate-900 text-sm">
                            {formatCurrency(monthlyValue)}
                          </span>
                          {contract.billing_period === 'anual' && (
                            <span className="text-[10px] text-purple-700 font-medium block">
                              ~{formatCurrency(monthlyValue / 12)}/mês
                            </span>
                          )}
                          {contract.billing_period === 'trimestral' && (
                            <span className="text-[10px] text-sky-700 font-medium block">
                              ~{formatCurrency(monthlyValue / 3)}/mês
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="text-slate-500 block">Data Início</span>
                          <span className="font-medium text-slate-700 flex items-center gap-1 mt-0.5">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            {startDateFormatted}
                          </span>
                        </div>
                      </div>

                      {contract.clauses && (
                        <p className="text-xs text-slate-500 line-clamp-2 italic bg-slate-50/50 p-2 rounded border border-slate-100">
                          "{contract.clauses}"
                        </p>
                      )}
                    </CardContent>

                    <div className="p-4 pt-0 border-t border-slate-100 mt-auto flex items-center justify-between gap-2 bg-slate-50/40 rounded-b-xl">
                      <div className="flex items-center gap-1">
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setContractToDelete(contract)}
                            className="text-slate-400 hover:text-red-600 hover:bg-red-50 h-8 px-2"
                            title="Excluir contrato (Proprietário)"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            const monthly = getContractFinalValue(contract)
                            let contractor: ContractorInfo
                            if (contract.contractor_type === 'user') {
                              contractor = {
                                name: currentUser?.name || 'Usuário Responsável',
                                docType: currentUser?.tax_id?.length === 18 ? 'CNPJ' : 'CPF',
                                taxId: currentUser?.tax_id || '',
                                email: currentUser?.email,
                              }
                            } else if (contract.contractor_type === 'custom') {
                              contractor = {
                                name: contract.contractor_name || officeSettings?.nome || '',
                                docType: contract.contractor_doc_type || 'CNPJ',
                                taxId: contract.contractor_tax_id || '',
                              }
                            } else {
                              contractor = {
                                name: officeSettings?.nome || '',
                                docType: officeSettings?.doc_type || 'CNPJ',
                                taxId: getEscritorioTaxId(
                                  officeSettings ?? { doc_type: 'CNPJ', cnpj: '', cpf: '' },
                                ),
                                email: officeSettings?.email,
                                phone: officeSettings?.telefone,
                                address: officeSettings?.endereco_logradouro,
                                cityState:
                                  [officeSettings?.endereco_cidade, officeSettings?.endereco_uf]
                                    .filter(Boolean)
                                    .join(' - ') || undefined,
                                representativeName: officeSettings?.representante_nome,
                                representativeRole: officeSettings?.representante_cargo,
                              }
                            }

                            printContractDocument({
                              title: contract.title || 'Contrato de Prestação de Serviços',
                              clientName: contract.expand?.client_id?.name || 'Cliente',
                              clientTaxId: contract.expand?.client_id?.tax_id || '',
                              clientEmail: contract.expand?.client_id?.email || '',
                              monthlyFee: monthly,
                              billingPeriod: (contract.billing_period as any) || 'mensal',
                              status: contract.status || 'rascunho',
                              startDate: contract.start_date,
                              endDate: contract.end_date,
                              clauses: contract.clauses,
                              services: [],
                              servicesTotal: 0,
                              grandTotal: monthly,
                              contractor,
                            })
                            toast.success('Abrindo impressão do contrato...')
                          }}
                          className="text-slate-500 hover:text-blue-700 hover:bg-blue-50 h-8 px-2"
                          title="Imprimir contrato rápido"
                        >
                          <Printer className="w-4 h-4" />
                        </Button>
                      </div>
                      <Button
                        size="sm"
                        asChild
                        className="bg-blue-700 hover:bg-blue-800 text-white font-medium text-xs h-8 ml-auto"
                      >
                        <Link to={`/contratos/${contract.id}`}>
                          Gerenciar
                          <ArrowRight className="w-3.5 h-3.5 ml-1" />
                        </Link>
                      </Button>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}

          {/* Modal: Novo Contrato */}
          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-slate-900 font-bold">
                  <FileText className="w-5 h-5 text-blue-700" />
                  Novo Contrato de Prestação de Serviços
                </DialogTitle>
                <DialogDescription>
                  Crie o contrato vinculado a um cliente. Em seguida você poderá adicionar serviços
                  e modelos com IA.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleCreateSubmit} className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label htmlFor="title" className="text-xs font-semibold text-slate-700">
                    Título do Contrato *
                  </Label>
                  <Input
                    id="title"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Ex: Contrato de Prestação de Serviços Contábeis"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="client" className="text-xs font-semibold text-slate-700">
                    Cliente *
                  </Label>
                  <Select value={newClientId} onValueChange={handleClientChange}>
                    <SelectTrigger id="client">
                      <SelectValue placeholder="Selecione o cliente" />
                    </SelectTrigger>
                    <SelectContent className="max-h-56">
                      {clients.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} {c.tax_id ? `(${c.tax_id})` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="fee" className="text-xs font-semibold text-slate-700">
                      Valor Base (R$)
                    </Label>
                    <Input
                      id="fee"
                      type="number"
                      step="0.01"
                      min="0"
                      value={newMonthlyFee || ''}
                      onChange={(e) => setNewMonthlyFee(Number(e.target.value))}
                      placeholder="0,00"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="periodicity" className="text-xs font-semibold text-slate-700">
                      Periodicidade
                    </Label>
                    <Select
                      value={newBillingPeriod}
                      onValueChange={(val: BillingPeriod) => setNewBillingPeriod(val)}
                    >
                      <SelectTrigger id="periodicity">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="mensal">Mensal</SelectItem>
                        <SelectItem value="trimestral">Trimestral</SelectItem>
                        <SelectItem value="anual">Anual</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="status" className="text-xs font-semibold text-slate-700">
                    Status
                  </Label>
                  <Select
                    value={newStatus}
                    onValueChange={(val: ContractStatus) => setNewStatus(val)}
                  >
                    <SelectTrigger id="status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="rascunho">Rascunho</SelectItem>
                      <SelectItem value="ativo">Ativo</SelectItem>
                      <SelectItem value="suspenso">Suspenso</SelectItem>
                      <SelectItem value="encerrado">Encerrado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="start_date" className="text-xs font-semibold text-slate-700">
                    Data de Início
                  </Label>
                  <Input
                    id="start_date"
                    type="date"
                    value={newStartDate}
                    onChange={(e) => setNewStartDate(e.target.value)}
                  />
                </div>

                {/* Seletor de Identificação da Contratada */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <Label htmlFor="new-contractor" className="text-xs font-semibold text-slate-700">
                    Identificação da CONTRATADA
                  </Label>
                  <Select
                    value={newContractorType}
                    onValueChange={(val: ContractorType) => setNewContractorType(val)}
                  >
                    <SelectTrigger id="new-contractor" className="text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="office">
                        🏢 Dados do Escritório ({officeSettings?.nome || 'Escritório Contábil'})
                      </SelectItem>
                      <SelectItem value="user">
                        👤 Usuário Atual ({currentUser?.name || 'Eu'})
                      </SelectItem>
                      <SelectItem value="custom">✏️ Personalizado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {newContractorType === 'custom' && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
                    <div>
                      <Label className="text-[11px]">Nome / Razão Social</Label>
                      <Input
                        value={newCustomContractorName}
                        onChange={(e) => setNewCustomContractorName(e.target.value)}
                        placeholder="Ex: Nome da Contratada"
                        className="text-xs bg-white mt-1"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <Label className="text-[11px]">Documento</Label>
                        <Select
                          value={newCustomContractorDocType}
                          onValueChange={(val: 'CNPJ' | 'CPF') =>
                            setNewCustomContractorDocType(val)
                          }
                        >
                          <SelectTrigger className="text-xs bg-white mt-1">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="CNPJ">CNPJ</SelectItem>
                            <SelectItem value="CPF">CPF</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="col-span-2">
                        <Label className="text-[11px]">Número do Documento</Label>
                        <Input
                          value={newCustomContractorTaxId}
                          onChange={(e) => setNewCustomContractorTaxId(e.target.value)}
                          placeholder="00.000.000/0000-00"
                          className="text-xs bg-white mt-1"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <DialogFooter className="pt-3">
                  {' '}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsCreateOpen(false)}
                    disabled={createLoading}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={createLoading}
                    className="bg-blue-700 hover:bg-blue-800 text-white font-medium"
                  >
                    {createLoading ? 'Criando...' : 'Criar e Configurar Serviços'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          {/* Modal: Configurações do Escritório */}
          <OfficeSettingsDialog
            open={isOfficeModalOpen}
            onOpenChange={setIsOfficeModalOpen}
            onSaved={(updated) => setOfficeSettings(updated)}
          />

          {/* Modal: Confirm Delete */}
          <Dialog
            open={!!contractToDelete}
            onOpenChange={(open) => !open && setContractToDelete(null)}
          >
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="text-red-600 flex items-center gap-2">
                  <Trash2 className="w-5 h-5" />
                  Excluir Contrato
                </DialogTitle>
                <DialogDescription>
                  Tem certeza que deseja excluir o contrato{' '}
                  <strong>"{contractToDelete?.title}"</strong> do cliente{' '}
                  <strong>{contractToDelete?.expand?.client_id?.name || 'Cliente'}</strong>? Esta
                  ação removerá também os serviços e modelos vinculados.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="pt-4">
                <Button
                  variant="outline"
                  onClick={() => setContractToDelete(null)}
                  disabled={deleteLoading}
                >
                  Cancelar
                </Button>
                <Button variant="destructive" onClick={handleDelete} disabled={deleteLoading}>
                  {deleteLoading ? 'Excluindo...' : 'Sim, Excluir'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </TabsContent>

        <TabsContent value="modelos" className="mt-0">
          <ContractTemplatesManager />
        </TabsContent>

        <TabsContent value="variaveis" className="mt-0">
          <ContractVariablesManager />
        </TabsContent>
      </Tabs>
    </div>
  )
}
