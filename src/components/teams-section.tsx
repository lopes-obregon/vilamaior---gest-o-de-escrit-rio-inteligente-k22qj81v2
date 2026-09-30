import { useEffect, useState, useMemo } from 'react'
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
import { Plus, Trash2, UserMinus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { useRealtime } from '@/hooks/use-realtime'
import {
  getTeams,
  createTeam,
  deleteTeam,
  getTeamMembersForAll,
  addTeamMember,
  removeTeamMember,
  type Team,
  type TeamMember,
} from '@/services/teams'
import { withRetry } from '@/lib/pocketbase/retry'
import { getErrorMessage } from '@/lib/pocketbase/errors'

export function TeamsSection({ users }: { users?: any[] }) {
  const [teams, setTeams] = useState<Team[]>([])
  const [members, setMembers] = useState<TeamMember[]>([])
  const staff = useMemo(
    () => (users || []).filter((u: any) => u.role === 'admin' || u.role === 'employee'),
    [users],
  )
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [selected, setSelected] = useState<Record<string, string>>({})

  const load = async () => {
    try {
      const [t, m] = await Promise.all([
        withRetry(() => getTeams()).catch(() => []),
        withRetry(() => getTeamMembersForAll()).catch(() => []),
      ])
      setTeams(Array.isArray(t) ? t : [])
      setMembers(Array.isArray(m) ? m : [])
    } catch (err) {
      console.error('Erro ao carregar equipes:', err)
      toast.error('Erro ao carregar equipes')
    }
  }

  useEffect(() => {
    load()
  }, [])
  useRealtime('teams', load)
  useRealtime('team_members', load)

  const handleCreate = async () => {
    if (!newName.trim()) {
      toast.error('Nome é obrigatório')
      return
    }
    try {
      await createTeam({ name: newName, description: newDesc })
      toast.success('Equipe criada')
      setNewName('')
      setNewDesc('')
      setCreateOpen(false)
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteTeam(id)
      toast.success('Equipe excluída')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleAdd = async (teamId: string) => {
    const userId = selected[teamId]
    if (!userId) return
    try {
      await addTeamMember(teamId, userId)
      setSelected({ ...selected, [teamId]: '' })
      toast.success('Membro adicionado')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleRemove = async (id: string) => {
    try {
      await removeTeamMember(id)
      toast.success('Membro removido')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
          <Users size={20} /> Equipes
        </h2>
        <Button onClick={() => setCreateOpen(true)} className="bg-blue-900 hover:bg-blue-800">
          <Plus size={18} className="mr-1" /> Nova Equipe
        </Button>
      </div>
      {!Array.isArray(teams) || teams.length === 0 ? (
        <p className="text-slate-500 text-sm">Nenhuma equipe criada ainda.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {teams.map((t) => {
            if (!t) return null
            const tm = Array.isArray(members) ? members.filter((m) => m && m.team_id === t.id) : []
            return (
              <Card key={t.id}>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-base">{t.name}</CardTitle>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => handleDelete(t.id)}
                  >
                    <Trash2 size={14} className="text-red-500" />
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2">
                  {t.description && <p className="text-sm text-slate-500">{t.description}</p>}
                  <div className="flex flex-wrap gap-1">
                    {tm.map((m) => {
                      if (!m) return null
                      return (
                        <span
                          key={m.id}
                          className="inline-flex items-center gap-1 bg-slate-100 rounded px-2 py-1 text-xs"
                        >
                          {m.expand?.user_id?.name || 'Membro'}
                          <button
                            onClick={() => handleRemove(m.id)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <UserMinus size={12} />
                          </button>
                        </span>
                      )
                    })}
                    {tm.length === 0 && <span className="text-xs text-slate-400">Sem membros</span>}
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Select
                      value={selected[t.id] || ''}
                      onValueChange={(v) => setSelected({ ...selected, [t.id]: v })}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Adicionar membro..." />
                      </SelectTrigger>
                      <SelectContent>
                        {staff.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name || s.email}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      className="h-8"
                      onClick={() => handleAdd(t.id)}
                      disabled={!selected[t.id]}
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
            <DialogTitle>Nova Equipe</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome</Label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex: Equipe Fiscal"
              />
            </div>
            <div>
              <Label>Descrição</Label>
              <Textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Descrição da equipe..."
              />
            </div>
            <Button onClick={handleCreate} className="w-full bg-blue-900 hover:bg-blue-800">
              Criar Equipe
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
