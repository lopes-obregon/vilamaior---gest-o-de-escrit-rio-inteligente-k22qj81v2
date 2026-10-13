import React, { useState, useRef, useEffect, useCallback } from 'react'
import { Mic, Square, Trash2, Send, AlertCircle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface AudioRecorderBarProps {
  onAudioReady: (audioBlob: Blob, durationSec: number) => void
  onCancel: () => void
  sending?: boolean
  disabled?: boolean
}

export const AudioRecorderBar: React.FC<AudioRecorderBarProps> = ({
  onAudioReady,
  onCancel,
  sending = false,
  disabled = false,
}) => {
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [micError, setMicError] = useState<string | null>(null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const cleanupStream = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      cleanupStream()
    }
  }, [cleanupStream])

  // Iniciar gravação do microfone
  const startRecording = useCallback(async () => {
    setMicError(null)
    setSeconds(0)
    audioChunksRef.current = []

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setMicError('Seu navegador não possui suporte para gravação de áudio.')
        return
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      streamRef.current = stream

      // Escolher melhor mimeType suportado pelo browser:
      // WhatsApp prefere OGG com Opus ou webm com Opus ou mp4
      let mimeType = ''
      const preferredTypes = [
        'audio/ogg;codecs=opus',
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/aac',
      ]

      for (const t of preferredTypes) {
        if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) {
          mimeType = t
          break
        }
      }

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)

      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      recorder.start(100) // coletar chunks a cada 100ms
      setRecording(true)

      // Iniciar contador
      timerRef.current = setInterval(() => {
        setSeconds((prev) => prev + 1)
      }, 1000)
    } catch (err: any) {
      console.error('[AudioRecorderBar] Erro ao acessar microfone:', err)
      cleanupStream()
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setMicError(
          'Permissão de microfone negada. Clique no ícone de cadeado na barra de endereços para permitir o acesso ao microfone.',
        )
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setMicError('Nenhum microfone encontrado neste dispositivo.')
      } else {
        setMicError(`Erro ao iniciar microfone: ${err.message || 'Falha de gravação'}`)
      }
    }
  }, [cleanupStream])

  // Iniciar automaticamente ao montar o componente
  useEffect(() => {
    startRecording()
  }, [startRecording])

  // Parar gravação e entregar blob
  const handleFinishAndSend = () => {
    const recorder = mediaRecorderRef.current
    if (!recorder || recorder.state === 'inactive') return

    const currentDuration = seconds

    recorder.onstop = () => {
      const mime = recorder.mimeType || 'audio/webm'
      const audioBlob = new Blob(audioChunksRef.current, { type: mime })
      cleanupStream()
      setRecording(false)
      onAudioReady(audioBlob, currentDuration)
    }

    try {
      recorder.stop()
    } catch (err) {
      console.warn('Erro ao parar gravador:', err)
      cleanupStream()
    }
  }

  const handleCancelRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop()
      } catch {
        /* intentionally ignored */
      }
    }
    cleanupStream()
    setRecording(false)
    onCancel()
  }

  const formatSeconds = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60)
    const secs = totalSec % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  if (micError) {
    return (
      <div className="flex items-center justify-between gap-2 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{micError}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={startRecording}
            className="h-7 text-xs border-rose-300 hover:bg-rose-100"
          >
            <RefreshCw className="w-3 h-3 mr-1" />
            Tentar de novo
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            className="h-7 text-xs text-rose-700 hover:bg-rose-100"
          >
            Cancelar
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-center justify-between gap-3 p-2.5 bg-emerald-50/90 border border-emerald-300 rounded-xl text-emerald-950 animate-in fade-in duration-200">
      {/* Indicador de gravação piscando */}
      <div className="flex items-center gap-2.5">
        <span className="relative flex h-3 w-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-600" />
        </span>
        <div className="flex items-center gap-2">
          <Mic className="w-4 h-4 text-emerald-700 animate-pulse" />
          <span className="text-xs font-semibold text-emerald-900">
            Gravando mensagem de voz...
          </span>
          <span className="font-mono font-bold text-xs bg-emerald-200/80 text-emerald-900 px-2 py-0.5 rounded-md">
            {formatSeconds(seconds)}
          </span>
        </div>
      </div>

      {/* Botões de controle */}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleCancelRecording}
          disabled={sending || disabled}
          className="h-7 px-2.5 text-xs text-slate-600 hover:text-rose-700 hover:bg-rose-50 gap-1"
          title="Descartar gravação"
        >
          <Trash2 className="w-3.5 h-3.5 text-rose-500" />
          <span className="hidden sm:inline">Descartar</span>
        </Button>

        <Button
          type="button"
          size="sm"
          onClick={handleFinishAndSend}
          disabled={sending || disabled || seconds === 0}
          className="h-8 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shadow-xs"
          title="Concluir gravação e enviar"
        >
          {sending ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          <span>{sending ? 'Enviando...' : 'Enviar Áudio'}</span>
        </Button>
      </div>
    </div>
  )
}
