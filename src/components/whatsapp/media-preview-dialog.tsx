import React, { useState } from 'react'
import {
  X,
  FileText,
  Image as ImageIcon,
  Video,
  Music,
  Send,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { WhatsAppMediaValidationResult, formatBytes } from '@/lib/whatsapp-media-utils'

interface MediaPreviewDialogProps {
  validation: WhatsAppMediaValidationResult
  previewUrl: string | null
  sending: boolean
  onConfirmSend: (caption: string) => void
  onCancel: () => void
}

export const MediaPreviewDialog: React.FC<MediaPreviewDialogProps> = ({
  validation,
  previewUrl,
  sending,
  onConfirmSend,
  onCancel,
}) => {
  const [caption, setCaption] = useState('')

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault()
    onConfirmSend(caption.trim())
  }

  const { mediaType, fileName, sizeBytes, extension } = validation

  return (
    <div className="p-3 bg-slate-50 border border-emerald-300 rounded-xl space-y-3 animate-in fade-in duration-200">
      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span className="text-xs font-bold text-slate-800">Revisão de anexo antes do envio</span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onCancel}
          disabled={sending}
          className="h-6 w-6 p-0 text-slate-400 hover:text-slate-700"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-3">
        {/* Prévia visual */}
        <div className="w-full sm:w-28 h-24 bg-white border border-slate-200 rounded-lg flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
          {mediaType === 'image' && previewUrl ? (
            <img src={previewUrl} alt={fileName} className="w-full h-full object-cover" />
          ) : mediaType === 'video' ? (
            <div className="flex flex-col items-center justify-center text-purple-600 p-2 text-center">
              <Video className="w-8 h-8 mb-1" />
              <span className="text-[10px] font-mono uppercase">{extension}</span>
            </div>
          ) : mediaType === 'audio' || mediaType === 'voice' ? (
            <div className="flex flex-col items-center justify-center text-emerald-600 p-2 text-center">
              <Music className="w-8 h-8 mb-1" />
              <span className="text-[10px] font-mono uppercase">{extension}</span>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center text-blue-600 p-2 text-center">
              <FileText className="w-8 h-8 mb-1" />
              <span className="text-[10px] font-mono uppercase">{extension}</span>
            </div>
          )}
        </div>

        {/* Informações do arquivo */}
        <div className="flex-1 min-w-0 space-y-1 w-full text-left">
          <p className="text-xs font-semibold text-slate-900 truncate" title={fileName}>
            {fileName}
          </p>
          <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
            <span className="px-1.5 py-0.5 rounded-md bg-slate-200 text-slate-800 font-mono uppercase font-bold text-[10px]">
              {extension}
            </span>
            <span>•</span>
            <span>{formatBytes(sizeBytes)}</span>
            <span>•</span>
            <span className="capitalize font-medium text-emerald-700">
              {mediaType === 'document'
                ? 'Documento'
                : mediaType === 'image'
                  ? 'Imagem'
                  : mediaType === 'video'
                    ? 'Vídeo'
                    : 'Áudio'}
            </span>
          </div>

          <p className="text-[10px] text-slate-400">O envio é sempre manual após sua revisão.</p>
        </div>
      </div>

      {/* Campo de legenda/caption opcional */}
      <form onSubmit={handleSend} className="space-y-2 pt-1">
        <Input
          placeholder="Adicionar legenda ao anexo (opcional)..."
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          className="text-xs h-8 bg-white border-slate-300"
          disabled={sending}
        />

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCancel}
            disabled={sending}
            className="text-xs h-7 px-3 border-slate-300"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={sending}
            className="text-xs h-7 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
          >
            {sending ? (
              <RefreshCw className="w-3 h-3 animate-spin" />
            ) : (
              <Send className="w-3 h-3" />
            )}
            <span>{sending ? 'Enviando anexo...' : 'Confirmar e Enviar'}</span>
          </Button>
        </div>
      </form>
    </div>
  )
}
