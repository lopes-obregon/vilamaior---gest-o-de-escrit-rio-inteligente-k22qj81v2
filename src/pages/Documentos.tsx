import { useEffect, useState } from 'react'
import { api } from '@/services/api'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/use-auth'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useRealtime } from '@/hooks/use-realtime'

export default function Documentos() {
  const { user } = useAuth()
  const [docs, setDocs] = useState<any[]>([])
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', file: null as File | null, exp: '' })

  const load = () => api.getDocuments().then(setDocs)
  useEffect(() => {
    load()
  }, [])
  useRealtime('documents', load)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.file) return
    try {
      const fd = new FormData()
      fd.append('name', form.name)
      fd.append('file', form.file)
      fd.append('type', 'Geral')
      fd.append('status', 'ativo')
      if (form.exp) fd.append('expiry_date', new Date(form.exp).toISOString())
      if (user) fd.append('client_id', user.id)
      await api.createDocument(fd)
      toast.success('Enviado com sucesso')
      setOpen(false)
      load()
    } catch {
      toast.error('Erro no upload')
    }
  }

  const getStatusColor = (doc: any) => {
    if (!doc.expiry_date || doc.status !== 'ativo') return 'bg-slate-100 text-slate-800'
    const diff = (new Date(doc.expiry_date).getTime() - Date.now()) / (1000 * 3600 * 24)
    if (diff < 0) return 'bg-red-100 text-red-800'
    if (diff <= 15) return 'bg-yellow-100 text-yellow-800'
    return 'bg-green-100 text-green-800'
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-slate-800">Documentos</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="bg-teal-600 hover:bg-teal-700 shadow-sm">+ Enviar</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Novo Documento</DialogTitle>
            </DialogHeader>
            <form onSubmit={save} className="space-y-4">
              <div>
                <Label>Nome</Label>
                <Input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <Label>Arquivo</Label>
                <Input
                  type="file"
                  required
                  onChange={(e) => setForm({ ...form, file: e.target.files?.[0] || null })}
                />
              </div>
              <div>
                <Label>Validade (opcional)</Label>
                <Input
                  type="date"
                  value={form.exp}
                  onChange={(e) => setForm({ ...form, exp: e.target.value })}
                />
              </div>
              <Button type="submit" className="w-full bg-blue-900">
                Salvar
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHeader>Cliente</TableHeader>
              <TableHead>Nome</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Validade</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {docs.map((doc) => (
              <TableRow key={doc.id} className="hover:bg-slate-50/50">
                <TableCell className="font-medium text-slate-800">
                  {doc.expand?.client_id?.name || '-'}
                </TableCell>
                <TableCell className="font-medium text-slate-800">{doc.name}</TableCell>
                <TableCell className="text-slate-500">{doc.type}</TableCell>
                <TableCell className="text-slate-500">
                  {doc.expiry_date ? new Date(doc.expiry_date).toLocaleDateString() : '-'}
                </TableCell>
                <TableCell>
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-semibold ${getStatusColor(doc)}`}
                  >
                    {doc.status}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
