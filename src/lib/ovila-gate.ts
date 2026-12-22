// Utilitário do gate do Ô Vila (Fase 1.1) — detecção e extração de propostas de ação
// em mensagens do assistente (fence ```o-vila-acao ... ```).
import type { AgentActionProposal } from '@/lib/ovila-types'
import pb from '@/lib/pocketbase/client'

// Fence obrigatório que o backend injeta na resposta quando detecta intenção de gravação:
// ```o-vila-acao {"tool_name": "...", "payload": {...}, "summary": "..."} ```
const ACTION_BLOCK_REGEX = /```(?:o-vila-acao|o-vila-acoes?)\s*([\s\S]*?)```/i

const TOOL_NAME_TO_ACTION: Record<string, string> = {
  create_invoice: 'invoice_create',
  pay_invoice: 'invoice_pay',
  cancel_invoice: 'invoice_cancel',
  update_invoice: 'invoice_update',
}

/** true quando a mensagem do assistente contém o fence de ação do gate. */
export function hasOvilaActionBlock(content: unknown): boolean {
  return typeof content === 'string' && ACTION_BLOCK_REGEX.test(content)
}

/**
 * Extrai e normaliza a proposta de ação do fence ```o-vila-acao```.
 * Retorna null quando o bloco não existe, o JSON é inválido ou o tool_name
 * não é suportado pelo gate (create/pay/cancel/update_invoice).
 */
export function extractOvilaAction(content: unknown): {
  toolName: string
  action: string
  payload: Record<string, unknown>
  summary: string
} | null {
  if (!hasOvilaActionBlock(content)) return null
  const str = String(content)
  const match = str.match(ACTION_BLOCK_REGEX)
  const raw = match?.[1]?.trim()
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const toolName = typeof parsed.tool_name === 'string' ? parsed.tool_name : ''
    const action = TOOL_NAME_TO_ACTION[toolName]
    if (!action) return null
    const payload =
      parsed.payload && typeof parsed.payload === 'object' && !Array.isArray(parsed.payload)
        ? (parsed.payload as Record<string, unknown>)
        : {}
    const summary = typeof parsed.summary === 'string' ? parsed.summary.trim() : ''
    if (!summary) return null
    return { toolName, action, payload, summary }
  } catch {
    return null
  }
}

/**
 * Remove o(s) bloco(s) ```o-vila-acao ... ``` da exibição da mensagem,
 * mantendo a frase curta de espera de confirmação (mesma técnica do
 * cleanMessageContent de vila-report.ts para ```relatorio-vila```).
 */
export function cleanOvilaActionContent(content: unknown): string {
  if (!content) return ''
  return String(content)
    .replace(/```(?:o-vila-acao|o-vila-acoes?)[\s\S]*?```/gi, '')
    .trim()
}

/**
 * Registra a proposta no gate do backend (POST /backend/v1/o-vila/propose-action)
 * e devolve a proposta pronta para o card Confirmar/Cancelar.
 */
export async function proposeOvilaAction(args: {
  action: string
  payload: Record<string, unknown>
  summary: string
  conversationId?: string | null
  userMessage?: string
  userId?: string | null
}): Promise<AgentActionProposal> {
  const endpoint = `${import.meta.env.VITE_POCKETBASE_URL}/backend/v1/o-vila/propose-action`
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: pb.authStore.token,
    },
    body: JSON.stringify({
      action: args.action,
      payload: args.payload,
      summary: args.summary,
      conversation_id: args.conversationId || null,
      user_message: args.userMessage || '',
      user_id: args.userId || undefined,
    }),
  })
  const data = (await res.json().catch(() => ({}))) as { proposal_id?: string; error?: string }
  if (!res.ok || !data.proposal_id) {
    throw new Error(data.error || `Falha ao registrar a proposta de ação (HTTP ${res.status}).`)
  }
  return {
    proposal_id: data.proposal_id,
    tool_name: args.action,
    summary: args.summary,
    payload: args.payload,
    created: new Date().toISOString(),
  }
}
