import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Download, Eye, RefreshCw, AlertCircle, FileText, Music, ExternalLink } from 'lucide-react'
import { formatBytes } from '@/lib/whatsapp-media-utils'

interface WhatsAppMediaAttachmentBubbleProps {
  mediaType: 'image' | 'document' | 'audio' | 'voice' | 'video'
  mediaUrl: string | null
  mediaName?: string
  mediaSize?: number
  caption?: string
  isInbound: boolean
  isAiReply?: boolean
  messageId: string
  onOpenViewer?: (src: string, title?: string) => void
  onRequestFetchMedia?: (messageId: string) => Promise<string | null>
}

export function WhatsAppMediaAttachmentBubble({
  mediaType,
  mediaUrl,
  mediaName,
  mediaSize,
  caption,
  isInbound,
  isAiReply,
  messageId,
  onOpenViewer,
  onRequestFetchMedia,
}: WhatsAppMediaAttachmentBubbleProps) {
  const [currentUrl, setCurrentUrl] = useState<string | null>(mediaUrl)
  const [fetching, setFetching] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [imgError, setImgError] = useState(false)

  const activeUrl = currentUrl || mediaUrl

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!activeUrl) return
    const a = document.createElement('a')
    a.href = activeUrl
    const fallbackExt = mediaType === 'image' ? 'jpg' : mediaType === 'document' ? 'pdf' : 'ogg'
    const name = mediaName || `whatsapp_${mediaType}_${messageId.slice(-6)}.${fallbackExt}`
    a.download = name
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  const handleRetryFetch = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    if (!onRequestFetchMedia) return
    setFetching(true)
    setFetchError(null)
    setImgError(false)
    try {
      const recovered = await onRequestFetchMedia(messageId)
      if (recovered) {
        setCurrentUrl(recovered)
      } else {
        setFetchError('Mídia indisponível ou expirada na Evolution API.')
      }
    } catch (err: any) {
      setFetchError(err?.message || 'Falha ao buscar mídia nos servidores.')
    } finally {
      setFetching(false)
    }
  }

  // CASO 1: IMAGEM
  if (mediaType === 'image') {
    // Se temos URL e a imagem não deu erro ao carregar
    if (activeUrl && !imgError) {
      return (
        <div className="space-y-1.5 select-none">
          <div className="group relative overflow-hidden rounded-lg max-w-[280px] sm:max-w-xs border border-black/10 shadow-xs bg-black/5">
            {/* Miniatura clicável para ampliar */}
            <button
              type="button"
              onClick={() =>
                onOpenViewer &&
                onOpenViewer(activeUrl, mediaName || caption || 'Imagem do WhatsApp')
              }
              className="block w-full text-left focus:outline-none"
              title="Clique para ampliar a imagem"
            >
              <img
                src={activeUrl}
                alt={mediaName || caption || 'Imagem recebida'}
                onError={() => setImgError(true)}
                className="max-h-64 w-full object-cover rounded-lg transition-transform duration-200 group-hover:scale-105"
                loading="lazy"
              />
            </button>

            {/* Overlay com botão de Ampliar e botão de Baixar */}
            <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-center justify-between text-white opacity-95 group-hover:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={() =>
                  onOpenViewer &&
                  onOpenViewer(activeUrl, mediaName || caption || 'Imagem do WhatsApp')
                }
                className="flex items-center gap-1 text-[11px] font-medium bg-black/50 hover:bg-black/80 px-2 py-0.5 rounded backdrop-blur-xs transition-colors"
                title="Ampliar visualização"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Ampliar</span>
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="flex items-center gap-1 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-0.5 rounded shadow-xs transition-colors"
                title="Baixar imagem no seu computador"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar</span>
              </button>
            </div>
          </div>

          {/* Legenda quando existente */}
          {caption && (
            <p className="text-[11px] whitespace-pre-wrap font-sans text-inherit leading-snug">
              {caption}
            </p>
          )}
        </div>
      )
    }

    // Se NÃO temos URL ou deu erro na imagem (mídia pendente ou expirada na Evolution)
    return (
      <div className="space-y-1.5">
        <div
          className={`flex flex-col gap-2 p-3 rounded-lg border text-xs max-w-xs ${
            isInbound
              ? 'bg-amber-50/80 border-amber-200 text-amber-900'
              : 'bg-blue-950/70 border-blue-800 text-blue-50'
          }`}
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-[11px]">
                {fetchError ? 'Imagem indisponível' : 'Imagem não carregada'}
              </p>
              <p className="text-[10px] text-amber-700/90 leading-tight mt-0.5">
                {fetchError || 'Os bytes da imagem ainda não foram baixados da Evolution API.'}
              </p>
            </div>
          </div>

          {onRequestFetchMedia && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRetryFetch}
              disabled={fetching}
              className="h-7 text-xs gap-1.5 bg-white hover:bg-amber-100 border-amber-300 text-amber-900 w-full font-medium"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${fetching ? 'animate-spin' : ''}`} />
              <span>{fetching ? 'Buscando imagem...' : 'Tentar novamente'}</span>
            </Button>
          )}
        </div>

        {caption && (
          <p className="text-[11px] whitespace-pre-wrap font-sans text-inherit leading-snug">
            {caption}
          </p>
        )}
      </div>
    )
  }

  // CASO 2: DOCUMENTO (PDF, DOCX, XLS, ETC)
  if (mediaType === 'document') {
    const docName = mediaName || caption || 'Documento recebido'
    const docExt = (docName.split('.').pop() || 'doc').toUpperCase()

    return (
      <div className="space-y-1">
        <div
          className={`flex items-center gap-2.5 p-2 rounded-lg text-xs font-medium border transition-colors ${
            isInbound
              ? 'bg-slate-50 hover:bg-slate-100/90 border-slate-200 text-slate-800'
              : isAiReply
                ? 'bg-teal-800/80 hover:bg-teal-800 border-teal-600 text-teal-50'
                : 'bg-blue-950/70 hover:bg-blue-950/90 border-blue-800 text-blue-50'
          }`}
        >
          <div
            className={`p-1.5 rounded-md ${
              isInbound ? 'bg-blue-100 text-blue-700' : 'bg-white/20 text-white'
            }`}
          >
            <FileText className="w-4 h-4 shrink-0" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-[11px]">{docName}</p>
            <div className="flex items-center gap-1.5 text-[9px] opacity-75">
              <span className="uppercase font-mono font-bold tracking-wider">{docExt}</span>
              {mediaSize ? (
                <>
                  <span>•</span>
                  <span>{formatBytes(mediaSize)}</span>
                </>
              ) : null}
            </div>
          </div>

          {activeUrl ? (
            <button
              type="button"
              onClick={handleDownload}
              className={`flex items-center gap-1 p-1 px-2 rounded-md font-medium text-[11px] transition-colors ${
                isInbound
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
              title="Baixar arquivo no computador"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar</span>
            </button>
          ) : (
            onRequestFetchMedia && (
              <button
                type="button"
                onClick={handleRetryFetch}
                disabled={fetching}
                className="p-1 px-2 rounded-md font-medium text-[11px] bg-slate-200 hover:bg-slate-300 text-slate-800 flex items-center gap-1"
                title="Tentar baixar arquivo"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fetching ? 'animate-spin' : ''}`} />
                <span>{fetching ? 'Carregando...' : 'Obter'}</span>
              </button>
            )
          )}
        </div>

        {caption && caption !== docName && (
          <p className="text-[11px] whitespace-pre-wrap font-sans pt-0.5 text-inherit leading-snug">
            {caption}
          </p>
        )}
      </div>
    )
  }

  // CASO 3: ÁUDIO / MENSAGEM DE VOZ
  return (
    <div className="space-y-1">
      <div
        className={`flex items-center justify-between gap-2 p-1.5 rounded-lg border text-xs ${
          isInbound
            ? 'bg-slate-50 border-slate-200 text-slate-800'
            : 'bg-blue-950/70 border-blue-800 text-blue-50'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Music className="w-4 h-4 text-emerald-500 shrink-0" />
          <span className="text-[11px] truncate font-medium">{mediaName || 'Áudio / Voz'}</span>
        </div>

        {activeUrl ? (
          <button
            type="button"
            onClick={handleDownload}
            className={`flex items-center gap-1 p-1 px-2 rounded text-[11px] font-medium ${
              isInbound
                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                : 'bg-white/20 hover:bg-white/30 text-white'
            }`}
            title="Baixar áudio"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar</span>
          </button>
        ) : (
          onRequestFetchMedia && (
            <button
              type="button"
              onClick={handleRetryFetch}
              disabled={fetching}
              className="p-1 px-2 rounded text-[11px] bg-slate-200 hover:bg-slate-300 text-slate-800 flex items-center gap-1"
            >
              <RefreshCw className={`w-3 h-3 ${fetching ? 'animate-spin' : ''}`} />
              <span>{fetching ? 'Buscando...' : 'Recuperar'}</span>
            </button>
          )
        )}
      </div>

      {caption && (
        <p className="text-[11px] whitespace-pre-wrap font-sans text-inherit leading-snug">
          {caption}
        </p>
      )}
    </div>
  )
}
