import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Plus, Trash2, UserMinus, Users, Crown } from 'lucide-react'
import { toast } from 'sonner'
import { useRealtime } from '@/hooks/use-realtime'
import {
  getClientGroups,
  createClientGroup,
  deleteClientGroup,
  getGroupMembersForAll,
  addGroupMember,
  removeGroupMember,
  setFinancialResponsible,
  type ClientGroup,
  type GroupMember,
} from '@/services/client-groups'
import { api } from '@/services/api'
import { getErrorMessage } from '@/lib/pocketbase/errors'

export function ClientGroupsSection() {
  const [groups, setGroups] = useState<ClientGroup[]>([])
  const [members, setMembers] = useState<GroupMember[]>([])
  const [clients, setClients] = useState<any[]>([])
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [selected, setSelected] = useState<Record<string, string>>({})

  const load = async () => {
    try {
      const [g, m, u] = await Promise.all([
        getClientGroups().catch(() => []),
        getGroupMembersForAll().catch(() => []),
        api.getUsers().catch(() => []),
      ])
      setGroups(Array.isArray(g) ? g : [])
      setMembers(Array.isArray(m) ? m : [])
      const safeUsers = Array.isArray(u) ? u : []
      setClients(safeUsers.filter((usr: any) => usr?.role === 'client'))
    } catch (err) {
      console.error('Erro ao carregar grupos:', err)
      toast.error('Erro ao carregar grupos')
    }
  }

  useEffect(() => {
    load()
  }, [])
  useRealtime('client_groups', load)
  useRealtime('group_members', load)

  const handleCreate = async () => {
    if (!newName.trim()) {
      toast.error('Nome é obrigatório')
      return
    }
    try {
      await createClientGroup({ name: newName, description: newDesc })
      toast.success('Grupo criado')
      setNewName('')
      setNewDesc('')
      setCreateOpen(false)
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteClientGroup(id)
      toast.success('Grupo excluído')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleAdd = async (groupId: string) => {
    const clientId = selected[groupId]
    if (!clientId) return
    try {
      await addGroupMember(groupId, clientId)
      setSelected({ ...selected, [groupId]: '' })
      toast.success('Cliente adicionado ao grupo')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleRemove = async (id: string) => {
    try {
      await removeGroupMember(id)
      toast.success('Cliente removido do grupo')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleSetResponsible = async (id: string) => {
    try {
      await setFinancialResponsible(id)
      toast.success('Responsável financeiro definido')
      load()
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
          <Users size={20} /> Grupos de Clientes
        </h2>
        <Button onClick={() => setCreateOpen(true)} className="bg-teal-600 hover:bg-teal-700">
          <Plus size={18} className="mr-1" /> Novo Grupo
        </Button>
      </div>
      {!Array.isArray(groups) || groups.length === 0 ? (
        <p className="text-slate-500 text-sm">Nenhum grupo criado ainda.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {groups.map((g) => {
            if (!g) return null
            const gm = Array.isArray(members) ? members.filter((m) => m && m.group_id === g.id) : []
            return (
              <Card key={g.id}>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-base">{g.name}</CardTitle>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => handleDelete(g.id)}
                  >
                    <Trash2 size={14} className="text-red-500" />
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2">
                  {g.description && <p className="text-sm text-slate-500">{g.description}</p>}
                  <div className="flex flex-wrap gap-1">
                    {gm.map((m) => {
                      if (!m) return null
                      return (
                        <span
                          key={m.id}
                          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs ${m.is_responsavel_financeiro ? 'bg-amber-100 text-amber-800 font-semibold' : 'bg-slate-100'}`}
                        >
                          {m.expand?.client_id?.name || 'Cliente'}
                          {m.is_responsavel_financeiro ? (
                            <Crown size={12} className="text-amber-600" />
                          ) : (
                            <button
                              onClick={() => handleSetResponsible(m.id)}
                              className="text-slate-400 hover:text-amber-500"
                              title="Definir como Responsável Financeiro"
                            >
                              <Crown size={12} />
                            </button>
                          )}
                          <button
                            onClick={() => handleRemove(m.id)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <UserMinus size={12} />
                          </button>
                        </span>
                      )
                    })}
                    {gm.length === 0 && <span className="text-xs text-slate-400">Sem membros</span>}
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Select
                      value={selected[g.id] || ''}
                      onValueChange={(v) => setSelected({ ...selected, [g.id]: v })}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Adicionar cliente..." />
                      </SelectTrigger>
                      <SelectContent>
                        {clients.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name || c.email}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      className="h-8"
                      onClick={() => handleAdd(g.id)}
                      disabled={!selected[g.id]}
                    >
                      <Plus size={14} />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo Grupo de Clientes</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome</Label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex: Empresa XYZ"
              />
            </div>
            <div>
              <Label>Descrição</Label>
              <Textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Descrição do grupo..."
              />
            </div>
            <Button onClick={handleCreate} className="w-full bg-teal-600 hover:bg-teal-700">
              Criar Grupo
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
