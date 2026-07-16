import { useEffect, useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useRealtime } from '@/hooks/use-realtime'
import { useAuth } from '@/hooks/use-auth'
import pb from '@/lib/pocketbase/client'
import { toast } from 'sonner'
import { Upload, FileText, File, Trash2 } from 'lucide-react'
import { DocumentDeleteDialog } from '@/components/finance/document-delete-dialog'

interface DocRecord {
  id: string
  name: string
  type: string
  created: string
}

export function DocumentUploadCenter() {
  const { user } = useAuth()
  const [docs, setDocs] = useState<DocRecord[]>([])
  const [uploading, setUploading] = useState(false)
  const [deleteDoc, setDeleteDoc] = useState<DocRecord | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const load = async () => {
    try {
      const records = await pb.collection('documents').getFullList<DocRecord>({
        filter: 'type = "Financeiro"',
        sort: '-created',
      })
      setDocs(records.slice(0, 10))
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    load()
  }, [])
  useRealtime('documents', load)

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    setUploading(true)
    let success = 0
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
        /* ignore individual failures */
      }
    }
    setUploading(false)
    if (inputRef.current) inputRef.current.value = ''
    if (success > 0) {
      toast.success(`${success} documento(s) enviado(s)`)
    } else {
      toast.error('Erro ao enviar documentos')
    }
    load()
  }

  const getFileIcon = (name: string) => {
    if (name.toLowerCase().endsWith('.pdf')) return <FileText className="w-5 h-5 text-red-500" />
    return <File className="w-5 h-5 text-slate-500" />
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
            accept=".csv,.xml,.pdf"
            multiple
            className="hidden"
            onChange={handleUpload}
          />
        </div>
        <p className="text-xs text-slate-400">Formatos aceitos: CSV, XML, PDF</p>
        {docs.length > 0 && (
          <div className="space-y-2">
            {docs.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 group"
              >
                {getFileIcon(doc.name)}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-700 truncate">{doc.name}</p>
                  <p className="text-xs text-slate-400">
                    {new Date(doc.created).toLocaleDateString('pt-BR')}
                  </p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={() => setDeleteDoc(doc)}
                >
                  <Trash2 className="w-4 h-4 text-red-500" />
                </Button>
              </div>
            ))}
          </div>
        )}
        {docs.length === 0 && (
          <p className="text-sm text-slate-400 text-center py-4">
            Nenhum documento financeiro enviado.
          </p>
        )}
      </CardContent>

      <DocumentDeleteDialog
        open={!!deleteDoc}
        onOpenChange={(v) => !v && setDeleteDoc(null)}
        docId={deleteDoc?.id ?? null}
        docName={deleteDoc?.name ?? ''}
        onDeleted={load}
      />
    </Card>
  )
}
