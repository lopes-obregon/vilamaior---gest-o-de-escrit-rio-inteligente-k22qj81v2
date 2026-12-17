import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bot, Check, ChevronDown, Circle, Map, RotateCcw, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { useAuth } from '@/hooks/use-auth'
import {
  oVilaAgentService,
  isNetworkError,
  FRIENDLY_NETWORK_ERROR,
  type AgentTarget,
} from '@/services/agent'
import {
  hasOvilaActionBlock,
  extractOvilaAction,
  cleanOvilaActionContent,
  proposeOvilaAction,
} from '@/lib/ovila-gate'
import type { AgentActionProposal } from '@/lib/ovila-types'
import { ActionProposalCard } from '@/components/assistant/action-proposal-card'
import {
  buildRotinaDoDia,
  ROTINA_SCENARIO_LABEL,
  type RotinaEtapa,
  type RotinaScenario,
} from '@/lib/rotina-dia'
import {
  getRotinaProgress,
  saveRotinaProgress,
  setRotinaUser,
  type RotinaProgress,
} from '@/services/rotina-progress'
import type { VistaMetrics } from '@/services/vista-metrics'

interface Props {
  metrics: VistaMetrics | null
  scenario: RotinaScenario
  onEtapaToggle: (etapaId: string, done: boolean) => void
}

/**
 * Guia de Rotina do Dia — do primeiro relatório da manhã até o fechamento.
 * Adapta-se a sócio único (executa tudo) ou sócios + funcionários (cada etapa
 * mostra o papel responsável). O Ô Vila acompanha CADA etapa: ao abrir uma
 * etapa, a dica contextual é enviada ao agente nativo 'o-vila' pela
 * integração existente (streamAgentChat → o-vila-stream → conversation_id do
 * servidor → fence ```o-vila-acao``` → ActionProposalCard). Nenhum endpoint
 * de chat novo.
 */
export function RotinaGuia({ metrics, scenario, onEtapaToggle }: Props) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [progress, setProgress] = useState<RotinaProgress | null>(null)
  const [aberta, setAberta] = useState<string | null>(null)
  const [dica, setDica] = useState('')
  const [dicaLoading, setDicaLoading] = useState(false)
  const [dicaErro, setDicaErro] = useState<string | null>(null)
  const [pergunta, setPergunta] = useState('')
  const [conversando, setConversando] = useState(false)
  const [proposal, setProposal] = useState<AgentActionProposal | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const dicaKeyRef = useRef<string>('')
  // O gate de gravação (fence o-vila-acao → propose-action → execute-action)
  // só existe no agente 'o-vila' (Operacional). O Atendimento é só-leitura:
  // nunca mostra o card de confirmação.
  const currentAgentRef = useRef<AgentTarget>('operacional')

  const etapas = useMemo(() => buildRotinaDoDia(scenario, metrics), [scenario, metrics])
  const total = etapas.length
  const feitas = progress ? etapas.filter((e) => progress.etapas[e.id]).length : 0
  const pct = total > 0 ? Math.round((feitas / total) * 100) : 0

  useEffect(() => {
    let alive = true
    setRotinaUser(user?.id)
    getRotinaProgress().then((p) => {
      if (alive) setProgress(p)
    })
    return () => {
      alive = false
      abortRef.current?.abort()
    }
  }, [user?.id])

  const toggleEtapa = useCallback(
    (etapaId: string) => {
      if (!progress) return
      const next = { ...progress.etapas, [etapaId]: !progress.etapas[etapaId] }
      const updated: RotinaProgress = { ...progress, etapas: next }
      setProgress(updated)
      saveRotinaProgress(updated)
      onEtapaToggle(etapaId, next[etapaId] ?? false)
    },
    [progress, onEtapaToggle],
  )

  const carregarDica = useCallback(
    async (etapa: RotinaEtapa) => {
      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac
      setDica('')
      setProposal(null)
      setDicaErro(null)
      setDicaLoading(true)
      const key = `${etapa.id}|${scenario}`
      dicaKeyRef.current = key
      try {
        // Assinatura real (services/agent.ts): sendMessage(options) — UM objeto
        // com message + callbacks. onChunk recebe (delta, full): usamos full.
        const res = await oVilaAgentService.sendMessage({
          message: etapa.promptOvila,
          signal: ac.signal,
          onChunk: (_delta, full) => {
            if (dicaKeyRef.current === key) setDica(full)
          },
          onActionProposal: (p) => {
            if (dicaKeyRef.current === key) setProposal(p)
          },
        })
        if (dicaKeyRef.current !== key) return
        let finalText = res.content ?? ''
        if (hasOvilaActionBlock(finalText) && currentAgentRef.current === 'operacional') {
          // Gate (Fase 1.1): registra a proposta no backend e mostra o card
          // Confirmar/Cancelar (mesmo fluxo do AssistenteVila). O objeto do
          // fence NÃO é um AgentActionProposal — precisa do proposal_id que
          // só /o-vila/propose-action devolve.
          const gateAction = extractOvilaAction(finalText)
          finalText = cleanOvilaActionContent(finalText)
          if (gateAction) {
            try {
              const proposal = await proposeOvilaAction({
                action: gateAction.action,
                payload: gateAction.payload,
                summary: gateAction.summary,
                conversationId: res?.conversationId || null,
                userMessage: etapa.promptOvila,
                userId: user?.id,
              })
              if (dicaKeyRef.current === key) setProposal(proposal)
            } catch (gateErr) {
              console.warn('[RotinaGuia] Falha ao registrar proposta do gate:', gateErr)
            }
          }
        }
        setDica(finalText)
      } catch (err) {
        if (ac.signal.aborted) return
        if (dicaKeyRef.current !== key) return
        setDica('')
        setDicaErro(
          isNetworkError(err) ? FRIENDLY_NETWORK_ERROR : 'Não consegui falar com o Ô Vila agora.',
        )
      } finally {
        if (dicaKeyRef.current === key) setDicaLoading(false)
      }
    },
    [scenario, proposal],
  )

  const abrirEtapa = useCallback(
    (etapa: RotinaEtapa) => {
      const nova = aberta === etapa.id ? null : etapa.id
      setAberta(nova)
      if (nova) {
        setDica('')
        setProposal(null)
        setDicaErro(null)
        carregarDica(etapa)
      } else {
        abortRef.current?.abort()
        setDicaLoading(false)
      }
    },
    [aberta, carregarDica],
  )

  const perguntarOvila = useCallback(
    async (texto: string) => {
      const msg = texto.trim()
      if (!msg || conversando) return
      setConversando(true)
      setDica('')
      setProposal(null)
      setDicaErro(null)
      setDicaLoading(true)
      const key = `ask|${Date.now()}`
      dicaKeyRef.current = key
      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac
      try {
        // Mesma assinatura real: sendMessage(options) — um único objeto.
        const res = await oVilaAgentService.sendMessage({
          message: msg,
          signal: ac.signal,
          onChunk: (_delta, full) => {
            if (dicaKeyRef.current === key) setDica(full)
          },
          onActionProposal: (p) => {
            if (dicaKeyRef.current === key) setProposal(p)
          },
        })
        if (dicaKeyRef.current !== key) return
        let finalText = res.content ?? ''
        if (hasOvilaActionBlock(finalText) && currentAgentRef.current === 'operacional') {
          const gateAction = extractOvilaAction(finalText)
          finalText = cleanOvilaActionContent(finalText)
          if (gateAction) {
            try {
              const proposal = await proposeOvilaAction({
                action: gateAction.action,
                payload: gateAction.payload,
                summary: gateAction.summary,
                conversationId: res?.conversationId || null,
                userMessage: msg,
                userId: user?.id,
              })
              if (dicaKeyRef.current === key) setProposal(proposal)
            } catch (gateErr) {
              console.warn('[RotinaGuia] Falha ao registrar proposta do gate:', gateErr)
            }
          }
        }
        setDica(finalText)
      } catch (err) {
        if (ac.signal.aborted) return
        if (dicaKeyRef.current !== key) return
        setDica('')
        setDicaErro(
          isNetworkError(err) ? FRIENDLY_NETWORK_ERROR : 'Não consegui falar com o Ô Vila agora.',
        )
      } finally {
        if (dicaKeyRef.current === key) setDicaLoading(false)
        setConversando(false)
      }
    },
    [conversando],
  )

  const papelLabel = (etapa: RotinaEtapa) => {
    if (scenario === 'socio-unico') return 'Você mesmo'
    return etapa.papelLabel
  }

  const userRole = user?.role ?? 'admin'
  const podeMarcar = (etapa: RotinaEtapa) => {
    if (scenario === 'socio-unico') return true
    return etapa.papeis.includes(userRole as never)
  }

  return (
    <section aria-labelledby="rotina-titulo" className="w-full">
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-slate-100">
          <div className="flex items-center gap-2 min-w-0">
            <Map className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
            <h2 id="rotina-titulo" className="font-bold text-slate-900 truncate">
              Rotina do dia —{' '}
              <span className="font-medium text-slate-600">{ROTINA_SCENARIO_LABEL[scenario]}</span>
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 tabular-nums">
              {feitas}/{total} etapas
            </span>
            <Progress value={pct} className="w-28 h-2" aria-label={`Progresso: ${pct}%`} />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (!progress) return
                const limpo: RotinaProgress = { ...progress, etapas: {} }
                setProgress(limpo)
                saveRotinaProgress(limpo)
              }}
              aria-label="Reiniciar progresso do dia"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span className="sr-only">Reiniciar</span>
            </Button>
          </div>
        </header>

        <ol className="divide-y divide-slate-100">
          {etapas.map((etapa, idx) => {
            const done = progress?.etapas[etapa.id] ?? false
            const isOpen = aberta === etapa.id
            return (
              <li key={etapa.id}>
                <div className="flex items-start gap-3 p-4">
                  <button
                    type="button"
                    onClick={() => toggleEtapa(etapa.id)}
                    disabled={!progress || !podeMarcar(etapa)}
                    aria-pressed={done}
                    aria-label={
                      done
                        ? `Desmarcar etapa ${idx + 1}: ${etapa.titulo}`
                        : `Marcar etapa ${idx + 1} como concluída: ${etapa.titulo}`
                    }
                    className={cn(
                      'mt-0.5 shrink-0 focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-full',
                      !podeMarcar && 'opacity-40 cursor-not-allowed',
                    )}
                  >
                    {done ? (
                      <span className="block p-0.5 rounded-full bg-emerald-600 text-white">
                        <Check className="w-4 h-4" aria-hidden="true" />
                      </span>
                    ) : (
                      <Circle className="w-5 h-5 text-slate-300" aria-hidden="true" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => abrirEtapa(etapa)}
                      aria-expanded={isOpen}
                      className="w-full text-left group focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900 group-hover:text-emerald-700">
                          {idx + 1}. {etapa.titulo}
                        </span>
                        {scenario === 'equipe' && (
                          <Badge variant="outline" className="text-[10px]">
                            {papelLabel(etapa)}
                          </Badge>
                        )}
                        {done && (
                          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]">
                            concluída
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                        {etapa.descricao}
                      </p>
                    </button>

                    {isOpen && (
                      <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
                        <div className="flex items-start gap-2">
                          <Bot
                            className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-emerald-900">
                              Ô Vila acompanha esta etapa
                            </p>
                            {dicaLoading && !dica && (
                              <p className="text-xs text-emerald-700/70 mt-1" role="status">
                                Consultando o Ô Vila…
                              </p>
                            )}
                            {dicaErro && (
                              <p className="text-xs text-red-700 mt-1" role="alert">
                                {dicaErro}{' '}
                                <button
                                  type="button"
                                  className="underline"
                                  onClick={() => carregarDica(etapa)}
                                >
                                  tentar de novo
                                </button>
                              </p>
                            )}
                            {dica && (
                              <div className="text-xs text-slate-700 mt-1 whitespace-pre-wrap">
                                {dica}
                              </div>
                            )}
                            {proposal && (
                              <div className="mt-2">
                                <ActionProposalCard
                                  proposal={proposal}
                                  onResolved={() => setProposal(null)}
                                />
                              </div>
                            )}
                          </div>
                        </div>
                        <form
                          className="mt-3 flex items-end gap-2"
                          onSubmit={(e) => {
                            e.preventDefault()
                            perguntarOvila(pergunta)
                            setPergunta('')
                          }}
                        >
                          <div className="flex-1">
                            <label htmlFor={`ovila-pergunta-${etapa.id}`} className="sr-only">
                              Perguntar ao Ô Vila sobre esta etapa
                            </label>
                            <Textarea
                              id={`ovila-pergunta-${etapa.id}`}
                              value={pergunta}
                              onChange={(e) => setPergunta(e.target.value)}
                              rows={2}
                              placeholder="Pergunte ao Ô Vila sobre esta etapa (ex.: como cadastrar um cliente, onde baixar uma fatura…)"
                              className="text-xs bg-white"
                            />
                          </div>
                          <Button
                            type="submit"
                            size="sm"
                            disabled={conversando || !pergunta.trim()}
                            aria-label="Enviar pergunta ao Ô Vila"
                          >
                            <Send className="w-4 h-4" aria-hidden="true" />
                            <span className="sr-only sm:not-sr-only sm:ml-1">Perguntar</span>
                          </Button>
                        </form>
                        {etapa.rota && (
                          <button
                            type="button"
                            onClick={() => navigate(etapa.rota!)}
                            className="mt-2 text-xs font-medium text-emerald-700 underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-emerald-500 rounded"
                          >
                            Ir para a tela do módulo desta etapa →
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <ChevronDown
                    className={cn(
                      'w-4 h-4 text-slate-400 shrink-0 transition-transform',
                      isOpen && 'rotate-180',
                    )}
                    aria-hidden="true"
                  />
                </div>
              </li>
            )
          })}
        </ol>

        {pct === 100 && (
          <footer className="p-4 border-t border-emerald-100 bg-emerald-50 rounded-b-2xl">
            <p className="text-sm font-semibold text-emerald-900" role="status">
              🌙 Rotina concluída — dia fechado. Bom descanso!
            </p>
          </footer>
        )}
      </div>
      <p className="mt-2 text-[11px] text-slate-400">
        Progresso salvo por usuário para hoje (
        {userRole === 'contador' ? 'papel: contador' : 'papel: sócio/admin'}).
      </p>
    </section>
  )
}
