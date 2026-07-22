import { useEffect, useState, useMemo } from 'react'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
import { DocumentPreviewDialog } from '@/components/documents/document-preview-dialog'
import {
  validateFile,
  getFileExtension,
  getFileUrl,
  downloadFile,
  isPreviewable,
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE,
} from '@/lib/document-utils'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { Search, Eye, Download, FileText, File, Trash2, Upload, AlertCircle } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import pb from '@/lib/pocketbase/client'

export default function Documentos() {
  const { user } = useAuth()
  const [docs, setDocs] = useState<any[]>([])
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', file: null as File | null, exp: '' })
  const [uploading, setUploading] = useState(false)
  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState('all')
  const [filterStart, setFilterStart] = useState('')
  const [filterEnd, setFilterEnd] = useState('')
  const [previewDoc, setPreviewDoc] = useState<{ id: string; file: string; name: string } | null>(
    null,
  )
  const [deleteDoc, setDeleteDoc] = useState<any | null>(null)

  const load = () => api.getDocuments().then(setDocs)
  useEffect(() => {
    load()
  }, [])
  useRealtime('documents', load)

  const filtered = useMemo(() => {
    return docs.filter((doc) => {
      if (search && !doc.name.toLowerCase().includes(search.toLowerCase())) return false
      if (filterType !== 'all') {
        const ext = getFileExtension(doc.name)
        if (filterType === 'pdf' && ext !== 'pdf') return false
        if (filterType === 'xml' && ext !== 'xml') return false
        if (filterType === 'csv' && ext !== 'csv') return false
      }
      if (filterStart && new Date(doc.created) < new Date(filterStart)) return false
      if (filterEnd && new Date(doc.created) > new Date(filterEnd + 'T23:59:59')) return false
      return true
    })
  }, [docs, search, filterType, filterStart, filterEnd])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.file) {
      toast.error('Selecione um arquivo para enviar.')
      return
    }
    const validation = validateFile(form.file)
    if (!validation.valid) {
      toast.error(validation.error || 'Arquivo inválido.')
      return
    }
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('name', form.name || form.file.name)
      fd.append('file', form.file)
      fd.append('type', 'Geral')
      fd.append('status', 'ativo')
      if (form.exp) fd.append('expiry_date', new Date(form.exp).toISOString())
      if (user) fd.append('client_id', user.id)
      await api.createDocument(fd)
      toast.success('Documento enviado com sucesso! A IA categorizará automaticamente.')
      setOpen(false)
      setForm({ name: '', file: null, exp: '' })
      load()
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
    setUploading(false)
  }

  const getStatusColor = (doc: any) => {
    if (!doc.expiry_date || doc.status !== 'ativo') return 'bg-slate-100 text-slate-800'
    const diff = (new Date(doc.expiry_date).getTime() - Date.now()) / (1000 * 3600 * 24)
    if (diff < 0) return 'bg-red-100 text-red-800'
    if (diff <= 15) return 'bg-yellow-100 text-yellow-800'
    return 'bg-green-100 text-green-800'
  }

  const handleDownload = async (doc: any) => {
    const fileName = typeof doc.file === 'string' ? doc.file : doc.file?.file || ''
    if (!fileName) {
      toast.error('Arquivo não encontrado.')
      return
    }
    try {
      await downloadFile(doc.id, fileName, doc.name)
    } catch {
      toast.error('Erro ao baixar arquivo.')
    }
  }

  const handleView = (doc: any) => {
    const fileName = typeof doc.file === 'string' ? doc.file : doc.file?.file || ''
    if (!fileName) {
      toast.error('Arquivo não encontrado.')
      return
    }
    if (isPreviewable(doc.name)) {
      setPreviewDoc({ id: doc.id, file: fileName, name: doc.name })
    } else {
      window.open(getFileUrl(doc.id, fileName), '_blank')
    }
  }

  const handleDelete = async () => {
    if (!deleteDoc) return
    try {
      await pb.collection('documents').delete(deleteDoc.id)
      toast.success('Documento excluído com sucesso.')
      setDeleteDoc(null)
      load()
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const getFileIcon = (name: string) => {
    const ext = getFileExtension(name)
    if (ext === 'pdf') return <FileText className="w-4 h-4 text-red-500" />
    if (ext === 'xml') return <File className="w-4 h-4 text-orange-500" />
    if (ext === 'csv') return <File className="w-4 h-4 text-green-500" />
    return <File className="w-4 h-4 text-slate-500" />
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-slate-800">Documentos</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="bg-teal-600 hover:bg-teal-700 shadow-sm">
              <Upload className="w-4 h-4 mr-1" /> Enviar
            </Button>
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
                  placeholder="Nome do documento"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <Label>Arquivo</Label>
                <Input
                  type="file"
                  required
                  accept=".pdf,.xml,.csv"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null
                    if (file) {
                      const v = validateFile(file)
                      if (!v.valid) {
                        toast.error(v.error)
                        e.target.value = ''
                        return
                      }
                    }
                    setForm({ ...form, file })
                  }}
                />
                <p className="text-xs text-slate-400 mt-1">
                  Formatos aceitos: {ALLOWED_EXTENSIONS.map((e) => e.toUpperCase()).join(', ')} ·
                  Máximo: {Math.round(MAX_FILE_SIZE / 1048576)}MB
                </p>
              </div>
              <div>
                <Label>Validade (opcional)</Label>
                <Input
                  type="date"
                  value={form.exp}
                  onChange={(e) => setForm({ ...form, exp: e.target.value })}
                />
              </div>
              <Button
                type="submit"
                className="w-full bg-teal-600 hover:bg-teal-700"
                disabled={uploading}
              >
                {uploading ? 'Enviando...' : 'Salvar'}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex-1 min-w-[200px]">
            <Label className="text-xs text-slate-500">Buscar por nome</Label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Buscar documento..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          <div>
            <Label className="text-xs text-slate-500">Formato</Label>
            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="pdf">PDF</SelectItem>
                <SelectItem value="xml">XML</SelectItem>
                <SelectItem value="csv">CSV</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-slate-500">De</Label>
            <Input
              type="date"
              value={filterStart}
              onChange={(e) => setFilterStart(e.target.value)}
              className="w-40"
            />
          </div>
          <div>
            <Label className="text-xs text-slate-500">Até</Label>
            <Input
              type="date"
              value={filterEnd}
              onChange={(e) => setFilterEnd(e.target.value)}
              className="w-40"
            />
          </div>
          {(search || filterType !== 'all' || filterStart || filterEnd) && (
            <Button
              variant="outline"
              onClick={() => {
                setSearch('')
                setFilterType('all')
                setFilterStart('')
                setFilterEnd('')
              }}
            >
              Limpar
            </Button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead>Cliente</TableHead>
              <TableHead>Nome</TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead>Formato</TableHead>
              <TableHead>Enviado em</TableHead>
              <TableHead>Validade</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-center">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((doc) => (
              <TableRow key={doc.id} className="hover:bg-slate-50/50">
                <TableCell className="font-medium text-slate-800">
                  {doc.expand?.client_id?.name || '-'}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2 font-medium text-slate-800">
                    {getFileIcon(doc.name)}
                    {doc.name}
                  </div>
                </TableCell>
                <TableCell className="text-slate-500">{doc.type}</TableCell>
                <TableCell className="text-slate-500 uppercase">
                  {getFileExtension(doc.name) || '-'}
                </TableCell>
                <TableCell className="text-slate-500">
                  {doc.created ? new Date(doc.created).toLocaleDateString('pt-BR') : '-'}
                </TableCell>
                <TableCell className="text-slate-500">
                  {doc.expiry_date ? new Date(doc.expiry_date).toLocaleDateString('pt-BR') : '-'}
                </TableCell>
                <TableCell>
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-semibold ${getStatusColor(doc)}`}
                  >
                    {doc.status}
                  </span>
                </TableCell>
                <TableCell>
                  <div className="flex justify-center gap-1">
                    {isPreviewable(doc.name) && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        onClick={() => handleView(doc)}
                        title="Visualizar"
                      >
                        <Eye className="w-4 h-4 text-slate-500" />
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => handleDownload(doc)}
                      title="Baixar"
                    >
                      <Download className="w-4 h-4 text-slate-500" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => setDeleteDoc(doc)}
                      title="Excluir"
                    >
                      <Trash2 className="w-4 h-4 text-red-500" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="text-center text-slate-400 py-8">
                  <div className="flex flex-col items-center gap-2">
                    <AlertCircle className="w-8 h-8 text-slate-300" />
                    Nenhum documento encontrado.
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <DocumentPreviewDialog
        open={!!previewDoc}
        onOpenChange={(v) => !v && setPreviewDoc(null)}
        docId={previewDoc?.id || null}
        fileName={previewDoc?.file || null}
        displayName={previewDoc?.name || ''}
      />

      <AlertDialog open={!!deleteDoc} onOpenChange={(v) => !v && setDeleteDoc(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-red-500" />
              Excluir Documento
            </AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza de que deseja excluir o documento{' '}
              <strong className="text-slate-700">{deleteDoc?.name}</strong>? Esta ação não pode ser
              desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
