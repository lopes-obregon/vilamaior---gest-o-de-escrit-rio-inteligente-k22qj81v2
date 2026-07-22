import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Download, ExternalLink } from 'lucide-react'
import { getFileUrl, downloadFile } from '@/lib/document-utils'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  docId: string | null
  fileName: string | null
  displayName: string
}

export function DocumentPreviewDialog({ open, onOpenChange, docId, fileName, displayName }: Props) {
  if (!docId || !fileName) return null

  const fileUrl = getFileUrl(docId, fileName)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="truncate pr-8">{displayName}</DialogTitle>
        </DialogHeader>
        <div className="flex gap-2 mb-3">
          <Button size="sm" variant="outline" asChild>
            <a href={fileUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="w-4 h-4 mr-1" /> Abrir em nova aba
            </a>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => downloadFile(docId, fileName, displayName)}
          >
            <Download className="w-4 h-4 mr-1" /> Baixar
          </Button>
        </div>
        <div className="flex-1 min-h-0 rounded-lg overflow-hidden border border-slate-200">
          <iframe src={fileUrl} className="w-full h-[70vh]" title={displayName} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
