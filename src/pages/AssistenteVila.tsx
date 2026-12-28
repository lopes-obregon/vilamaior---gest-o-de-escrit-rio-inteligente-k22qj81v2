import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { Ban } from 'lucide-react'
import {
  Bot,
  User,
  Send,
  Sparkles,
  RefreshCw,
  Plus,
  MessageSquare,
  FileText,
  Printer,
  Download,
  ShieldCheck,
  Headphones,
  SlidersHorizontal,
  AlertCircle,
  HelpCircle,
  ArrowRightLeft,
  CheckCircle2,
  History,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { MarkdownRenderer } from '@/components/markdown-renderer'
import { useAuth } from '@/hooks/use-auth'
import {
  oVilaAgentService,
  isNetworkError,
  FRIENDLY_NETWORK_ERROR,
  type AgentConversation,
  type AgentTarget,
} from '@/services/agent'
import { type DisplayMessage } from '@/lib/skipAi'
import type { AgentActionProposal } from '@/lib/ovila-types'
import { ActionProposalCard } from '@/components/assistant/action-proposal-card'
import { ConversationHistory } from '@/components/assistant/ConversationHistory'
import {
  extractVilaReport,
  cleanMessageContent,
  downloadVilaReportPdf,
  printVilaReport,
  type VilaReportData,
} from '@/lib/vila-report'
import {
  extractOvilaAction,
  cleanOvilaActionContent,
  proposeOvilaAction,
  hasOvilaActionBlock,
} from '@/lib/ovila-gate'
import { hasDocumentRequestIntent } from '@/lib/assistant-document-intent'
import { toast } from 'sonner'
import { formatBRDateTime } from '@/lib/date-utils'
import { useIsMobile } from '@/hooks/use-mobile'
import { AssistantExportButtons } from '@/components/assistant/assistant-export-buttons'

// Sugestões rápidas por perfil de agente
const QUICK_PROMPTS_ATENDIMENTO = [
  'Consultar situação cadastral de um cliente',
  'Pesquisar cliente por CPF ou CNPJ',
  'Quais são os canais de suporte e horários de atendimento?',
  'Quero alterar uma fatura (iniciar triagem)',
]

const QUICK_PROMPTS_OPERACIONAL = [
  'Quais faturas estão em atraso e qual o total?',
  'Qual o MRR, o ticket médio e a inadimplência?',
  'Crie uma fatura de teste para vilamaior, no valor de 500 reais, vencimento 19-11-2026',
  'Dê baixa na fatura de teste',
  'A fatura de teste ficou salva?',
]

// Perguntas de teste clicáveis (botão "Sugestões" acima do campo de envio).
// Clicar preenche o campo para revisão antes de enviar.
const TEST_PROMPTS = [...QUICK_PROMPTS_OPERACIONAL]

export default function AssistenteVila() {
  const { user } = useAuth()
  const [activeAgent, setActiveAgent] = useState<AgentTarget>('atendimento')
  const [conversations, setConversations] = useState<AgentConversation[]>([])
  const [activeConvId, setActiveConvId] = useState<string | null>(null)
  const [messages, setMessages] = useState<DisplayMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [generatingPdf, setGeneratingPdf] = useState(false)
  const [errorNotice, setErrorNotice] = useState<string | null>(null)
  // Gate de confirmação (Fase 1.1): proposta de ação de gravação aguardando decisão humana.
  const [activeProposal, setActiveProposal] = useState<AgentActionProposal | null>(null)
  // Sinal para o ConversationHistory recarregar a lista após nova mensagem/conversa
  const [historyRefresh, setHistoryRefresh] = useState(0)
  // Mobile: drawer do histórico/s seletor de agentes (abre pelo botão no topo)
  const [historyOpen, setHistoryOpen] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const abortControllerRef = useRef<AbortController | null>(null)

  // Scroll suave ao receber novas mensagens
  const scrollToBottom = useCallback(() => {
    try {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    } catch {
      // safe fallback
    }
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, scrollToBottom])

  // Carrega lista de conversas de forma resiliente para o agente ativo
  const loadConversations = useCallback(
    async (target: AgentTarget = activeAgent) => {
      try {
        setErrorNotice(null)
        const list = await oVilaAgentService.listConversations(30, target)
        const safeList = Array.isArray(list) ? list : []
        setConversations(safeList)
        return safeList
      } catch (err: any) {
        console.warn('[AssistenteVila] Falha não fatal ao carregar conversas:', err)
        setConversations([])
        return []
      }
    },
    [activeAgent],
  )

  // Carrega o histórico de uma conversa de forma defensiva
  const loadMessages = useCallback(
    async (convId: string, target: AgentTarget = activeAgent) => {
      if (!convId) return
      setLoadingHistory(true)
      setErrorNotice(null)
      try {
        const msgs = await oVilaAgentService.listMessages(convId, target)
        // O fence ```o-vila-acao``` fica gravado no histórico do agente, mas
        // nunca deve aparecer como texto bruto na conversa.
        setMessages(
          (Array.isArray(msgs) ? msgs : [])
            .filter((m) => String(m?.content || '').trim().length > 0)
            .map((m) =>
              m.role === 'assistant' ? { ...m, content: cleanOvilaActionContent(m.content) } : m,
            ),
        )
      } catch (err: any) {
        console.warn('[AssistenteVila] Falha ao carregar mensagens:', err)
        setMessages([])
        setErrorNotice('Não foi possível carregar as mensagens anteriores desta conversa.')
      } finally {
        setLoadingHistory(false)
      }
    },
    [activeAgent],
  )

  // Atualizar conversas quando muda o agente ativo
  useEffect(() => {
    let cancelled = false
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    setActiveConvId(null)
    setMessages([])
    setErrorNotice(null)

    ;(async () => {
      try {
        const list = await loadConversations(activeAgent)
        if (cancelled) return
        if (Array.isArray(list) && list.length > 0 && list[0]?.id) {
          setActiveConvId(list[0].id)
          await loadMessages(list[0].id, activeAgent)
        }
      } catch (err) {
        console.warn('[AssistenteVila] Erro na alternância de agente:', err)
      }
    })()

    // ConversationHistory busca ao montar: ao trocar de agente, força recarga
    // da lista do histórico do agente recém-selecionado.
    if (activeAgent !== 'atendimento') {
      setHistoryRefresh((n) => n + 1)
    }
  }, [activeAgent, loadConversations, loadMessages])

  // Proposta do gate resolvida (executada ou cancelada) → vira mensagem no chat e libera o envio
  const handleProposalResolved = useCallback(
    (outcome: 'executed' | 'cancelled', message: string) => {
      setActiveProposal(null)
      if (activeAgent !== 'atendimento') {
        setHistoryRefresh((n) => n + 1)
      }
      setMessages((prev) => {
        const safe = Array.isArray(prev) ? prev : []
        return [
          ...safe,
          {
            id: `gate-${Date.now()}`,
            role: 'assistant' as const,
            content:
              outcome === 'executed'
                ? `✅ **Ação executada com sucesso**\n\n${message}`
                : `🚫 **Ação cancelada pelo usuário** — nada foi gravado no sistema.`,
            created: new Date().toISOString(),
          },
        ]
      })
    },
    [activeAgent],
  )

  // Iniciar nova conversa limpa
  const handleNewConversation = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    setActiveProposal(null)
    setActiveConvId(null)
    setMessages([])
    setErrorNotice(null)
  }

  // Selecionar conversa existente. Se for a MESMA conversa já ativa, reabre
  // e recarrega a thread mesmo assim (clique no histórico = recarga forçada):
  // o mount auto-seleciona list[0], que é o mesmo item clicado na lista
  // mesclada — sem isso, clicar no histórico não faz nada.
  const handleSelectConversation = async (convId: string) => {
    if (loading || !convId) return
    if (convId === activeConvId) {
      await loadMessages(convId)
      return
    }
    // Proposta do gate pendente é descartada localmente ao abrir outra conversa
    // (o backend não tem rota de reject; o card some e o envio é liberado).
    if (activeProposal) {
      setActiveProposal(null)
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    setActiveConvId(convId)
    await loadMessages(convId)
  }

  // Enviar mensagem via streaming com proteções completas
  const handleSendMessage = async (textToSend?: string) => {
    const rawText = typeof textToSend === 'string' ? textToSend : input
    const cleanText = (rawText || '').trim()
    if (!cleanText || loading) return
    // Gate de confirmação: enquanto houver proposta de ação aguardando decisão, o envio é bloqueado
    if (activeProposal) {
      toast.warning('Confirme ou cancele a ação pendente antes de enviar uma nova mensagem.')
      return
    }

    const currentAgent = activeAgent
    setInput('')
    setErrorNotice(null)
    const nowIso = new Date().toISOString()
    const userMsgId = 'user-' + Date.now()
    const botMsgId = 'bot-' + (Date.now() + 1)

    const userMsg: DisplayMessage = {
      id: userMsgId,
      role: 'user',
      content: cleanText,
      created: nowIso,
    }

    const initialBotMsg: DisplayMessage = {
      id: botMsgId,
      role: 'assistant',
      content: '',
      created: nowIso,
    }

    setMessages((prev) => {
      const safe = Array.isArray(prev) ? prev : []
      return [...safe, userMsg, initialBotMsg]
    })
    setLoading(true)

    const controller = new AbortController()
    abortControllerRef.current = controller
    try {
      const result = await oVilaAgentService.sendMessage({
        message: cleanText,
        conversationId: activeConvId,
        agentTarget: currentAgent,
        signal: controller.signal,
        onChunk: (_, accumulated) => {
          // Durante o stream, o fence bruto ```o-vila-acao``` não é exibido
          // (o bloco é removido na resposta completa; aqui só ocultamos o marcador).
          const display = accumulated.replace(/```o-vila-acao[\s\S]*$/i, '').trimEnd()
          setMessages((prev) => {
            const safe = Array.isArray(prev) ? prev : []
            return safe.map((m) =>
              m.id === botMsgId ? { ...m, content: display, role: 'assistant' as const } : m,
            )
          })
        },
        onActionProposal: (proposal) => {
          console.log('[AssistenteVila] Proposta de ação recebida do gate:', proposal)
          setActiveProposal(proposal)
        },
      })

      // Se a resposta chegou completa mas o chunk não disparou
      if (result?.content) {
        // Gate (Fase 1.1): a resposta pode conter o fence ```o-vila-acao```
        // com a ação de gravação proposta. Nesse caso o bloco bruto é
        // removido da mensagem exibida, a proposta é registrada no backend
        // (POST /o-vila/propose-action) e o card Confirmar/Cancelar aparece.
        const gateAction = extractOvilaAction(result.content)
        const displayContent = gateAction ? cleanOvilaActionContent(result.content) : result.content
        setMessages((prev) => {
          const safe = Array.isArray(prev) ? prev : []
          return safe.map((m) =>
            m.id === botMsgId
              ? { ...m, content: m.content || displayContent, role: 'assistant' as const }
              : m,
          )
        })

        if (gateAction && currentAgent === 'operacional') {
          try {
            const proposal = await proposeOvilaAction({
              action: gateAction.action,
              payload: gateAction.payload,
              summary: gateAction.summary,
              conversationId: result?.conversationId || activeConvId,
              userMessage: cleanText,
              userId: user?.id,
            })
            setActiveProposal(proposal)
          } catch (gateErr: any) {
            console.error('[AssistenteVila] Falha ao registrar proposta do gate:', gateErr)
            setErrorNotice(
              gateErr?.message || 'Não foi possível registrar a proposta de ação. Tente novamente.',
            )
          }
        }
      }

      // CORREÇÃO conversation_id: o id retornado pelo SERVIDOR é o definitivo
      // (é nele que a pergunta foi gravada). Atualiza o estado da thread —
      // nunca manter/regenerar um id local quando o servidor forneceu um.
      if (result?.conversationId && result.conversationId !== activeConvId) {
        setActiveConvId(result.conversationId)
        // Reassina também as mensagens em tela? Não — os ids locais das
        // bolhas são efêmeros; a thread correta é recarregada ao reabrir.
      }
      // A lista de conversas (histórico) é recarregada para trazer a conversa
      // atualizada (nova conversa criada ou última mensagem atualizada).
      if (currentAgent === 'operacional') {
        setHistoryRefresh((n) => n + 1)
      } else {
        loadConversations(currentAgent)
      }
    } catch (err: any) {
      if (controller.signal.aborted) {
        return
      }
      console.error('[AssistenteVila] Erro ao enviar mensagem:', err)
      const rawMessage = String(err?.message || '')
      // Falha de rede (TypeError: Failed to fetch — evidência frontend_errors
      // em /assistente): mensagem amigável, nunca rejeição não tratada.
      const isNetwork = isNetworkError(err)
      const isRuntimeError =
        !isNetwork &&
        (rawMessage === 'agent runtime error' ||
          /runtime error|agent request failed|AI temporarily unavailable|Agent chat failed|stream ended before/i.test(
            rawMessage,
          ))
      // Erros brutos/ingleses do runtime de IA nunca são expostos ao usuário:
      // são mapeados para uma mensagem clara em português.
      const errText = isNetwork
        ? FRIENDLY_NETWORK_ERROR
        : isRuntimeError
          ? 'O agente teve um erro interno ao consultar os dados. Tente novamente — se persistir, me avise para verificarmos os logs.'
          : rawMessage || 'Ocorreu uma falha na comunicação com o agente. Tente novamente.'
      setErrorNotice(errText)
      setMessages((prev) => {
        const safe = Array.isArray(prev) ? prev : []
        return safe.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                content:
                  m.content ||
                  (isNetwork
                    ? `⚠️ ${FRIENDLY_NETWORK_ERROR}`
                    : isRuntimeError
                      ? '⚠️ O agente não conseguiu concluir a consulta agora. Tente novamente em instantes — se persistir, me avise para verificarmos os logs.'
                      : '⚠️ Desculpe, não consegui processar sua resposta no momento. Por favor, tente novamente.'),
              }
            : m,
        )
      })
    } finally {
      setLoading(false)
      abortControllerRef.current = null
    }
  }

  // Baixar relatório PDF gerado pelo assistente
  const handleDownloadPdf = async (report: VilaReportData) => {
    if (!report || generatingPdf) return
    setGeneratingPdf(true)
    try {
      await downloadVilaReportPdf(report)
      toast.success('Relatório PDF gerado com sucesso!')
    } catch (err: any) {
      console.error('Falha ao gerar PDF:', err)
      toast.error('Erro ao gerar relatório em PDF.')
    } finally {
      setGeneratingPdf(false)
    }
  }

  // Imprimir relatório gerado pelo assistente
  const handlePrint = async (report: VilaReportData) => {
    if (!report) return
    try {
      await printVilaReport(report)
    } catch (err: any) {
      console.error('Falha ao imprimir relatório:', err)
      toast.error('Erro ao abrir impressão do relatório.')
    }
  }

  // Lista segura de conversas
  const safeConversations = useMemo(
    () => (Array.isArray(conversations) ? conversations : []),
    [conversations],
  )
  const isMobile = useIsMobile()

  // Lista segura de mensagens (garante id único, role válida e content em string).
  // Defensivo: mensagens com content vazio ou só whitespace NUNCA chegam ao
  // render — a bolha "Mensagem vazia" não pode mais aparecer (registro vazio
  // de 16:29 em ai_chat_messages deixado por turno interrompido).
  const safeMessages = useMemo(() => {
    if (!Array.isArray(messages)) return []
    const normalized: DisplayMessage[] = messages
      .map((m, idx) => ({
        id: m?.id || `msg-${idx}-${Date.now()}`,
        role: m?.role === 'user' ? ('user' as const) : ('assistant' as const),
        content: typeof m?.content === 'string' ? m.content : String(m?.content ?? ''),
        created: m?.created,
        citations: Array.isArray(m?.citations) ? m.citations : undefined,
        // docRequest é STRING (texto do pedido de documento), não boolean —
        // contrato de DisplayMessage em skipAi.ts (reincidências 24-27).
        docRequest: undefined as string | undefined,
      }))
      .filter((m) => m.content.trim().length > 0)
    // Respostas longas são gravadas em 2+ blocos consecutivos do assistente
    // (esperado no banco); na thread devem aparecer como UM único balão.
    // Concatenação apenas na renderização — a gravação no banco não muda.
    const merged: typeof normalized = []
    let lastUserText = ''
    for (const m of normalized) {
      const prev = merged[merged.length - 1]
      if (m.role === 'assistant' && prev && prev.role === 'assistant') {
        prev.content = `${prev.content}\n\n${m.content}`
        prev.citations = prev.citations || m.citations
        if (!prev.created && m.created) prev.created = m.created
      } else {
        if (m.role === 'user') lastUserText = m.content
        merged.push({
          ...m,
          // Frente "botões sob pedido": flag de intenção de documento gravada
          // na RESPOSTA a partir da PERGUNTA do usuário do par — roda na
          // renderização, cobrindo também conversas antigas já gravadas.
          // docRequest é string (o texto do pedido que disparou a intenção),
          // conforme DisplayMessage em skipAi.ts.
          docRequest:
            m.role === 'user'
              ? hasDocumentRequestIntent(m.content)
                ? m.content
                : undefined
              : hasDocumentRequestIntent(lastUserText)
                ? lastUserText
                : undefined,
        })
      }
    }
    return merged
  }, [messages])

  const quickPrompts =
    activeAgent === 'atendimento' ? QUICK_PROMPTS_ATENDIMENTO : QUICK_PROMPTS_OPERACIONAL

  const isAtendimento = activeAgent === 'atendimento'

  return (
    <div
      data-testid="assistente-vila"
      className="flex flex-col lg:flex-row flex-1 min-h-0 gap-4 animate-fade-in"
    >
      {/* Sidebar de Histórico de Conversas e Seleção de Agente — no mobile
          fica em um drawer (Sheet) aberto pelo botão no topo do chat, para o
          chat ocupar a tela inteira e o input não ser empurrado para fora. */}
      <div
        className={
          isMobile
            ? `${historyOpen ? 'block' : 'hidden'} fixed inset-x-0 top-16 bottom-0 z-40 bg-white p-4 overflow-y-auto`
            : 'w-full lg:w-80 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col shrink-0 overflow-hidden'
        }
      >
        {/* Seletor de Agente Nativo */}
        <div className="p-3 border-b border-slate-100 bg-slate-50/70">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <ArrowRightLeft className="w-3 h-3 text-blue-600" />
            <span>Selecione o Agente</span>
          </div>

          <Tabs
            value={activeAgent}
            onValueChange={(val) => setActiveAgent(val as AgentTarget)}
            className="w-full"
          >
            <TabsList className="grid grid-cols-2 w-full h-auto p-1 bg-slate-200/80 rounded-xl gap-1">
              <TabsTrigger
                value="atendimento"
                className="text-xs py-2 px-2.5 rounded-lg flex flex-col items-center gap-1 data-[state=active]:bg-white data-[state=active]:text-blue-900 data-[state=active]:shadow-xs transition-all"
              >
                <div className="flex items-center gap-1.5 font-bold">
                  <Headphones className="w-3.5 h-3.5 text-blue-600" />
                  <span>Atendimento</span>
                </div>
                <span className="text-[10px] text-slate-500 font-normal">Triagem & Consulta</span>
              </TabsTrigger>

              <TabsTrigger
                value="operacional"
                className="text-xs py-2 px-2.5 rounded-lg flex flex-col items-center gap-1 data-[state=active]:bg-white data-[state=active]:text-emerald-900 data-[state=active]:shadow-xs transition-all"
              >
                <div className="flex items-center gap-1.5 font-bold">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Operacional</span>
                </div>
                <span className="text-[10px] text-slate-500 font-normal">Ô Vila (Execução)</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Badge Informativo do Papel do Agente Selecionado */}
          <div className="mt-2.5 p-2 rounded-lg bg-white border border-slate-200 text-[11px] leading-snug">
            {isAtendimento ? (
              <div className="text-slate-600">
                <span className="font-semibold text-blue-900">
                  Agente de Atendimento e Triagem:
                </span>{' '}
                Recepção cordial, consulta de clientes cadastrados (somente leitura) e roteamento de
                operações.
              </div>
            ) : (
              <div className="text-slate-600">
                <span className="font-semibold text-emerald-900">
                  Agente Operacional do Sistema:
                </span>{' '}
                Executa lançamentos, tarefas, faturas e clientes. Validação humana obrigatória para
                atos fiscais.
              </div>
            )}
          </div>
        </div>

        {/* Cabeçalho da Lista de Conversas */}
        <div className="p-3 border-b border-slate-100 flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700">Conversas Anteriores</span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs text-blue-900 border-blue-200 hover:bg-blue-50"
            onClick={handleNewConversation}
            title="Nova conversa com este agente"
          >
            <Plus className="w-3 h-3 mr-1" /> Novo
          </Button>
        </div>

        {/* Lista de Conversas Recentes */}
        <ScrollArea className="flex-1 p-2">
          {!isAtendimento ? (
            <ConversationHistory
              activeId={activeConvId}
              refreshSignal={historyRefresh}
              onSelect={handleSelectConversation}
            />
          ) : safeConversations.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 px-3">
              <MessageSquare className="w-6 h-6 mx-auto mb-2 text-slate-300" />
              Nenhuma conversa deste agente salva ainda. Inicie um diálogo!
            </div>
          ) : (
            <div className="space-y-1">
              {safeConversations.map((conv) => {
                const isActive = conv?.id === activeConvId
                const title = conv?.title || 'Conversa sem título'
                let dateLabel = ''
                if (conv?.updated || conv?.created) {
                  try {
                    dateLabel = formatBRDateTime(conv.updated || conv.created)
                  } catch {
                    dateLabel = ''
                  }
                }
                return (
                  <button
                    key={conv.id}
                    onClick={() => handleSelectConversation(conv.id)}
                    className={`w-full text-left p-2.5 rounded-xl text-xs transition-all flex flex-col gap-0.5 ${
                      isActive
                        ? isAtendimento
                          ? 'bg-blue-50 border border-blue-200 text-blue-950 font-semibold'
                          : 'bg-emerald-50 border border-emerald-200 text-emerald-950 font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 border border-transparent'
                    }`}
                  >
                    <span className="truncate">{title}</span>
                    {dateLabel && (
                      <span className="text-[10px] text-slate-400 font-normal">{dateLabel}</span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </ScrollArea>

        {/* Rodapé Informativo da Governança */}
        <div className="p-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Governança: Acesso com registro e auditoria ativa.</span>
        </div>
      </div>

      {/* Painel Principal de Mensagens */}
      <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col min-w-0 overflow-hidden">
        {/* Topo do Chat Customizado por Agente — no mobile fica compacto
            (uma linha, sem o subtítulo longo) para não empurrar o chat para
            fora da tela em ~390px. */}
        <div
          className={`p-2.5 md:p-4 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2 text-white transition-colors ${
            isAtendimento
              ? 'bg-gradient-to-r from-blue-900 to-indigo-900'
              : 'bg-gradient-to-r from-teal-900 to-emerald-900'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center font-bold text-white shadow-xs">
              {isAtendimento ? (
                <Headphones className="w-5 h-5 text-blue-200" />
              ) : (
                <Sparkles className="w-5 h-5 text-emerald-300" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h3
                  className={`text-sm md:text-base font-bold text-white ${isMobile ? 'truncate max-w-[190px]' : ''}`}
                >
                  {isAtendimento
                    ? 'Agente de Atendimento e Triagem (Roteador)'
                    : 'Agente Operacional do Sistema (Ô Vila)'}
                </h3>
                {!isMobile && (
                  <Badge
                    className={`border-none text-[10px] font-semibold ${
                      isAtendimento
                        ? 'bg-blue-400/20 text-blue-200'
                        : 'bg-emerald-400/20 text-emerald-200'
                    }`}
                  >
                    {isAtendimento ? 'Primeira Linha' : 'Execução & Ações'}
                  </Badge>
                )}
              </div>
              {!isMobile && (
                <p className="text-xs text-slate-200">
                  {isAtendimento
                    ? 'Recepção cordial • Consulta cadastral de clientes • Triagem para especialista'
                    : 'Execução de faturas, clientes, finanças e agenda • Validação humana para atos fiscais'}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isMobile ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setHistoryOpen(true)}
                className="text-white hover:bg-white/10 h-8 px-2 text-xs min-h-[44px]"
                title="Abrir histórico de conversas"
              >
                <History className="w-4 h-4" /> Conversas
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  isAtendimento ? loadConversations(activeAgent) : setHistoryRefresh((n) => n + 1)
                }
                className="text-white hover:bg-white/10 h-8 px-2 text-xs"
                title="Atualizar conversas"
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1" /> Atualizar
              </Button>
            )}
          </div>
        </div>

        {/* Notificação de Erro não fatal */}
        {errorNotice && (
          <div className="p-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2 px-4">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="flex-1">{errorNotice}</span>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 text-[10px] px-2 text-amber-900 hover:bg-amber-100"
              onClick={() => setErrorNotice(null)}
            >
              Fechar
            </Button>
          </div>
        )}

        {/* Área de Mensagens com Rolagem */}
        <ScrollArea className="flex-1 p-3 md:p-6 bg-slate-50/60">
          <div className="space-y-4 md:space-y-5 max-w-4xl mx-auto pb-4">
            {/* Boas-vindas quando não há mensagens */}
            {safeMessages.length === 0 && !loadingHistory && (
              <div className="py-8 space-y-6 animate-fade-in text-center">
                <div
                  className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center shadow-xs ${
                    isAtendimento ? 'bg-blue-100 text-blue-900' : 'bg-emerald-100 text-emerald-900'
                  }`}
                >
                  {isAtendimento ? <Headphones className="w-8 h-8" /> : <Bot className="w-8 h-8" />}
                </div>
                <div className="space-y-2 max-w-md mx-auto">
                  <h4 className="text-lg font-bold text-slate-800">
                    {isAtendimento
                      ? `Olá${user?.name ? `, ${user.name}` : ''}! Atendimento e Triagem Inicial`
                      : `Olá${user?.name ? `, ${user.name}` : ''}! Agente Operacional do Sistema`}
                  </h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {isAtendimento
                      ? 'Sou o Agente de Atendimento Inicial. Posso acolher solicitações, consultar cadastros de clientes por Nome ou CPF/CNPJ e direcionar alterações para o Agente Operacional.'
                      : 'Sou o Agente Operacional do Sistema (Ô Vila!). Executo alterações cadastrais, faturas, movimentações, tarefas e compromissos com governança e validação para atos fiscais.'}
                  </p>
                </div>

                {/* Sugestões rápidas de prompt */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left max-w-xl mx-auto pt-2">
                  {quickPrompts.map((prompt, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSendMessage(prompt)}
                      className="p-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 text-xs text-slate-700 transition-all flex items-start gap-2 text-left group shadow-2xs"
                    >
                      <Sparkles
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 group-hover:scale-110 transition-transform ${
                          isAtendimento ? 'text-blue-600' : 'text-emerald-600'
                        }`}
                      />
                      <span className="leading-snug">{prompt}</span>
                    </button>
                  ))}
                </div>

                {/* Banner de Direcionamento entre Agentes */}
                {isAtendimento ? (
                  <div className="max-w-md mx-auto p-3 rounded-xl bg-blue-50/80 border border-blue-200 text-[11px] text-blue-900 flex items-center justify-between gap-3 text-left">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>Precisa alterar dados, criar faturas ou lançar movimentações?</span>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[10px] px-2.5 text-blue-900 border-blue-300 hover:bg-blue-100 shrink-0"
                      onClick={() => setActiveAgent('operacional')}
                    >
                      Ir para Operacional
                    </Button>
                  </div>
                ) : (
                  <div className="max-w-md mx-auto p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 text-[11px] text-emerald-900 flex items-center justify-between gap-3 text-left">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Validação humana obrigatória: atos e guias fiscais não são emitidos sem
                        confirmação.
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Indicador de carregamento de histórico */}
            {loadingHistory && (
              <div className="py-12 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-blue-900" />
                <span>Carregando histórico da conversa...</span>
              </div>
            )}

            {/* Listagem das mensagens */}
            {safeMessages.map((msg, idx) => {
              const isUser = msg.role === 'user'
              const content = msg.content || ''
              let report: VilaReportData | null = null
              if (!isUser) {
                try {
                  report = extractVilaReport(content)
                } catch {
                  report = null
                }
              }
              // Gate: o fence ```o-vila-acao``` nunca aparece como texto bruto.
              // BLINDAGEM (crash ErrorBoundary 16/12): a limpeza NUNCA derruba a
              // página — se qualquer exceção ocorrer na limpeza do conteúdo de
              // uma mensagem (histórico/payload inesperado), renderiza o texto
              // cru (String) ou um aviso discreto, sem propagar o erro.
              let cleanText = ''
              if (isUser) {
                cleanText = content
              } else {
                try {
                  cleanText = cleanOvilaActionContent(cleanMessageContent(content))
                } catch (cleanErr) {
                  console.warn(
                    '[AssistenteVila] Falha ao limpar conteúdo da mensagem — renderizando cru:',
                    cleanErr,
                  )
                  try {
                    cleanText = String(content ?? '')
                  } catch {
                    cleanText = '⚠️ Mensagem com conteúdo não exibível.'
                  }
                }
              }
              let dateStr = ''
              if (msg.created) {
                try {
                  dateStr = formatBRDateTime(msg.created)
                } catch {
                  dateStr = ''
                }
              }

              return (
                <div
                  key={msg.id || idx}
                  className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'} items-start`}
                >
                  {/* Avatar */}
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                      isUser
                        ? 'bg-blue-900 text-white'
                        : isAtendimento
                          ? 'bg-indigo-600 text-white'
                          : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {isUser ? (
                      <User className="w-4 h-4" />
                    ) : isAtendimento ? (
                      <Headphones className="w-4 h-4" />
                    ) : (
                      <Bot className="w-4 h-4" />
                    )}
                  </div>

                  {/* Balão da Mensagem — min-w-0 obrigatório na cadeia flex,
                      senão o conteúdo estoura na horizontal no mobile. */}
                  <div
                    className={`p-4 rounded-2xl max-w-[85%] min-w-0 overflow-hidden text-xs md:text-sm shadow-2xs leading-relaxed ${
                      isUser
                        ? isAtendimento
                          ? 'bg-blue-900 text-white rounded-tr-xs'
                          : 'bg-emerald-900 text-white rounded-tr-xs'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-tl-xs shadow-xs'
                    }`}
                  >
                    {/* Conteúdo de Texto: Markdown rico para o assistente; texto puro e direto para o usuário */}
                    {isUser ? (
                      <div className="whitespace-pre-wrap break-words leading-relaxed text-white">
                        {content}
                      </div>
                    ) : cleanText ? (
                      <div className="leading-relaxed min-w-0 [overflow-wrap:anywhere] break-words">
                        <MarkdownRenderer content={cleanText} className="text-slate-800" />
                        {/* Exportação MD/TXT/DOC/PDF — SOMENTE quando o usuário
                            pediu um documento/relatório/arquivo (ou o agente
                            sinalizou que produziu um). Resposta comum ('Qual o
                            MRR?') não mostra botões. */}
                        {cleanText.trim().length > 0 &&
                          (msg.docRequest || hasOvilaActionBlock(content)) && (
                            <AssistantExportButtons content={cleanText} />
                          )}
                      </div>
                    ) : loading && idx === safeMessages.length - 1 ? (
                      <div className="flex items-center gap-2 text-slate-500 py-1">
                        <div className="flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-emerald-600 animate-bounce" />
                          <span className="w-2 h-2 rounded-full bg-emerald-600 animate-bounce [animation-delay:0.2s]" />
                          <span className="w-2 h-2 rounded-full bg-emerald-600 animate-bounce [animation-delay:0.4s]" />
                        </div>
                        <span className="text-[11px] text-slate-400">Processando resposta...</span>
                      </div>
                    ) : (
                      <span className="text-slate-400 italic text-xs">Mensagem vazia</span>
                    )}

                    {/* Bloco de Relatório Estruturado com Ações de Impressão/PDF */}
                    {report && (
                      <Card className="mt-3 bg-slate-50 border-teal-200 p-3 space-y-2.5">
                        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-200 pb-2">
                          <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-teal-700" />
                            <span className="font-bold text-slate-900 text-xs">
                              {report.title || 'Relatório Gerado'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] px-2 text-teal-800 border-teal-300 hover:bg-teal-50"
                              onClick={() => handlePrint(report)}
                              title="Imprimir relatório timbrado"
                            >
                              <Printer className="w-3 h-3 mr-1" /> Imprimir
                            </Button>
                            <Button
                              size="sm"
                              className="h-7 text-[11px] px-2 bg-teal-700 hover:bg-teal-800 text-white"
                              onClick={() => handleDownloadPdf(report)}
                              disabled={generatingPdf}
                              title="Baixar em formato PDF"
                            >
                              <Download className="w-3 h-3 mr-1" /> PDF
                            </Button>
                          </div>
                        </div>

                        {/* Tabela de Amostra do Relatório */}
                        {Array.isArray(report.columns) && report.columns.length > 0 && (
                          <div className="overflow-x-auto max-h-48 border border-slate-200 rounded-lg bg-white">
                            <table className="w-full text-[11px] border-collapse">
                              <thead>
                                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                                  {report.columns.map((c, cIdx) => (
                                    <th key={cIdx} className="p-2 text-left font-semibold">
                                      {c}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {(Array.isArray(report.rows) ? report.rows : []).map(
                                  (row, rIdx) => (
                                    <tr
                                      key={rIdx}
                                      className="border-b border-slate-100 hover:bg-slate-50"
                                    >
                                      {(Array.isArray(row) ? row : []).map((cell, cellIdx) => (
                                        <td key={cellIdx} className="p-2 text-slate-700">
                                          {String(cell ?? '')}
                                        </td>
                                      ))}
                                    </tr>
                                  ),
                                )}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {report.summary && (
                          <p className="text-[11px] text-teal-900 font-semibold bg-teal-50/80 p-2 rounded border border-teal-100">
                            {report.summary}
                          </p>
                        )}
                      </Card>
                    )}

                    {/* Rodapé da Mensagem com Timestamp */}
                    {dateStr && (
                      <div
                        className={`text-[10px] mt-2 text-right ${
                          isUser ? 'text-blue-200' : 'text-slate-400'
                        }`}
                      >
                        {dateStr}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
            <div ref={bottomRef} />
          </div>
        </ScrollArea>

        {/* Card de Confirmação do Gate de Ações (Fase 1.1) */}
        {activeProposal && (
          <div className="border-t-2 border-amber-300 bg-amber-50/60 px-4 md:px-6 py-3 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[11px] text-amber-800">
              <Ban className="w-3.5 h-3.5" />
              <span className="font-semibold">
                Há uma ação de gravação aguardando sua decisão — o envio de novas mensagens está
                suspenso até você confirmar ou cancelar.
              </span>
            </div>
            <ActionProposalCard proposal={activeProposal} onResolved={handleProposalResolved} />
          </div>
        )}

        {/* Campo de Envio de Mensagem — fixo no rodapé do painel do chat; no
            mobile ocupa a largura toda com botões de toque ≥44px. */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleSendMessage()
          }}
          className="p-2 md:p-4 border-t border-slate-200 bg-white flex items-center gap-2 shrink-0 sticky bottom-0"
        >
          {!isAtendimento && !input && !loading && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-11 min-h-[44px] px-3 text-xs text-emerald-900 border-emerald-300 hover:bg-emerald-50 shrink-0"
              onClick={() => setInput(TEST_PROMPTS[0])}
              title="Preencher o campo com uma pergunta de teste"
            >
              <Sparkles className="w-3.5 h-3.5 mr-1" />
              {!isMobile && <span>Sugestões</span>}
            </Button>
          )}
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isAtendimento
                ? 'Consulte dados cadastrais de clientes ou envie sua dúvida de atendimento...'
                : 'Solicite operações no sistema (faturas, cadastros, movimentações, agenda)...'
            }
            disabled={loading}
            className="flex-1 min-w-0 text-xs md:text-sm h-11 min-h-[44px] border-slate-200 focus-visible:ring-blue-900"
          />
          <Button
            type="submit"
            disabled={loading || !input.trim()}
            className={`h-11 min-h-[44px] px-4 text-white font-medium text-xs md:text-sm gap-1.5 shadow-sm shrink-0 ${
              isAtendimento
                ? 'bg-blue-900 hover:bg-blue-800'
                : 'bg-emerald-900 hover:bg-emerald-800'
            }`}
          >
            {loading ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Enviar</span>
              </>
            )}
          </Button>
        </form>
      </div>
    </div>
  )
}
