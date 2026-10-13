import React, { useState, useRef, useEffect } from 'react'
import { Play, Pause, RotateCcw, Volume2 } from 'lucide-react'

interface WhatsAppAudioPlayerProps {
  src?: string | null
  title?: string
  className?: string
  variant?: 'inbound' | 'outbound'
}

export const WhatsAppAudioPlayer: React.FC<WhatsAppAudioPlayerProps> = ({
  src,
  title = 'Mensagem de voz',
  className = '',
  variant = 'inbound',
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [hasError, setHasError] = useState(false)

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime)
    }

    const handleLoadedMetadata = () => {
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        setDuration(audio.duration)
      }
      setHasError(false)
    }

    const handleEnded = () => {
      setIsPlaying(false)
      setCurrentTime(0)
    }

    const handleError = () => {
      setHasError(true)
      setIsPlaying(false)
    }

    audio.addEventListener('timeupdate', handleTimeUpdate)
    audio.addEventListener('loadedmetadata', handleLoadedMetadata)
    audio.addEventListener('ended', handleEnded)
    audio.addEventListener('error', handleError)

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate)
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata)
      audio.removeEventListener('ended', handleEnded)
      audio.removeEventListener('error', handleError)
    }
  }, [src])

  const togglePlay = () => {
    const audio = audioRef.current
    if (!audio || !src) return

    if (isPlaying) {
      audio.pause()
      setIsPlaying(false)
    } else {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch((err) => {
          console.warn('[WhatsAppAudioPlayer] Erro ao reproduzir:', err)
          setHasError(true)
        })
    }
  }

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current
    if (!audio) return
    const newTime = Number(e.target.value)
    audio.currentTime = newTime
    setCurrentTime(newTime)
  }

  const formatTime = (secs: number) => {
    if (isNaN(secs) || !isFinite(secs) || secs < 0) return '0:00'
    const minutes = Math.floor(secs / 60)
    const seconds = Math.floor(secs % 60)
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
  }

  const isInbound = variant === 'inbound'
  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0

  if (!src) {
    return (
      <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-100 text-slate-500 text-xs">
        <Volume2 className="w-4 h-4" />
        <span className="italic">Áudio indisponível para reprodução</span>
      </div>
    )
  }

  return (
    <div
      className={`flex items-center gap-2.5 p-2 rounded-xl text-xs select-none transition-colors max-w-xs sm:max-w-sm ${
        isInbound
          ? 'bg-slate-100/90 text-slate-800 border border-slate-200'
          : 'bg-emerald-900/40 text-emerald-50 border border-emerald-500/30'
      } ${className}`}
    >
      <audio ref={audioRef} src={src} preload="metadata" />

      {/* Botão Play / Pause */}
      <button
        type="button"
        onClick={togglePlay}
        disabled={hasError}
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-xs transition-transform active:scale-95 ${
          hasError
            ? 'bg-rose-100 text-rose-500 cursor-not-allowed'
            : isInbound
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : 'bg-emerald-400 hover:bg-emerald-300 text-emerald-950 font-bold'
        }`}
        title={isPlaying ? 'Pausar áudio' : 'Reproduzir áudio'}
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>

      {/* Barra de Progresso + Ondas sonoras */}
      <div className="flex-1 min-w-[130px] flex flex-col justify-center gap-1">
        <div className="flex items-center justify-between text-[10px] font-mono leading-none">
          <span
            className={
              isInbound ? 'text-slate-600 font-semibold' : 'text-emerald-100 font-semibold'
            }
          >
            {formatTime(currentTime)}
          </span>
          <span className={isInbound ? 'text-slate-400' : 'text-emerald-200/70'}>
            {duration > 0 ? formatTime(duration) : title}
          </span>
        </div>

        {/* Input slider customizado */}
        <div className="relative flex items-center h-2">
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={currentTime}
            onChange={handleSeek}
            disabled={hasError || duration === 0}
            className={`w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-emerald-500 ${
              isInbound ? 'bg-slate-300' : 'bg-emerald-950/60'
            }`}
            style={{
              backgroundSize: `${progressPercent}% 100%`,
            }}
          />
        </div>
      </div>

      {/* Botão reiniciar se áudio chegou ao fim */}
      {currentTime > 0 && (
        <button
          type="button"
          onClick={() => {
            if (audioRef.current) {
              audioRef.current.currentTime = 0
              setCurrentTime(0)
            }
          }}
          className={`p-1 rounded-md opacity-60 hover:opacity-100 transition-opacity ${
            isInbound
              ? 'text-slate-600 hover:bg-slate-200'
              : 'text-emerald-200 hover:bg-emerald-800/40'
          }`}
          title="Reiniciar áudio"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}
