/**
 * 0021 — Reconcilia faturas cujo status não bate com a presença de uma
 * transação de receita vinculada (`transaction_id`).
 *
 * Regra de integridade do módulo financeiro:
 *   - status "pago"     ⇔ tem transaction_id preenchido
 *   - status "pendente" / "em_atraso" / "cancelado" ⇔ NÃO tem transação de
 *     receita ativa (o valor ainda não foi recebido).
 *
 * Antes desta migration existiam dois tipos de inconsistência na base:
 *
 *  1. Faturas com transaction_id preenchido mas status pendente/em_atraso.
 *     O valor JÁ tinha sido recebido (a transação de receita existia e estava
 *     ativa), porém o status da fatura não refletia isso — e o dashboard
 *     acabava exibindo esses recebimentos como "entradas" mesmo com a fatura
 *     marcada como pendente/atrasada. Correção: voltar o status para "pago".
 *
 *  2. Faturas com status "pago" mas SEM transaction_id (e sem paid_date).
 *     Uma fatura "paga" sem transação de receita significa que o valor foi
 *     dado como recebido sem que nenhuma entrada tivesse sido lançada — o
 *     "Realizado" então não incluiria aquele valor, contrariando o status.
 *     Correção: rebaixar para "pendente" (ou "em_atraso" se já vencida),
 *     devolvendo a fatura ao fluxo de cobrança para ser paga de fato.
 *
 * A migration é idempotente: reexecutar não altera faturas já consistentes.
 */
migrate(
  (app) => {
    // --- 1. Faturas com transaction_id mas status != pago -> voltam a "pago" ---
    try {
      var withTxNotPaid = app.findRecordsByFilter(
        'invoices',
        "transaction_id != '' && status != 'pago'",
        '-created',
        1000,
        0,
      )
      for (var i = 0; i < withTxNotPaid.length; i++) {
        var inv = withTxNotPaid[i]
        inv.set('status', 'pago')
        if (!inv.getString('paid_date')) {
          inv.set('paid_date', inv.getString('updated') || inv.getString('created') || '')
        }
        app.save(inv)
      }
    } catch (err) {
      console.error('[0021] reconcile withTxNotPaid failed:', String(err))
    }

    // --- 2. Faturas "pago" sem transaction_id -> rebaixar para pendente/em_atraso ---
    try {
      var paidWithoutTx = app.findRecordsByFilter(
        'invoices',
        "status = 'pago' && transaction_id = ''",
        '-created',
        1000,
        0,
      )
      var todayStr = new Date().toISOString().slice(0, 10)
      for (var j = 0; j < paidWithoutTx.length; j++) {
        var inv2 = paidWithoutTx[j]
        var due = inv2.getString('due_date')
        if (due && due < todayStr) {
          inv2.set('status', 'em_atraso')
        } else {
          inv2.set('status', 'pendente')
        }
        // Sem transação de receita vinculada não faz sentido manter paid_date.
        inv2.set('paid_date', '')
        app.save(inv2)
      }
    } catch (err) {
      console.error('[0021] reconcile paidWithoutTx failed:', String(err))
    }
  },
  (app) => {
    // Reversão não-aplicável: a reconcile não guarda estado anterior; reverter
    // exigiria reconstituir as inconsistências originais, o que não faz sentido.
  },
)
