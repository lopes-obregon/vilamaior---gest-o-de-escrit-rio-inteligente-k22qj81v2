import { useState, useRef, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CalendarCheck,
  Wallet,
  FileText,
  Users,
  Bot,
  ChevronUp,
  ChevronDown,
  MousePointerClick,
  Keyboard,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { formatBRL, type VistaMetrics } from '@/services/vista-metrics'

/**
 * Pilha 3D da Vista Explodida — CSS 3D transforms padrão (preserve-3d),
 * SEM WebGL, SEM canvas drawable, SEM API experimental. O "desmontar" das
 * camadas é controlado por arraste do mouse/toque E por teclado
 * (setas ↑/↓), com fallback estático em prefers-reduced-motion.
 */

export interface VistaLayer {
  id: string
  nome: string
  modulo: string
  rota: string
  cor: string
  icon: React.ComponentType<{ className?: string }>
  metricLabel: string
  metricValue: string
  metricUnit: string
  metricKey?: keyof VistaMetrics
}

const LAYERS: VistaLayer[] = [
  {
    id: 'ovila',
    nome: 'Ô Vila — IA',
    modulo: 'Assistente',
    rota: '/assistente',
    cor: 'from-violet-600 to-indigo-700',
    icon: Bot,
    metricLabel: 'agente ativo',
    metricValue: '2',
    metricUnit: 'agentes nativos',
  },
  {
    id: 'clientes',
    nome: 'Clientes',
    modulo: 'Cadastros & Usuários',
    rota: '/usuarios',
    cor: 'from-cyan-600 to-blue-700',
    icon: Users,
    metricLabel: 'tarefas abertas',
    metricValue: '—',
    metricUnit: 'tarefas',
    metricKey: 'tarefasAbertas',
  },
  {
    id: 'documentos',
    nome: 'Documentos',
    modulo: 'Documentos & Vencimentos',
    rota: '/documentos',
    cor: 'from-amber-500 to-orange-600',
    icon: FileText,
    metricLabel: 'vencendo',
    metricValue: '—',
    metricUnit: 'docs',
    metricKey: 'documentosVencendo',
  },
  {
    id: 'financeiro',
    nome: 'Financeiro & Contratos',
    modulo: 'Faturas, Cobranças, Contratos',
    rota: '/financeiro',
    cor: 'from-emerald-600 to-teal-700',
    icon: Wallet,
    metricLabel: 'faturas pendentes',
    metricValue: '—',
    metricUnit: 'faturas',
    metricKey: 'faturasPendentes',
  },
  {
    id: 'agenda',
    nome: 'Agenda & Compromissos',
    modulo: 'Agenda do dia',
    rota: '/agenda',
    cor: 'from-sky-600 to-cyan-700',
    icon: CalendarCheck,
    metricLabel: 'compromissos hoje',
    metricValue: '—',
    metricUnit: 'hoje',
    metricKey: 'compromissosHoje',
  },
]

interface Props {
  metrics: VistaMetrics | null
  /** Progresso da rotina: camadas com etapas feitas ganham selo. */
  camadasComEtapaFeita?: Set<string>
}

export function VistaExplodedStack({ metrics, camadasComEtapaFeita }: Props) {
  const navigate = useNavigate()
  const [explode, setExplode] = useState(0)
  const [dragging, setDragging] = useState(false)
  const dragStartRef = useRef(0)
  const stackRef = useRef<HTMLDivElement>(null)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(mq.matches)
    const listener = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    mq.addEventListener('change', listener)
    return () => mq.removeEventListener('change', listener)
  }, [])

  const MAX_EXPLODE = 100

  const setExplodeSafe = useCallback(
    (v: number) => setExplode(Math.max(0, Math.min(MAX_EXPLODE, v))),
    [],
  )

  useEffect(() => {
    if (reducedMotion) return
    // Entra desmontando suavemente uma vez.
    const t = setTimeout(() => setExplode(70), 300)
    return () => clearTimeout(t)
  }, [reducedMotion])

  const onPointerDown = (e: React.PointerEvent) => {
    if (reducedMotion) return
    setDragging(true)
    dragStartRef.current = e.clientY - explode
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging || reducedMotion) return
    setExplodeSafe(e.clientY - dragStartRef.current)
  }
  const onPointerUp = () => setDragging(false)

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (reducedMotion) return
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault()
      setExplodeSafe(explode + 12)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault()
      setExplodeSafe(explode - 12)
    }
  }

  const metricOf = (layer: VistaLayer): string => {
    if (!metrics) return '…'
    const key = layer.metricKey
    if (!key) return layer.metricValue
    const v = metrics[key]
    if (v === null || v === undefined) return '—'
    return String(v)
  }

  const detailOf = (layer: VistaLayer): string => {
    if (!metrics) return 'carregando…'
    switch (layer.id) {
      case 'financeiro': {
        const v =
          metrics.faturasVencidas !== null
            ? `${metrics.faturasVencidas} vencida(s) · ${formatBRL(metrics.faturasVencidasValor)}`
            : 'consultando…'
        return `Pendências: ${formatBRL(metrics.faturasPendentesValor)} · ${v}`
      }
      case 'agenda':
        return 'compromissos de hoje na agenda'
      case 'documentos':
        return 'documentos com vencimento futuro'
      case 'clientes':
        return 'tarefas em aberto no quadro'
      case 'ovila':
        return 'Atendimento + Operacional (gate de ação ativo)'
      default:
        return ''
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 select-none">
      <div
        ref={stackRef}
        role="group"
        aria-label="Vista explodida do escritório — pilha de módulos. Use as setas para desmontar e Enter para abrir a camada focada."
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={cn(
          'relative w-full max-w-xl h-[380px] outline-none rounded-2xl',
          'focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2',
          dragging ? 'cursor-grabbing' : 'cursor-grab',
          reducedMotion && 'cursor-default',
        )}
        style={{ perspective: '1100px', touchAction: 'none' }}
      >
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {LAYERS.map((layer, i) => {
            const Icon = layer.icon
            // Cada camada sobe/explode proporcional ao valor + índice.
            const lift = reducedMotion ? 0 : (explode / 100) * (i * 46 + 10)
            const rot = reducedMotion ? 0 : (explode / 100) * (i % 2 === 0 ? 1.6 : -1.6)
            return (
              <button
                key={layer.id}
                type="button"
                onClick={() => navigate(layer.rota)}
                aria-label={`Abrir módulo ${layer.nome} (${detailOf(layer)})`}
                className={cn(
                  'absolute w-[86%] max-w-md rounded-2xl p-4 text-left text-white shadow-xl',
                  'bg-gradient-to-br transition-shadow',
                  layer.cor,
                  'hover:brightness-110 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-900',
                  'motion-safe:transition-transform motion-safe:duration-500 motion-reduce:transition-none',
                )}
                style={{
                  transform: `translateZ(${lift}px) rotateX(${rot}deg) translateY(${(LAYERS.length - 1 - i) * 12}px)`,
                  zIndex: 10 + i,
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="p-2 rounded-xl bg-white/20 shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate">{layer.nome}</p>
                      <p className="text-[11px] text-white/80 truncate">{layer.modulo}</p>
                    </div>
                  </div>
                  {camadasComEtapaFeita?.has(layer.id) && (
                    <Badge className="bg-white/25 text-white border-white/30 text-[10px] shrink-0">
                      rotina ✓
                    </Badge>
                  )}
                </div>
                <div className="mt-3 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-2xl font-extrabold leading-none tabular-nums">
                      {metricOf(layer)}
                    </p>
                    <p className="text-[11px] text-white/85 mt-0.5">{layer.metricLabel}</p>
                  </div>
                  <span className="flex items-center gap-1 text-[10px] text-white/75">
                    <MousePointerClick className="w-3 h-3" aria-hidden="true" />
                    abrir módulo
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex items-center gap-3 text-xs text-slate-600" aria-hidden="false">
        <span className="flex items-center gap-1">
          <MousePointerClick className="w-3.5 h-3.5" aria-hidden="true" />
          arraste para desmontar
        </span>
        <span className="flex items-center gap-1">
          <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
          setas ↑↓ no teclado
        </span>
        <button
          type="button"
          onClick={() => setExplodeSafe(explode - 20)}
          className="p-1.5 rounded-full border border-slate-300 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-emerald-500"
          aria-label="Montar as camadas"
        >
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setExplodeSafe(explode + 20)}
          className="p-1.5 rounded-full border border-slate-300 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-emerald-500"
          aria-label="Desmontar as camadas"
        >
          <ChevronUp className="w-4 h-4" aria-hidden="true" />
        </button>
        <span className="sr-only" aria-live="polite">
          Nível de desmontagem: {Math.round((explode / MAX_EXPLODE) * 100)}%
        </span>
      </div>
    </div>
  )
}
