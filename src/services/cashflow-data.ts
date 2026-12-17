import pb from '@/lib/pocketbase/client'
import { withRetry } from '@/lib/pocketbase/retry'
import type { Transaction } from '@/services/transactions'

export interface CashFlowFetchResult {
  /** Transações pagas (com movimentação de caixa real) na janela de 90 dias. */
  transactions: Transaction[]
  /** Número de registros pulados (limitado a 5.000 por segurança). */
  skipped: number
}

/** Campos mínimos usados pelo Fluxo de Caixa — evita transferir payload pesado. */
const FIELDS =
  'id,description,amount,type,date,category,category_group,account_type,is_active,paid_date,created,updated'

/**
 * Busca paginada (batch de 200) das transações com movimentação real de caixa
 * na janela informada, filtrando server-side:
 *  - is_active = true (ou vazio, para registros antigos sem o campo)
 *  - paid_date != '' OU type = 'entrada' (receitas de baixa de fatura são
 *    gravadas com date = data do pagamento e paid_date vazio pelo hook
 *    /backend/v1/billing/invoices/{id}/pay) OU type = 'saida' (contas fixas
 *    e despesas avulsas NÃO têm paid_date — o filtro antigo as excluía e o
 *    Fluxo de Caixa mostrava despesas R$ 0 enquanto o Resumo Geral mostrava
 *    as saídas reais do mês; pedido do usuário 17/12/2026, item 2)
 *  - date (competência) dentro da janela de 90 dias
 *
 * Substitui o getFullList() sem filtro que estourava o timeout de ~30s do
 * backend (HTTP 400) e deixava o Fluxo de Caixa zerado.
 * 17/12/2026: inclui TODAS as saídas (type = 'saida'), com ou sem paid_date —
 * contas fixas geradas pela rotina ficam com paid_date vazio até a baixa, e
 * é exatamente o mês corrente (o que o Resumo Geral mostra) que precisa
 * aparecer no fluxo.
 */
export async function fetchCashFlowTransactions(
  days = 90,
  batchSize = 200,
  maxBatches = 25,
): Promise<CashFlowFetchResult> {
  const now = new Date()
  const start = new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
  const startIso = start.toISOString().slice(0, 10)
  // Fim inclusivo: comparação por data ISO (date <= 'YYYY-MM-DD' exclui o dia
  // final quando date tem hora 00:00; usamos < dia+1)
  const endExclusive = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

  const filter =
    `(is_active = true || is_active = null) && ` +
    `date >= '${startIso}' && date < '${endExclusive}' && ` +
    `(paid_date != '' || type = 'entrada' || type = 'saida')`

  const out: Transaction[] = []
  let skipped = 0

  for (let batch = 0; batch < maxBatches; batch++) {
    const page = await withRetry(() =>
      pb.collection('transactions').getList<Transaction>(batch + 1, batchSize, {
        filter,
        sort: '+date,+created',
        fields: FIELDS,
      }),
    )
    out.push(...(page.items || []))
    skipped += page.totalItems - (page.items?.length || 0)
    if (out.length >= page.totalItems || (page.items?.length || 0) < batchSize) break
  }

  return { transactions: out, skipped }
}
