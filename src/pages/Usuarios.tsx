import { useEffect, useState } from 'react'
import { api } from '@/services/api'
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
import { UserFormDialog } from '@/components/user-form-dialog'
import { WhatsAppMessageDialog } from '@/components/whatsapp-message-dialog'
import { MessageCircle, Pencil, Plus } from 'lucide-react'

const roleLabel: Record<string, string> = {
  admin: 'Administrador',
  employee: 'Funcionário',
  client: 'Cliente',
}

const roleColor: Record<string, string> = {
  admin: 'bg-purple-100 text-purple-700',
  employee: 'bg-blue-100 text-blue-700',
  client: 'bg-teal-100 text-teal-700',
}

export default function Usuarios() {
  const [users, setUsers] = useState<any[]>([])
  const [open, setOpen] = useState(false)
  const [editUser, setEditUser] = useState<any | null>(null)
  const [waClient, setWaClient] = useState<any | null>(null)
  const [waOpen, setWaOpen] = useState(false)

  const load = () =>
    api
      .getUsers()
      .then(setUsers)
      .catch(() => toast.error('Erro ao carregar usuários'))

  useEffect(() => {
    load()
  }, [])
  useRealtime('users', load)

  const team = users.filter((u) => u.role === 'admin' || u.role === 'employee')
  const clients = users.filter((u) => u.role === 'client')

  const openCreate = () => {
    setEditUser(null)
    setOpen(true)
  }
  const openEdit = (u: any) => {
    setEditUser(u)
    setOpen(true)
  }

  const renderWhatsApp = (u: any) => {
    if (!u.phone) {
      return (
        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
          <MessageCircle size={14} className="opacity-40" /> Sem telefone
        </span>
      )
    }
    return (
      <button
        onClick={() => {
          setWaClient(u)
          setWaOpen(true)
        }}
        title={`Enviar WhatsApp para ${u.name || u.phone}`}
        className="inline-flex items-center gap-1 text-green-600 hover:text-green-700 text-sm font-medium transition-colors"
      >
        <MessageCircle size={16} /> WhatsApp
      </button>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-slate-800">Clientes & Equipe</h1>
        <Button onClick={openCreate} className="bg-teal-600 hover:bg-teal-700 shadow-sm">
          <Plus size={18} className="mr-1" /> Novo
        </Button>
      </div>

      <Tabs defaultValue="clients">
        <TabsList>
          <TabsTrigger value="clients">Clientes ({clients.length})</TabsTrigger>
          <TabsTrigger value="team">Equipe ({team.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="clients">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Telefone</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {clients.map((u) => (
                  <TableRow key={u.id} className="hover:bg-slate-50/50">
                    <TableCell className="font-medium text-slate-800">{u.name || '-'}</TableCell>
                    <TableCell className="text-slate-500">{u.email}</TableCell>
                    <TableCell className="text-slate-500">{u.phone || '-'}</TableCell>
                    <TableCell className="text-slate-500">{u.tax_id || '-'}</TableCell>
                    <TableCell className="text-slate-500 max-w-xs truncate">
                      {u.description || '-'}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        {renderWhatsApp(u)}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEdit(u)}
                          className="h-8 w-8"
                        >
                          <Pencil size={14} className="text-slate-500" />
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
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit(u)}
                        className="h-8 w-8"
                      >
                        <Pencil size={14} className="text-slate-500" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      <UserFormDialog open={open} onOpenChange={setOpen} user={editUser} onSaved={load} />
      <WhatsAppMessageDialog open={waOpen} onOpenChange={setWaOpen} client={waClient} />
    </div>
  )
}
