import { useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { toast } from 'sonner'
import { ShieldCheck, AlertTriangle, CheckCircle2, XCircle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { AgentActionProposal } from '@/lib/ovila-types'

interface ActionProposalCardProps {
  proposal: AgentActionProposal
  /** Chamado após a decisão (execução confirmada OU cancelamento local). */
  onResolved?: (outcome: 'executed' | 'cancelled', message: string) => void
}

interface ExecuteResult {
  success: boolean
  result?: Record<string, unknown>
  summary?: string
  error?: string
}

/**
 * Card de confirmação do gate do Ô Vila (Fase 1.1).
 * Renderiza a proposta emitida pelo backend via SSE `action_proposal`
 * e executa a ação somente após confirmação humana explícita.
 *
 * - Confirmar  → POST /backend/v1/o-vila/execute-action { proposal_id }
 * - Cancelar   → apenas descarta localmente (nenhuma gravação; o backend
 *   não expõe rota de reject, a proposta simplesmente expira pendente).
 */
export function ActionProposalCard({ proposal, onResolved }: ActionProposalCardProps) {
  const [deciding, setDeciding] = useState<'confirm' | 'cancel' | null>(null)
  const [outcome, setOutcome] = useState<{ ok: boolean; message: string } | null>(null)

  const handleConfirm = async () => {
    if (deciding) return
    setDeciding('confirm')
    try {
      const res = await fetch(
        `${import.meta.env.VITE_POCKETBASE_URL}/backend/v1/o-vila/execute-action`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: pb.authStore.token,
          },
          body: JSON.stringify({ proposal_id: proposal.proposal_id }),
        },
      )
      const payload = (await res.json().catch(() => ({}))) as ExecuteResult
      if (!res.ok || payload.error) {
        throw new Error(payload.error || `Falha ao executar a ação (HTTP ${res.status}).`)
      }
      const message = payload.summary || 'Ação executada com sucesso.'
      setOutcome({ ok: true, message })
      toast.success('Ação confirmada e executada pelo Ô Vila.')
      onResolved?.('executed', message)
    } catch (err: any) {
      const message = err?.message || 'Não foi possível executar a ação confirmada.'
      setOutcome({ ok: false, message })
      toast.error(message)
      onResolved?.('cancelled', message)
    } finally {
      setDeciding(null)
    }
  }

  const handleCancel = () => {
    if (deciding) return
    setDeciding('cancel')
    // Descarte local: nada é gravado no backend.
    setOutcome({ ok: false, message: 'Ação cancelada. Nada foi gravado no sistema.' })
    onResolved?.('cancelled', 'Ação cancelada. Nada foi gravado no sistema.')
  }

  return (
    <Card
      className={`p-4 space-y-3 max-w-[85%] shadow-sm border-2 animate-fade-in ${
        outcome
          ? outcome.ok
            ? 'border-emerald-300 bg-emerald-50'
            : 'border-slate-200 bg-slate-50'
          : 'border-amber-300 bg-amber-50/70'
      }`}
    >
      <div className="flex items-center gap-2">
        {outcome ? (
          outcome.ok ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <XCircle className="w-5 h-5 text-slate-500 shrink-0" />
          )
        ) : (
          <ShieldCheck className="w-5 h-5 text-amber-600 shrink-0" />
        )}
        <span className="font-bold text-sm text-slate-900">
          {outcome
            ? outcome.ok
              ? 'Ação executada'
              : 'Ação não executada'
            : 'Validação humana necessária'}
        </span>
        {!outcome && (
          <Badge className="bg-amber-100 text-amber-900 border-amber-200 text-[10px] font-semibold">
            Aguardando sua confirmação
          </Badge>
        )}
      </div>

      <p className="text-xs md:text-sm text-slate-700 leading-relaxed">
        {proposal.summary || 'O agente solicitou uma ação de gravação que exige sua confirmação.'}
      </p>

      {outcome ? (
        <p
          className={`text-xs p-2 rounded border ${
            outcome.ok
              ? 'bg-emerald-100/80 border-emerald-200 text-emerald-900'
              : 'bg-white border-slate-200 text-slate-600'
          }`}
        >
          {outcome.message}
        </p>
      ) : (
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            className="h-9 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
            disabled={deciding !== null}
            onClick={handleConfirm}
          >
            {deciding === 'confirm' ? (
              <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
            )}
            Confirmar
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-9 px-4 border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold"
            disabled={deciding !== null}
            onClick={handleCancel}
          >
            <XCircle className="w-3.5 h-3.5 mr-1.5" />
            Cancelar
          </Button>
          <span className="flex items-center gap-1 text-[10px] text-amber-800 ml-1">
            <AlertTriangle className="w-3 h-3" />
            Nada é gravado sem sua confirmação explícita.
          </span>
        </div>
      )}
    </Card>
  )
}
