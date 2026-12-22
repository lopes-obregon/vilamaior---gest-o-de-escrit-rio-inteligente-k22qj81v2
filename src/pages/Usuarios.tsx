import { useEffect, useState, useRef, useCallback, useMemo } from 'react'
import { getUsers } from '@/services/users'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { toast } from 'sonner'
import { useRealtime } from '@/hooks/use-realtime'
import { useAuth } from '@/hooks/use-auth'
import { UserFormDialog } from '@/components/user-form-dialog'
import { UserDeleteDialog } from '@/components/user-delete-dialog'
import { WhatsAppButton } from '@/components/whatsapp-button'
import { ClientGroupsSection } from '@/components/client-groups-section'
import { TeamsSection } from '@/components/teams-section'
import {
  Pencil,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  RefreshCw,
  FileText,
  Search,
  MoreVertical,
  ExternalLink,
  Users,
  UserCheck,
  Building2,
  Briefcase,
  Phone,
  Mail,
  Calendar,
  Layers,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { ContractDialog } from '@/components/contract-dialog'
import { getContracts } from '@/services/contracts'
import { getClientGroups, getGroupMembersForAll } from '@/services/client-groups'
import { getTeams, getTeamMembersForAll } from '@/services/teams'
import { ExportDropdown } from '@/components/export-dropdown'
import { SavedFiltersMenu } from '@/components/saved-filters-menu'
import { exportToCsv, exportToPrint, ExportColumn } from '@/lib/export-utils'
import { formatBRDate, formatBRDateTime } from '@/lib/date-utils'
import { ErrorBoundary } from '@/components/error-boundary'
import { TaxIdCell } from '@/components/TaxIdCell'
import { maskTaxId } from '@/lib/tax-id-mask'

const roleLabel: Record<string, string> = {
  admin: 'Gestor (Admin)',
  contador: 'Contador',
  assistente: 'Assistente',
  staff: 'Consultor',
  employee: 'Funcionário',
  viewer: 'Recepcionista (Viewer)',
  client: 'Cliente',
}

const roleColor: Record<string, string> = {
  admin: 'bg-purple-100 text-purple-700',
  contador: 'bg-indigo-100 text-indigo-700',
  assistente: 'bg-amber-100 text-amber-700',
  staff: 'bg-cyan-100 text-cyan-700',
  employee: 'bg-blue-100 text-blue-700',
  viewer: 'bg-slate-100 text-slate-700',
  client: 'bg-teal-100 text-teal-700',
}

const classColor: Record<string, string> = {
  MEI: 'bg-amber-100 text-amber-700',
  'Produtor Rural': 'bg-green-100 text-green-700',
  'Simples Nacional': 'bg-blue-100 text-blue-700',
  'Lucro Presumido': 'bg-indigo-100 text-indigo-700',
  'Lucro Real': 'bg-purple-100 text-purple-700',
  Outros: 'bg-slate-100 text-slate-700',
}

const isPlaceholderEmail = (email?: string) =>
  !email || /^client_[0-9a-f-]+@placeholder\.com$/.test(email)

export default function Usuarios() {
  const { user: currentUser, canWrite, isAdmin, canDelete, isProprietario } = useAuth()
  const [users, setUsers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [editUser, setEditUser] = useState<any | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [contracts, setContracts] = useState<any[]>([])
  const [contractClient, setContractClient] = useState<any | null>(null)
  const [contractOpen, setContractOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<'clients' | 'team' | 'groups_teams'>('clients')
  const [groupsTeamsToggle, setGroupsTeamsToggle] = useState<'groups' | 'teams'>('groups')

  // Sheet de detalhes completos ao clicar na linha
  const [selectedClientDetail, setSelectedClientDetail] = useState<any | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  // Metadados de grupos e equipes para os cards e busca
  const [clientGroups, setClientGroups] = useState<any[]>([])
  const [groupMembers, setGroupMembers] = useState<any[]>([])
  const [teams, setTeams] = useState<any[]>([])
  const [teamMembers, setTeamMembers] = useState<any[]>([])

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    Promise.allSettled([
      getUsers({ expand: 'grupo_id', forceRefresh: true }),
      getClientGroups(),
      getGroupMembersForAll(),
      getTeams(),
      getTeamMembersForAll(),
    ])
      .then(([uRes, gRes, gmRes, tRes, tmRes]) => {
        if (uRes.status === 'fulfilled') {
          setUsers(Array.isArray(uRes.value) ? uRes.value : [])
        } else {
          console.error('Erro ao carregar usuários:', uRes.reason)
          setError(getErrorMessage(uRes.reason) || 'Não foi possível carregar os usuários.')
        }

        setClientGroups(gRes.status === 'fulfilled' && Array.isArray(gRes.value) ? gRes.value : [])
        setGroupMembers(
          gmRes.status === 'fulfilled' && Array.isArray(gmRes.value) ? gmRes.value : [],
        )
        setTeams(tRes.status === 'fulfilled' && Array.isArray(tRes.value) ? tRes.value : [])
        setTeamMembers(
          tmRes.status === 'fulfilled' && Array.isArray(tmRes.value) ? tmRes.value : [],
        )
        setLoading(false)
      })
      .catch((err) => {
        console.error('Falha geral no carregamento:', err)
        setError(getErrorMessage(err) || 'Não foi possível carregar os usuários.')
        setLoading(false)
        toast.error('Erro ao carregar usuários')
      })
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const debouncedReload = useCallback(() => {
    if (reloadTimer.current) clearTimeout(reloadTimer.current)
    reloadTimer.current = setTimeout(() => load(), 300)
  }, [load])
  useRealtime('users', debouncedReload)
  useRealtime('client_groups', debouncedReload)
  useRealtime('group_members', debouncedReload)
  useRealtime('teams', debouncedReload)
  useRealtime('team_members', debouncedReload)

  const loadContracts = useCallback(() => {
    getContracts()
      .then(setContracts)
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadContracts()
  }, [loadContracts])
  useRealtime('contracts', loadContracts)

  const safeContracts = useMemo(
    () => (Array.isArray(contracts) ? contracts.filter(Boolean) : []),
    [contracts],
  )
  const safeUsers = useMemo(() => (Array.isArray(users) ? users.filter(Boolean) : []), [users])
  const safeClientGroups = useMemo(
    () => (Array.isArray(clientGroups) ? clientGroups.filter(Boolean) : []),
    [clientGroups],
  )
  const safeGroupMembers = useMemo(
    () => (Array.isArray(groupMembers) ? groupMembers.filter(Boolean) : []),
    [groupMembers],
  )
  const safeTeams = useMemo(() => (Array.isArray(teams) ? teams.filter(Boolean) : []), [teams])

  const contractsByClientId = useMemo(() => {
    const map = new Map<string, any[]>()
    for (const c of safeContracts) {
      if (!c?.client_id) continue
      const arr = map.get(c.client_id) || []
      arr.push(c)
      map.set(c.client_id, arr)
    }
    return map
  }, [safeContracts])

  const clientIdsWithContracts = useMemo(
    () => new Set(safeContracts.filter((c) => c?.client_id).map((c) => c.client_id)),
    [safeContracts],
  )

  const team = useMemo(() => safeUsers.filter((u) => u && u.role !== 'client'), [safeUsers])
  const clients = useMemo(() => safeUsers.filter((u) => u && u.role === 'client'), [safeUsers])

  // Contagens para os cards de resumo
  const activeClientsCount = useMemo(
    () => clients.filter((c) => ((c?.contract_status ?? 'ativo') || 'ativo') === 'ativo').length,
    [clients],
  )
  const totalClientsCount = clients.length
  const totalTeamCount = team.length
  const totalGroupsCount = safeClientGroups.length

  // Mapa de membros de grupos por group_id
  const groupMembersMap = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const gm of safeGroupMembers) {
      if (!gm?.group_id) continue
      const gId = gm.group_id
      const name = gm.expand?.client_id?.name || ''
      const arr = map.get(gId) || []
      if (name) arr.push(name.toLowerCase())
      map.set(gId, arr)
    }
    return map
  }, [safeGroupMembers])

  // Busca global única no topo, filtrando clientes, equipe e grupos
  const term = search.trim().toLowerCase()

  const filteredClients = useMemo(() => {
    if (!term) return clients
    return clients.filter((u) => {
      if (!u) return false
      const name = String(u.name || '').toLowerCase()
      const taxIdStr = String(u.tax_id || '')
      const doc = taxIdStr.replace(/\D/g, '')
      const docRaw = taxIdStr.toLowerCase()
      const email = String(u.email || '').toLowerCase()
      const phone = String(u.phone || '').toLowerCase()
      const respName = String(u.representative_name || '').toLowerCase()
      const respCpf = String(u.representative_cpf || '').toLowerCase()
      const groupName = String(u.expand?.grupo_id?.name || '').toLowerCase()
      const cleanTerm = term.replace(/\D/g, '')

      return (
        name.includes(term) ||
        docRaw.includes(term) ||
        (Boolean(cleanTerm) && doc.includes(cleanTerm)) ||
        (!isPlaceholderEmail(u.email) && email.includes(term)) ||
        phone.includes(term) ||
        respName.includes(term) ||
        respCpf.includes(term) ||
        groupName.includes(term)
      )
    })
  }, [clients, term])

  const filteredTeam = useMemo(() => {
    if (!term) return team
    return team.filter((u) => {
      if (!u) return false
      const name = String(u.name || '').toLowerCase()
      const email = String(u.email || '').toLowerCase()
      const role = String(roleLabel[u.role] || u.role || '').toLowerCase()
      const phone = String(u.phone || '').toLowerCase()
      return (
        name.includes(term) || email.includes(term) || role.includes(term) || phone.includes(term)
      )
    })
  }, [team, term])

  const openCreate = () => {
    setEditUser(null)
    setOpen(true)
  }
  const openEdit = (u: any) => {
    setEditUser(u)
    setOpen(true)
  }
  const openDelete = (u: any) => {
    setDeleteTarget(u)
    setDeleteOpen(true)
  }

  const handleRowClick = (u: any) => {
    setSelectedClientDetail(u)
    setSheetOpen(true)
  }

  const handleOpenClientPortal = (client: any) => {
    window.open(`/portal?clientId=${encodeURIComponent(client.id)}`, '_blank')
  }

  // Saved Filters for clients
  const currentClientFilters = { search }
  const handleApplyClientFilter = (filters: Record<string, any>) => {
    if (filters.search !== undefined) setSearch(filters.search)
  }

  // Export columns for clients
  const exportColumns: ExportColumn<any>[] = [
    { header: 'Nome / Razão Social', format: (u) => u.name || '-' },
    {
      header: 'E-mail',
      format: (u) => (u.email && !isPlaceholderEmail(u.email) ? u.email : '-'),
    },
    { header: 'Telefone', format: (u) => u.phone || '-' },
    // LGPD: exportação sempre com documento mascarado (revelação é ação
    // explícita na tela, com trilha em audit_logs).
    { header: 'CPF/CNPJ', format: (u) => maskTaxId(u.tax_id) || '-' },
    {
      header: 'CPF do Representante (mascarado)',
      format: (u) => maskTaxId(u.representative_cpf) || '-',
    },
    {
      header: 'Honorário Atual',
      format: (u) =>
        u.contract_value
          ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
              u.contract_value,
            )
          : '-',
    },
    { header: 'Periodicidade', format: (u) => u.billing_period || 'mensal' },
    { header: 'Classificação Tributária', format: (u) => u.classification || '-' },
    { header: 'Grupo Econômico', format: (u) => u.expand?.grupo_id?.name || '-' },
    {
      header: 'Representante Legal',
      format: (u) =>
        u.representative_name
          ? `${u.representative_name}${u.representative_position ? ` (${u.representative_position})` : ''}`
          : '-',
    },
  ]

  const handleExportCsv = () => {
    exportToCsv('relatorio_clientes', exportColumns, filteredClients)
    toast.success('Lista de clientes exportada para CSV!')
  }

  const handleExportPrint = () => {
    const totalHonorarios = filteredClients.reduce((sum, u) => sum + (u.contract_value || 0), 0)
    const summary = `<span>Total de clientes listados: ${filteredClients.length}</span><span>Soma dos honorários cadastrados: ${new Intl.NumberFormat(
      'pt-BR',
      { style: 'currency', currency: 'BRL' },
    ).format(totalHonorarios)}</span>`

    exportToPrint(
      'Relatório de Clientes e Contratos',
      'Relação cadastral e tributária de clientes ativos',
      exportColumns,
      filteredClients,
      summary,
    )
    toast.success('Relatório de clientes gerado para impressão!')
  }

  // Obter contrato vigente do cliente
  const getActiveContract = (clientId: string) => {
    const list = contractsByClientId.get(clientId) || []
    return list.find((c) => c.status === 'ativo') || list[0] || null
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Clientes & Equipe
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Gestão unificada de clientes, colaboradores internos e grupos econômicos.
          </p>
        </div>
        {canWrite && (
          <Button
            onClick={openCreate}
            className="bg-blue-900 hover:bg-blue-950 text-white shadow-xs gap-1.5 text-xs h-9"
          >
            <Plus size={16} /> Novo Cadastro
          </Button>
        )}
      </div>

      {/* Cards de Resumo Compactos no Topo */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <Card className="border-slate-200 shadow-xs bg-white">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-800 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 font-medium">Total de Clientes</p>
              <p className="text-xl font-bold text-slate-900">{totalClientsCount}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs bg-white">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 font-medium">Clientes Ativos</p>
              <p className="text-xl font-bold text-emerald-700">{activeClientsCount}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs bg-white">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-purple-50 text-purple-800 flex items-center justify-center shrink-0">
              <Briefcase className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 font-medium">Colaboradores</p>
              <p className="text-xl font-bold text-purple-700">{totalTeamCount}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs bg-white">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 font-medium">Grupos Econômicos</p>
              <p className="text-xl font-bold text-amber-700">{totalGroupsCount}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Busca Global Única no Topo (acima das abas) */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative flex-1 min-w-[260px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Busca global: nome, razão social, CNPJ/CPF, e-mail, cargo, grupo..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 text-xs h-9 bg-slate-50/70 focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {search && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSearch('')}
              className="text-xs text-slate-500 h-8"
            >
              Limpar busca
            </Button>
          )}
          <SavedFiltersMenu
            page="clientes"
            currentFilters={currentClientFilters}
            onApplyFilter={handleApplyClientFilter}
          />
          <ExportDropdown
            onExportCsv={handleExportCsv}
            onExportPrint={handleExportPrint}
            disabled={filteredClients.length === 0}
          />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-blue-900" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-20 space-y-4">
          <AlertCircle className="w-12 h-12 text-red-400" />
          <p className="text-slate-600 text-center max-w-md text-sm">{error}</p>
          <Button onClick={load} variant="outline" className="gap-2 text-xs">
            <RefreshCw size={14} /> Tentar novamente
          </Button>
        </div>
      ) : (
        <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="space-y-4">
          <TabsList className="bg-slate-100 p-1 border border-slate-200">
            <TabsTrigger value="clients" className="text-xs font-semibold gap-1.5">
              <Users className="w-3.5 h-3.5" /> Clientes ({filteredClients.length})
            </TabsTrigger>
            <TabsTrigger value="team" className="text-xs font-semibold gap-1.5">
              <Briefcase className="w-3.5 h-3.5" /> Equipe Interna ({filteredTeam.length})
            </TabsTrigger>
            <TabsTrigger value="groups_teams" className="text-xs font-semibold gap-1.5">
              <Layers className="w-3.5 h-3.5" /> Grupos & Equipes ({totalGroupsCount + teams.length}
              )
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: CLIENTES — Tabela Enxuta + Sheet de Detalhes + DropdownMenu */}
          <TabsContent value="clients" className="space-y-3">
            <ErrorBoundary
              inline
              fallbackTitle="Instabilidade na aba de Clientes"
              fallbackMessage="Ocorreu uma falha ao exibir a lista de clientes. Seus dados estão preservados. Clique em tentar novamente."
              onReset={load}
            >
              <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-50 border-b border-slate-200">
                    <TableRow>
                      <TableHead className="text-xs font-bold text-slate-700">
                        Nome / Razão Social
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Documento</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Status</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">
                        Contrato Vigente
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 text-right pr-4">
                        Ações
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredClients.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-12 text-slate-400 text-xs">
                          Nenhum cliente encontrado com os critérios de busca.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredClients.map((u) => {
                        if (!u) return null
                        const activeContract = getActiveContract(u.id)
                        const isClientActive =
                          ((u?.contract_status ?? 'ativo') || 'ativo') === 'ativo'
                        const hasContract = clientIdsWithContracts.has(u.id)

                        return (
                          <TableRow
                            key={u.id}
                            onClick={() => handleRowClick(u)}
                            className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                          >
                            <TableCell className="font-medium text-slate-900 py-3">
                              <div className="flex flex-col">
                                <span className="font-semibold text-xs sm:text-sm text-slate-900">
                                  {u.name || '-'}
                                </span>
                                {u.expand?.grupo_id?.name && (
                                  <span className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                                    <Building2 className="w-3 h-3 text-slate-400" />
                                    {u.expand.grupo_id.name}
                                  </span>
                                )}
                              </div>
                            </TableCell>

                            <TableCell className="text-slate-600 text-xs font-mono">
                              <TaxIdCell
                                value={u.tax_id}
                                entityType="cliente"
                                entityId={u.id}
                                entityName={u.name}
                              />
                            </TableCell>

                            <TableCell>
                              <Badge
                                variant="outline"
                                className={`text-[11px] font-semibold ${
                                  isClientActive
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                                }`}
                              >
                                {isClientActive ? 'Ativo' : 'Inativo'}
                              </Badge>
                            </TableCell>

                            <TableCell className="text-xs">
                              {activeContract ? (
                                <div className="flex flex-col">
                                  <span className="font-semibold text-slate-900">
                                    {new Intl.NumberFormat('pt-BR', {
                                      style: 'currency',
                                      currency: 'BRL',
                                    }).format(
                                      activeContract.value || activeContract.monthly_fee || 0,
                                    )}
                                  </span>
                                  <span className="text-[10px] text-slate-400 capitalize">
                                    {activeContract.billing_period || 'mensal'}
                                  </span>
                                </div>
                              ) : u.contract_value ? (
                                <div className="flex flex-col">
                                  <span className="font-semibold text-slate-900">
                                    {new Intl.NumberFormat('pt-BR', {
                                      style: 'currency',
                                      currency: 'BRL',
                                    }).format(u.contract_value)}
                                  </span>
                                  <span className="text-[10px] text-slate-400 capitalize">
                                    {u.billing_period || 'mensal'}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-400 text-xs">—</span>
                              )}
                            </TableCell>

                            <TableCell
                              className="text-right pr-4"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center justify-end gap-1.5">
                                {/* Ação principal visível */}
                                <WhatsAppButton client={u} />

                                {/* Menu "..." com as demais ações */}
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                                      title="Mais opções"
                                    >
                                      <MoreVertical className="w-4 h-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-52">
                                    <DropdownMenuItem
                                      onClick={() => handleRowClick(u)}
                                      className="text-xs cursor-pointer gap-2"
                                    >
                                      <FileText className="w-3.5 h-3.5 text-slate-600" />
                                      Visualizar Detalhes
                                    </DropdownMenuItem>

                                    <DropdownMenuItem
                                      onClick={() => openEdit(u)}
                                      className="text-xs cursor-pointer gap-2"
                                    >
                                      <Pencil className="w-3.5 h-3.5 text-slate-600" />
                                      Editar Cadastro
                                    </DropdownMenuItem>

                                    <DropdownMenuItem
                                      onClick={() => {
                                        setContractClient(u)
                                        setContractOpen(true)
                                      }}
                                      className="text-xs cursor-pointer gap-2"
                                    >
                                      <FileText className="w-3.5 h-3.5 text-teal-600" />
                                      Gerar Contrato
                                    </DropdownMenuItem>

                                    <DropdownMenuItem
                                      onClick={() => handleOpenClientPortal(u)}
                                      className="text-xs cursor-pointer gap-2"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                                      Acessar Portal do Cliente
                                    </DropdownMenuItem>

                                    {canDelete && (
                                      <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                          onClick={() => openDelete(u)}
                                          className="text-xs cursor-pointer gap-2 text-rose-600 focus:text-rose-700 focus:bg-rose-50"
                                        >
                                          <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                          Excluir Cliente
                                        </DropdownMenuItem>
                                      </>
                                    )}
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </ErrorBoundary>
          </TabsContent>

          {/* TAB 2: EQUIPE INTERNA */}
          <TabsContent value="team" className="space-y-3">
            <ErrorBoundary
              inline
              fallbackTitle="Instabilidade na aba de Equipe"
              fallbackMessage="Ocorreu uma falha ao exibir os colaboradores. Clique no botão abaixo para tentar recarregar."
              onReset={load}
            >
              <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-50 border-b border-slate-200">
                    <TableRow>
                      <TableHead className="text-xs font-bold text-slate-700">Nome</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">E-mail</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Telefone</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">
                        Função / Papel
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 text-right pr-4">
                        Ações
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTeam.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-12 text-slate-400 text-xs">
                          Nenhum colaborador encontrado com os critérios de busca.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredTeam.map((u) => {
                        if (!u) return null
                        return (
                          <TableRow key={u.id} className="hover:bg-slate-50/70">
                            <TableCell className="font-semibold text-xs sm:text-sm text-slate-900 py-3">
                              {u.name || '-'}
                            </TableCell>
                            <TableCell className="text-slate-600 text-xs font-mono">
                              {u.email || '-'}
                            </TableCell>
                            <TableCell className="text-slate-600 text-xs">
                              {u.phone || '-'}
                            </TableCell>
                            <TableCell>
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${roleColor[u.role] || 'bg-slate-100 text-slate-700'}`}
                              >
                                {roleLabel[u.role] || u.role}
                              </span>
                            </TableCell>
                            <TableCell className="text-right pr-4">
                              <div className="flex items-center justify-end gap-1">
                                {canWrite && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => openEdit(u)}
                                    className="h-8 w-8 text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                                    title="Editar"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </Button>
                                )}
                                {canDelete && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => openDelete(u)}
                                    className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                                    title="Excluir"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </ErrorBoundary>
          </TabsContent>

          {/* TAB 3: GRUPOS & EQUIPES UNIFICADOS COM TOGGLE INTERNO */}
          <TabsContent value="groups_teams" className="space-y-4">
            <ErrorBoundary
              inline
              fallbackTitle="Instabilidade na aba de Grupos & Equipes"
              fallbackMessage="Ocorreu uma falha ao exibir grupos e equipes. Clique abaixo para tentar novamente."
              onReset={load}
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant={groupsTeamsToggle === 'groups' ? 'default' : 'outline'}
                    onClick={() => setGroupsTeamsToggle('groups')}
                    className={`text-xs h-8 ${groupsTeamsToggle === 'groups' ? 'bg-blue-900 hover:bg-blue-950 text-white' : ''}`}
                  >
                    <Building2 className="w-3.5 h-3.5 mr-1.5" /> Grupos Econômicos (
                    {totalGroupsCount})
                  </Button>
                  <Button
                    size="sm"
                    variant={groupsTeamsToggle === 'teams' ? 'default' : 'outline'}
                    onClick={() => setGroupsTeamsToggle('teams')}
                    className={`text-xs h-8 ${groupsTeamsToggle === 'teams' ? 'bg-blue-900 hover:bg-blue-950 text-white' : ''}`}
                  >
                    <Users className="w-3.5 h-3.5 mr-1.5" /> Equipes Internas ({safeTeams.length})
                  </Button>
                </div>
              </div>

              {groupsTeamsToggle === 'groups' ? (
                <ClientGroupsSection />
              ) : (
                <TeamsSection users={users} />
              )}
            </ErrorBoundary>
          </TabsContent>
        </Tabs>
      )}

      {/* PAINEL LATERAL (SHEET) COM OS DETALHES COMPLETOS DO CLIENTE */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto">
          {selectedClientDetail && (
            <div className="space-y-6 py-2">
              <SheetHeader className="text-left border-b border-slate-100 pb-4">
                <div className="flex items-start justify-between gap-2 pr-6">
                  <div>
                    <Badge
                      variant="outline"
                      className={`text-[10px] font-bold mb-1.5 ${
                        (selectedClientDetail.contract_status || 'ativo') === 'ativo'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {(selectedClientDetail.contract_status || 'ativo') === 'ativo'
                        ? 'Cliente Ativo'
                        : 'Cliente Inativo'}
                    </Badge>
                    <SheetTitle className="text-xl font-bold text-slate-900">
                      {selectedClientDetail.name || 'Sem nome'}
                    </SheetTitle>
                    <SheetDescription className="text-xs text-slate-500 mt-0.5">
                      Ficha cadastral completa e visão resumida de contratos.
                    </SheetDescription>
                  </div>
                </div>
              </SheetHeader>

              {/* Ações rápidas no Sheet */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  size="sm"
                  onClick={() => {
                    setSheetOpen(false)
                    openEdit(selectedClientDetail)
                  }}
                  className="bg-blue-900 hover:bg-blue-950 text-white text-xs gap-1.5"
                >
                  <Pencil className="w-3.5 h-3.5" /> Editar Cadastro
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSheetOpen(false)
                    setContractClient(selectedClientDetail)
                    setContractOpen(true)
                  }}
                  className="text-xs gap-1.5 border-teal-300 text-teal-800 hover:bg-teal-50"
                >
                  <FileText className="w-3.5 h-3.5" /> Gerar Contrato
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleOpenClientPortal(selectedClientDetail)}
                  className="text-xs gap-1.5 text-blue-700 border-blue-200 hover:bg-blue-50"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Abrir Portal
                </Button>
              </div>

              {/* Informações Cadastrais */}
              <div className="space-y-4 text-xs">
                <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-2">
                  <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider text-slate-500">
                    Dados Principais
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-slate-700">
                    <div>
                      <span className="text-slate-400 block text-[11px]">CPF / CNPJ:</span>
                      <span className="font-mono font-semibold">
                        {selectedClientDetail.tax_id || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">
                        Classificação Tributária:
                      </span>
                      <span className="font-semibold">
                        {selectedClientDetail.classification || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Telefone / WhatsApp:</span>
                      <span className="font-mono">{selectedClientDetail.phone || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">E-mail de Contato:</span>
                      <span className="truncate block font-mono">
                        {isPlaceholderEmail(selectedClientDetail.email)
                          ? '—'
                          : selectedClientDetail.email}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Vínculo Contratual */}
                <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-2">
                  <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider text-slate-500">
                    Contrato Vigente
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-slate-700">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Honorário Mensal:</span>
                      <span className="font-bold text-slate-900 text-sm">
                        {selectedClientDetail.contract_value
                          ? new Intl.NumberFormat('pt-BR', {
                              style: 'currency',
                              currency: 'BRL',
                            }).format(selectedClientDetail.contract_value)
                          : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Periodicidade:</span>
                      <span className="capitalize">
                        {selectedClientDetail.billing_period || 'mensal'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Dia de Vencimento:</span>
                      <span>Dia {selectedClientDetail.contract_billing_day || 5}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Início do Contrato:</span>
                      <span>
                        {selectedClientDetail.contract_start_date
                          ? formatBRDate(selectedClientDetail.contract_start_date)
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Representante Legal */}
                <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-2">
                  <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider text-slate-500">
                    Representante Legal
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-slate-700">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Nome:</span>
                      <span className="font-medium">
                        {selectedClientDetail.representative_name || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Cargo:</span>
                      <span>{selectedClientDetail.representative_position || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">CPF:</span>
                      <span className="font-mono">
                        {selectedClientDetail.representative_cpf || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Grupo Econômico:</span>
                      <span>{selectedClientDetail.expand?.grupo_id?.name || 'Sem grupo'}</span>
                    </div>
                  </div>
                </div>

                {/* Integração Asaas (Pagamentos) */}
                <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider text-slate-500">
                      Asaas (Pagamentos)
                    </h4>
                    {selectedClientDetail.asaas_customer_id ? (
                      <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]">
                        ✓ Sincronizado
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="border-slate-300 bg-white text-slate-600 text-[10px]"
                      >
                        Não sincronizado
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-slate-700">
                    <span className="text-slate-400 text-[11px]">Identificador Asaas:</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {selectedClientDetail.asaas_customer_id
                        ? `Asaas: ${selectedClientDetail.asaas_customer_id}`
                        : '—'}
                    </span>
                  </div>
                  {selectedClientDetail.asaas_synced_at && (
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200/60">
                      <span>Última sincronização:</span>
                      <span>{formatBRDateTime(selectedClientDetail.asaas_synced_at)}</span>
                    </div>
                  )}
                </div>

                {/* Observações / Descrição */}
                {selectedClientDetail.description && (
                  <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-1">
                    <span className="text-slate-400 block text-[11px] font-bold uppercase tracking-wider">
                      Observações Internas
                    </span>
                    <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {selectedClientDetail.description}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <UserFormDialog
        open={open}
        onOpenChange={setOpen}
        user={editUser}
        currentUserId={currentUser?.id}
        onSaved={load}
      />
      <UserDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        user={deleteTarget}
        onDeleted={load}
        checkSafety={deleteTarget?.role === 'client'}
      />
      <ContractDialog open={contractOpen} onOpenChange={setContractOpen} client={contractClient} />
    </div>
  )
}
