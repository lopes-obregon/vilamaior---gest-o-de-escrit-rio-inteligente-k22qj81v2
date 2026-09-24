import { useEffect, useState, useRef, useCallback } from 'react'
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
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { ContractDialog } from '@/components/contract-dialog'
import { getContracts } from '@/services/contracts'
import { ExportDropdown } from '@/components/export-dropdown'
import { SavedFiltersMenu } from '@/components/saved-filters-menu'
import { exportToCsv, exportToPrint, ExportColumn } from '@/lib/export-utils'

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

const isPlaceholderEmail = (email: string) => /^client_[0-9a-f-]+@placeholder\.com$/.test(email)

export default function Usuarios() {
  const { user: currentUser, canWrite, isAdmin } = useAuth()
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

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    getUsers({ expand: 'grupo_id', forceRefresh: true })
      .then((records: any[]) => {
        setUsers(records)
        setLoading(false)
      })
      .catch((err) => {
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

  const loadContracts = useCallback(() => {
    getContracts()
      .then(setContracts)
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadContracts()
  }, [loadContracts])
  useRealtime('contracts', loadContracts)

  const clientIdsWithContracts = new Set(
    contracts.filter((c) => c.client_id).map((c) => c.client_id),
  )

  const team = users.filter((u) => u.role !== 'client')
  const clients = users.filter((u) => u.role === 'client')
  const filteredClients = clients.filter((u) => {
    if (!search) return true
    const term = search.toLowerCase()
    return (
      (u.name || '').toLowerCase().includes(term) ||
      (u.phone || '').toLowerCase().includes(term) ||
      (u.tax_id || '').toLowerCase().includes(term) ||
      (u.representative_name || '').toLowerCase().includes(term) ||
      (u.representative_cpf || '').toLowerCase().includes(term)
    )
  })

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
    { header: 'CPF/CNPJ', format: (u) => u.tax_id || '-' },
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
    {
      header: 'CPF do Representante',
      format: (u) => u.representative_cpf || '-',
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

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-slate-800">Clientes & Equipe</h1>
        {canWrite && (
          <Button onClick={openCreate} className="bg-teal-600 hover:bg-teal-700 shadow-sm">
            <Plus size={18} className="mr-1" /> Novo
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-20 space-y-4">
          <AlertCircle className="w-12 h-12 text-red-400" />
          <p className="text-slate-600 text-center max-w-md">{error}</p>
          <Button onClick={load} variant="outline" className="gap-2">
            <RefreshCw size={16} /> Tentar novamente
          </Button>
        </div>
      ) : (
        <Tabs defaultValue="clients">
          <TabsList>
            <TabsTrigger value="clients">Clientes ({clients.length})</TabsTrigger>
            <TabsTrigger value="team">Equipe ({team.length})</TabsTrigger>
            <TabsTrigger value="groups">Grupos</TabsTrigger>
            <TabsTrigger value="teams">Equipes</TabsTrigger>
          </TabsList>

          <TabsContent value="clients">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="relative max-w-sm w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <Input
                  placeholder="Buscar por nome, telefone, CPF/CNPJ..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 text-xs"
                />
              </div>
              <div className="flex items-center gap-2 flex-wrap">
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
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>CPF/CNPJ</TableHead>
                    <TableHead>Contrato</TableHead>
                    <TableHead>Classificação</TableHead>
                    <TableHead>Grupo</TableHead>
                    <TableHead>Representante</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredClients.map((u) => (
                    <TableRow key={u.id} className="hover:bg-slate-50/50">
                      <TableCell className="font-medium text-slate-800">{u.name || '-'}</TableCell>
                      <TableCell className="text-slate-500">
                        {u.email && !isPlaceholderEmail(u.email) ? u.email : '-'}
                      </TableCell>
                      <TableCell className="text-slate-500">{u.phone || '-'}</TableCell>
                      <TableCell className="text-slate-500">{u.tax_id || '-'}</TableCell>
                      <TableCell>
                        {u.contract_value ? (
                          <div className="flex flex-col">
                            <span className="font-semibold text-xs text-slate-800">
                              {new Intl.NumberFormat('pt-BR', {
                                style: 'currency',
                                currency: 'BRL',
                              }).format(u.contract_value)}
                            </span>
                            <span className="text-[10px] text-slate-500 capitalize">
                              {u.billing_period || 'mensal'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {u.classification && (
                          <span
                            className={`px-2 py-1 rounded text-xs font-semibold ${classColor[u.classification] || 'bg-slate-100'}`}
                          >
                            {u.classification}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-slate-500">
                        {u.expand?.grupo_id?.name || '-'}
                      </TableCell>
                      <TableCell className="text-slate-600 text-xs">
                        {u.representative_name ? (
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-800">
                              {u.representative_name}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {u.representative_position || 'Representante'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-slate-500 max-w-xs truncate">
                        {u.description || '-'}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <WhatsAppButton client={u} />
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => {
                              setContractClient(u)
                              setContractOpen(true)
                            }}
                          >
                            <FileText
                              size={14}
                              className={
                                clientIdsWithContracts.has(u.id)
                                  ? 'text-teal-600'
                                  : 'text-slate-400'
                              }
                            />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(u)}
                            className="h-8 w-8"
                          >
                            <Pencil size={14} className="text-slate-500" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openDelete(u)}
                            className="h-8 w-8"
                          >
                            <Trash2 size={14} className="text-red-500" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="team">
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>Papel</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {team.map((u) => (
                    <TableRow key={u.id} className="hover:bg-slate-50/50">
                      <TableCell className="font-medium text-slate-800">{u.name || '-'}</TableCell>
                      <TableCell className="text-slate-500">{u.email}</TableCell>
                      <TableCell className="text-slate-500">{u.phone || '-'}</TableCell>
                      <TableCell>
                        <span
                          className={`px-2 py-1 rounded text-xs font-semibold ${roleColor[u.role] || 'bg-slate-100'}`}
                        >
                          {roleLabel[u.role] || u.role}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {canWrite && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEdit(u)}
                              className="h-8 w-8"
                              title="Editar"
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                          )}
                          {isAdmin && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openDelete(u)}
                              className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                              title="Excluir"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>{' '}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="groups">
            <ClientGroupsSection />
          </TabsContent>

          <TabsContent value="teams">
            <TeamsSection users={users} />
          </TabsContent>
        </Tabs>
      )}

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
