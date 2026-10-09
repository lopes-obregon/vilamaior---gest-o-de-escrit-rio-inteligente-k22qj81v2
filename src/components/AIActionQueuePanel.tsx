import { useState, useEffect, useCallback } from 'react'
import { aiGovernanceService, AIActionQueueItem } from '@/services/ai-governance'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  ShieldAlert,
  CheckCircle,
  XCircle,
  Clock,
  Sparkles,
  RefreshCw,
  AlertTriangle,
  User,
  ArrowRight,
  Check,
  Send,
  MessageSquare,
} from 'lucide-react'
import { formatBRDateTime } from '@/lib/date-utils'
import { toast } from 'sonner'

interface AIActionQueuePanelProps {
  onRefreshNeeded?: () => void
}

export function AIActionQueuePanel({ onRefreshNeeded }: AIActionQueuePanelProps) {
  const [items, setItems] = useState<AIActionQueueItem[]>([])
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState<string>('pending_review')

  // Modal de revisão (Aprovar / Rejeitar com observações)
  const [selectedAction, setSelectedAction] = useState<AIActionQueueItem | null>(null)
  const [reviewDecision, setReviewDecision] = useState<'approved' | 'rejected'>('approved')
  const [reviewNotes, setReviewNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadQueue = useCallback(async () => {
    setLoading(true)
    try {
      const res = await aiGovernanceService.getActionQueue({
        status: filterStatus === 'all' ? undefined : filterStatus,
        perPage: 50,
      })
      setItems(res.items || [])
    } catch (err) {
      console.error('Erro ao carregar fila de validação humana:', err)
    } finally {
      setLoading(false)
    }
  }, [filterStatus])

  useEffect(() => {
    loadQueue()
  }, [loadQueue])

  const handleOpenReview = (item: AIActionQueueItem, decision: 'approved' | 'rejected') => {
    setSelectedAction(item)
    setReviewDecision(decision)
    setReviewNotes(
      decision === 'approved'
        ? 'Aprovado para execução manual pela equipe técnica.'
        : 'Rejeitado após revisão das diretrizes contábeis.',
    )
  }

  const handleConfirmReview = async () => {
    if (!selectedAction) return
    setSubmitting(true)
    try {
      await aiGovernanceService.reviewAction(selectedAction.id, reviewDecision, reviewNotes)
      toast.success(
        reviewDecision === 'approved'
          ? 'Ação aprovada! Ela agora aguarda sua execução manual.'
          : 'Ação rejeitada com sucesso.',
      )
      setSelectedAction(null)
      loadQueue()
      onRefreshNeeded?.()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao processar revisão.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleMarkExecuted = async (id: string) => {
    try {
      await aiGovernanceService.markAsExecutedManual(id)
      toast.success('Marcada como executada manualmente!')
      loadQueue()
      onRefreshNeeded?.()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao atualizar status.')
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending_review':
        return (
          <Badge className="bg-amber-100 text-amber-800 border-none font-semibold flex items-center gap-1">
            <Clock className="w-3 h-3 text-amber-600" /> Aguardando Validação Humana
          </Badge>
        )
      case 'approved':
        return (
          <Badge className="bg-blue-100 text-blue-800 border-none font-semibold flex items-center gap-1">
            <CheckCircle className="w-3 h-3 text-blue-600" /> Aprovada &bull; Executar Manual
          </Badge>
        )
      case 'rejected':
        return (
          <Badge className="bg-rose-100 text-rose-800 border-none font-semibold flex items-center gap-1">
            <XCircle className="w-3 h-3 text-rose-600" /> Rejeitada
          </Badge>
        )
      case 'executed_manual':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 border-none font-semibold flex items-center gap-1">
            <Check className="w-3 h-3 text-emerald-600" /> Concluída Manualmente
          </Badge>
        )
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const getActionTypeLabel = (type: string) => {
    switch (type) {
      case 'lancamento_contabil':
        return 'Lançamento Contábil'
      case 'envio_obrigacao_fiscal':
        return 'Envio de Obrigação Fiscal'
      case 'orientacao_tributaria':
        return 'Orientação / Consulta Tributária'
      case 'cobranca_financeira':
        return 'Cobrança Financeira'
      case 'emissao_guia':
        return 'Emissão de Guia (DAS/DARF)'
      case 'alteracao_contrato':
        return 'Alteração Contratual'
      default:
        return 'Ato Crítico Geral'
    }
  }

  return (
    <div className="flex flex-col h-full bg-slate-50/50 min-h-0 overflow-hidden">
      {/* Barra de título do painel */}
      <div className="p-3 sm:p-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            Fila de Validação Humana &bull; Atos Críticos da IA
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Princípio fundamental: <strong>A IA sugere, o contador aprova.</strong> Nenhum ato
            crítico é executado automaticamente.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs">
            <button
              onClick={() => setFilterStatus('pending_review')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                filterStatus === 'pending_review'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pendentes ({items.filter((i) => i.status === 'pending_review').length})
            </button>
            <button
              onClick={() => setFilterStatus('approved')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                filterStatus === 'approved'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Aprovadas
            </button>
            <button
              onClick={() => setFilterStatus('all')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                filterStatus === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todas
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={loadQueue}
            disabled={loading}
            className="h-7 w-7 p-0"
            title="Atualizar fila"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Lista com scroll */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
        {loading && items.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-400" />
            Carregando fila de validação...
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500 bg-white rounded-xl border border-dashed border-slate-200 p-8">
            <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
            <p className="font-semibold text-slate-700">Fila limpa! Nenhuma proposta pendente.</p>
            <p className="text-[11px] text-slate-400 mt-1 max-w-sm mx-auto">
              Quando o agente Ô Vila! identificar no WhatsApp uma demanda que envolva cálculo
              tributário, lançamento fiscal ou cobrança, a sugestão aparecerá aqui para você
              aprovar.
            </p>
          </div>
        ) : (
          items.map((item) => {
            const isPending = item.status === 'pending_review'
            const isApproved = item.status === 'approved'

            return (
              <Card
                key={item.id}
                className={`transition-all border-l-4 ${
                  isPending
                    ? 'border-l-amber-500 shadow-2xs bg-white'
                    : isApproved
                      ? 'border-l-blue-600 bg-blue-50/20'
                      : 'border-l-slate-300 bg-white/70'
                }`}
              >
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {getStatusBadge(item.status)}
                        <Badge
                          variant="outline"
                          className="text-slate-600 border-slate-300 text-[10px]"
                        >
                          {getActionTypeLabel(item.action_type)}
                        </Badge>
                        <span className="text-slate-400 text-xs">&bull;</span>
                        <span className="text-slate-500 text-[11px] flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatBRDateTime(item.created)}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 mt-1">{item.title}</h3>
                    </div>

                    {item.expand?.client_id && (
                      <Badge variant="secondary" className="text-xs shrink-0 self-start">
                        Cliente: {item.expand.client_id.name}
                      </Badge>
                    )}
                  </div>

                  {/* Contexto da conversa WhatsApp */}
                  {item.context_summary && (
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs space-y-1">
                      <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider flex items-center gap-1">
                        <MessageSquare className="w-3 h-3 text-slate-400" />
                        Contexto da Mensagem Capturada
                      </span>
                      <p className="text-slate-700 italic">{item.context_summary}</p>
                    </div>
                  )}

                  {/* Observação de revisão se já revisado */}
                  {item.review_notes && (
                    <div className="p-2.5 rounded-lg bg-slate-100/70 border border-slate-200 text-xs text-slate-700">
                      <strong>Parecer do Gestor:</strong> {item.review_notes}
                      {item.expand?.reviewed_by && (
                        <span className="text-slate-500 ml-1">
                          (por {item.expand.reviewed_by.name || item.expand.reviewed_by.email})
                        </span>
                      )}
                    </div>
                  )}

                  {/* Ações disponíveis de governança */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-[11px] text-slate-500">
                      {isPending && '⚠️ Ação retida até que um contador aprove o procedimento.'}
                      {isApproved && 'Aprovado! Execute o ato fiscal ou lançamento no sistema.'}
                    </div>

                    <div className="flex items-center gap-2 ml-auto">
                      {isPending && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenReview(item, 'rejected')}
                            className="h-8 text-xs text-rose-700 hover:bg-rose-50 border-rose-200 gap-1 font-semibold"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Rejeitar
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleOpenReview(item, 'approved')}
                            className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1 font-semibold shadow-xs"
                          >
                            <CheckCircle className="w-3.5 h-3.5" /> Aprovar para Execução
                          </Button>
                        </>
                      )}

                      {isApproved && (
                        <Button
                          size="sm"
                          onClick={() => handleMarkExecuted(item.id)}
                          className="h-8 text-xs bg-blue-800 hover:bg-blue-900 text-white gap-1 font-semibold shadow-xs"
                        >
                          <Check className="w-3.5 h-3.5" /> Marcar como Executado Manualmente
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })
        )}
      </div>

      {/* Modal de confirmação de aprovação/rejeição */}
      <Dialog
        open={Boolean(selectedAction)}
        onOpenChange={(open) => !open && setSelectedAction(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base text-slate-900">
              {reviewDecision === 'approved' ? (
                <>
                  <CheckCircle className="w-5 h-5 text-emerald-600" /> Aprovar Ação Proposta pela IA
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 text-rose-600" /> Rejeitar Ação Proposta
                </>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              {reviewDecision === 'approved'
                ? 'Você está autorizando que esta demanda seja tratada pela equipe. Lembre-se: por segurança tributária, a execução é manual pelo usuário responsável.'
                : 'Esta ação não será encaminhada para execução pela equipe.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
              <span className="font-semibold text-slate-800 block">{selectedAction?.title}</span>
              <p className="text-slate-600 mt-1">{selectedAction?.context_summary}</p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">
                Observações / Instruções para o Operador:
              </label>
              <Textarea
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                rows={3}
                className="text-xs resize-none"
                placeholder="Insira detalhes de orientação ou motivo..."
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedAction(null)}
              className="text-xs"
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              onClick={handleConfirmReview}
              disabled={submitting}
              className={`text-xs gap-1.5 font-semibold text-white ${
                reviewDecision === 'approved'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {submitting ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              {reviewDecision === 'approved' ? 'Confirmar Aprovação' : 'Confirmar Rejeição'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
export default AIActionQueuePanel
