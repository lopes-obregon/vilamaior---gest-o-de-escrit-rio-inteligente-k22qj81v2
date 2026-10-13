import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Download, ExternalLink, X, ZoomIn, ZoomOut, RotateCw } from 'lucide-react'

interface WhatsAppImageViewerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  src: string | null
  title?: string
  senderName?: string
  timeStr?: string
}

export function WhatsAppImageViewerDialog({
  open,
  onOpenChange,
  src,
  title = 'Imagem do WhatsApp',
  senderName,
  timeStr,
}: WhatsAppImageViewerDialogProps) {
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)

  const handleZoomIn = () => setZoom((prev) => Math.min(prev + 0.25, 3))
  const handleZoomOut = () => setZoom((prev) => Math.max(prev - 0.25, 0.5))
  const handleRotate = () => setRotation((prev) => (prev + 90) % 360)
  const handleReset = () => {
    setZoom(1)
    setRotation(0)
  }

  const handleDownload = () => {
    if (!src) return
    const a = document.createElement('a')
    a.href = src
    const cleanName = (title || 'whatsapp_imagem').replace(/[^a-zA-Z0-9_\-.]/g, '_').slice(0, 50)
    a.download = cleanName.includes('.') ? cleanName : `${cleanName}.jpg`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) handleReset()
        onOpenChange(v)
      }}
    >
      <DialogContent className="max-w-4xl max-h-[92vh] p-0 overflow-hidden bg-slate-950 text-white border-slate-800 shadow-2xl flex flex-col">
        {/* Barra superior de controles e contexto */}
        <DialogHeader className="p-3 bg-slate-900/90 border-b border-slate-800 flex flex-row items-center justify-between space-y-0 text-left">
          <div className="min-w-0 pr-3">
            <DialogTitle className="text-sm font-semibold text-slate-100 truncate flex items-center gap-2">
              <span>{title}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400 truncate">
              {senderName ? `Enviada por ${senderName}` : 'Mensagem de WhatsApp'}
              {timeStr ? ` às ${timeStr}` : ''}
            </DialogDescription>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleZoomOut}
              disabled={zoom <= 0.5}
              className="h-8 w-8 p-0 text-slate-300 hover:text-white hover:bg-slate-800"
              title="Diminuir zoom"
            >
              <ZoomOut className="w-4 h-4" />
            </Button>
            <span className="text-[11px] font-mono text-slate-400 w-10 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleZoomIn}
              disabled={zoom >= 3}
              className="h-8 w-8 p-0 text-slate-300 hover:text-white hover:bg-slate-800"
              title="Aumentar zoom"
            >
              <ZoomIn className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleRotate}
              className="h-8 w-8 p-0 text-slate-300 hover:text-white hover:bg-slate-800"
              title="Girar 90°"
            >
              <RotateCw className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleDownload}
              className="h-8 px-2.5 text-xs text-emerald-300 hover:text-emerald-200 hover:bg-emerald-950/60 font-semibold gap-1"
              title="Baixar imagem original no seu computador"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar</span>
            </Button>
            {src && (
              <a
                href={src}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center h-8 w-8 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                title="Abrir em nova aba"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 w-8 p-0 text-slate-400 hover:text-white hover:bg-slate-800 ml-1"
              title="Fechar"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </DialogHeader>

        {/* Área da Imagem ampliada */}
        <div className="flex-1 overflow-auto p-4 flex items-center justify-center min-h-[360px] max-h-[72vh] bg-black/50 select-none">
          {src ? (
            <img
              src={src}
              alt={title}
              style={{
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                transition: 'transform 0.15s ease-out',
              }}
              className="max-h-[68vh] max-w-full object-contain rounded shadow-lg"
            />
          ) : (
            <div className="text-center text-slate-500 text-xs py-12">Nenhuma imagem carregada</div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
