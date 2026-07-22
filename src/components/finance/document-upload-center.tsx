import { useEffect, useState, useRef, useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useRealtime } from '@/hooks/use-realtime'
import { useAuth } from '@/hooks/use-auth'
import pb from '@/lib/pocketbase/client'
import { toast } from 'sonner'
import { Upload, FileText, File, Trash2, Eye, Download, Search } from 'lucide-react'
import { DocumentDeleteDialog } from '@/components/finance/document-delete-dialog'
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

interface DocRecord {
  id: string
  name: string
  type: string
  created: string
  file: string | { file: string }
}

export function DocumentUploadCenter() {
  const { user } = useAuth()
  const [docs, setDocs] = useState<DocRecord[]>([])
  const [uploading, setUploading] = useState(false)
  const [deleteDoc, setDeleteDoc] = useState<DocRecord | null>(null)
  const [previewDoc, setPreviewDoc] = useState<DocRecord | null>(null)
  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState('all')
  const [uploadError, setUploadError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const load = async () => {
    try {
      const records = await pb.collection('documents').getFullList<DocRecord>({
        filter:
          'type = "Financeiro" || type = "Fatura" || type = "Recibo" || type = "Imposto" || type = "Extrato" || type = "Nota Fiscal" || type = "Contrato" || type = "Outros"',
        sort: '-created',
      })
      setDocs(records.slice(0, 20))
    } catch {
      setDocs([])
    }
  }

  useEffect(() => {
    load()
  }, [])
  useRealtime('documents', load)

  const filtered = useMemo(() => {
    return docs.filter((doc) => {
      if (search && !doc.name.toLowerCase().includes(search.toLowerCase())) return false
      if (filterType !== 'all') {
        const ext = getFileExtension(doc.name)
        if (filterType !== ext) return false
      }
      return true
    })
  }, [docs, search, filterType])

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    setUploadError('')
    for (const file of Array.from(files)) {
      const validation = validateFile(file)
      if (!validation.valid) {
        setUploadError(validation.error || 'Arquivo inválido.')
        toast.error(validation.error || 'Arquivo inválido.')
        if (inputRef.current) inputRef.current.value = ''
        return
      }
    }

    setUploading(true)
    let success = 0
    let failed = 0
    for (const file of Array.from(files)) {
      try {
        const fd = new FormData()
        fd.append('name', file.name)
        fd.append('file', file)
        fd.append('type', 'Financeiro')
        fd.append('status', 'ativo')
        if (user) fd.append('created_by', user.id)
        await pb.collection('documents').create(fd)
        success++
      } catch {
        failed++
      }
    }
    setUploading(false)
    if (inputRef.current) inputRef.current.value = ''
    if (success > 0) {
      toast.success(`${success} documento(s) enviado(s)${failed > 0 ? `, ${failed} falharam` : ''}`)
    } else {
      toast.error('Erro ao enviar documentos.')
    }
    load()
  }

  const getFileIcon = (name: string) => {
    const ext = getFileExtension(name)
    if (ext === 'pdf') return <FileText className="w-5 h-5 text-red-500" />
    if (ext === 'xml') return <File className="w-5 h-5 text-orange-500" />
    if (ext === 'csv') return <File className="w-5 h-5 text-green-500" />
    return <File className="w-5 h-5 text-slate-500" />
  }

  const handleDownload = async (doc: DocRecord) => {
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

  const handleView = (doc: DocRecord) => {
    const fileName = typeof doc.file === 'string' ? doc.file : doc.file?.file || ''
    if (!fileName) {
      toast.error('Arquivo não encontrado.')
      return
    }
    if (isPreviewable(doc.name)) {
      setPreviewDoc(doc)
    } else {
      handleDownload(doc)
    }
  }

  return (
    <Card className="shadow-sm border border-slate-200">
      <CardContent className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-800">Central de Documentos</h3>
          <Button
            size="sm"
            variant="outline"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
          >
            <Upload className="w-4 h-4 mr-1" />
            {uploading ? 'Enviando...' : 'Enviar'}
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.xml,.csv"
            multiple
            className="hidden"
            onChange={handleUpload}
          />
        </div>
        <p className="text-xs text-slate-400">
          Formatos aceitos: {ALLOWED_EXTENSIONS.map((e) => e.toUpperCase()).join(', ')} · Máx:{' '}
          {Math.round(MAX_FILE_SIZE / 1048576)}MB
        </p>

        {uploadError && (
          <div className="text-xs text-red-600 bg-red-50 rounded-lg p-2 flex items-center gap-2">
            <File className="w-3 h-3 flex-shrink-0" />
            {uploadError}
          </div>
        )}

        {docs.length > 0 && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Buscar..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-7 h-8 text-sm"
                />
              </div>
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger className="w-24 h-8 text-sm">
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

            {filtered.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 group"
              >
                {getFileIcon(doc.name)}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-700 truncate">{doc.name}</p>
                  <div className="flex items-center gap-2">
                    <p className="text-xs text-slate-400">
                      {new Date(doc.created).toLocaleDateString('pt-BR')}
                    </p>
                    {doc.type && doc.type !== 'Financeiro' && (
                      <span className="text-xs text-teal-600 font-medium">{doc.type}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-0.5">
                  {isPreviewable(doc.name) && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => handleView(doc)}
                      title="Visualizar"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-500" />
                    </Button>
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => handleDownload(doc)}
                    title="Baixar"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => setDeleteDoc(doc)}
                    title="Excluir"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-500" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {filtered.length === 0 && docs.length === 0 && (
          <p className="text-sm text-slate-400 text-center py-4">
            Nenhum documento financeiro enviado.
          </p>
        )}
        {filtered.length === 0 && docs.length > 0 && (
          <p className="text-sm text-slate-400 text-center py-4">Nenhum documento encontrado.</p>
        )}
      </CardContent>

      <DocumentDeleteDialog
        open={!!deleteDoc}
        onOpenChange={(v) => !v && setDeleteDoc(null)}
        docId={deleteDoc?.id ?? null}
        docName={deleteDoc?.name ?? ''}
        onDeleted={load}
      />
      <DocumentPreviewDialog
        open={!!previewDoc}
        onOpenChange={(v) => !v && setPreviewDoc(null)}
        docId={previewDoc?.id ?? null}
        fileName={
          previewDoc
            ? typeof previewDoc.file === 'string'
              ? previewDoc.file
              : previewDoc.file?.file || null
            : null
        }
        displayName={previewDoc?.name ?? ''}
      />
    </Card>
  )
}
