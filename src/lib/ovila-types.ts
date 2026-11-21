/**
 * Tipo do gate do Ô Vila (Fase 1.1) — proposta de ação de gravação aguardando
 * decisão humana.
 *
 * Vive em arquivo PRÓPRIO (histórico de regressão 8×: o export de
 * `AgentActionProposal` sumia de skipAi.ts e quebrava agent.ts,
 * action-proposal-card.tsx, ovila-gate.ts e AssistenteVila.tsx). skipAi.ts
 * apenas reexporta para manter os imports existentes funcionando.
 */
export interface AgentActionProposal {
  proposal_id: string
  tool_name: string
  summary: string
  payload: Record<string, unknown>
  created: string
}
