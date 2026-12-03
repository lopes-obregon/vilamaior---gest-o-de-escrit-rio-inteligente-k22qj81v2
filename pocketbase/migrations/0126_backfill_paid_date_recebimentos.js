/// <reference path="../pb_data/types.d.ts" />
// 0126 — Backfill idempotente: paid_date nos recebimentos de fatura.
//
// Problema (03/12/2026): os 13 recebimentos 'Recebimento (Dinheiro) - Fatura
// FAT-202610-*' / FAT-202609 (criados pela baixa de faturas) foram gravados SEM
// paid_date. A agregação de receita paga por data usa paid_date, então esses
// valores não apareciam como receita paga no Fluxo de Caixa/gráfico.
//
// Correção: para cada transação de receita (type='entrada',
// category_group='contract_revenue', paid_date vazio) cuja descrição contém
// 'Fatura FAT-', busca a fatura pelo número extraído da descrição e grava como
// paid_date da transação a paid_date da fatura (mesma regra das telas:
// paid_date preenchido = pago; fatura sem paid_date → sem data na transação).
//
// Idempotente: no-op quando (a) não há transação a corrigir ou (b) a
// paid_date já está correta — roda de novo sem duplicar nem sobrescrever.
//
// JSVM: aspas simples apenas; sem declarações top-level acessíveis dentro de
// callbacks (pool de VM separado) — helpers declarados e usados no mesmo escopo.

migrate(
  (app) => {
    // Coleta elegíveis primeiro (fora dos callbacks de save).
    var candidates = []
    try {
      var records = app.findRecordsByFilter(
        'transactions',
        "type = 'entrada' && category_group = 'contract_revenue' && paid_date = '' && description ~ 'Fatura FAT-'",
        '-created',
        0,
        0,
      )
      for (var i = 0; i < records.length; i++) {
        candidates.push(records[i])
      }
    } catch (err) {
      console.log('0126 backfill paid_date: findRecordsByFilter falhou: ' + err)
      return
    }

    if (candidates.length === 0) {
      console.log('0126 backfill paid_date: nada a corrigir (no-op).')
      return
    }

    var updated = 0
    var skippedNoInvoice = 0
    var skippedNoInvoicePaidDate = 0

    for (var j = 0; j < candidates.length; j++) {
      var tx = candidates[j]
      var desc = String(tx.getString('description') || '')

      // Extrai o número da fatura: '... Fatura FAT-202610-XXXX ...'
      var invoiceNumber = ''
      var match = desc.match(/FAT-\d{6}(?:-[A-Za-z0-9]+)?/)
      if (match && match.length > 0) {
        invoiceNumber = match[0]
      }
      if (!invoiceNumber) {
        skippedNoInvoice = skippedNoInvoice + 1
        continue
      }

      // Fatura pelo número (a ligação transaction_id da fatura aponta para a
      // própria transação — não serve para buscar a fatura daqui).
      var invoices = null
      try {
        invoices = app.findRecordsByFilter('invoices', 'invoice_number = {:num}', '', 1, 0, {
          num: invoiceNumber,
        })
      } catch (err2) {
        console.log('0126 backfill paid_date: busca da fatura falhou: ' + err2)
      }
      if (!invoices || invoices.length === 0) {
        skippedNoInvoice = skippedNoInvoice + 1
        continue
      }

      var invoicePaidDate = String(invoices[0].getString('paid_date') || '')
      if (!invoicePaidDate) {
        // Fatura em aberto/parcial: transação permanece sem paid_date,
        // coerente com as telas (paid_date preenchido = pago).
        skippedNoInvoicePaidDate = skippedNoInvoicePaidDate + 1
        continue
      }

      tx.set('paid_date', invoicePaidDate.slice(0, 10))
      try {
        app.save(tx)
        updated = updated + 1
      } catch (err3) {
        console.log('0126 backfill paid_date: save falhou p/ ' + tx.id + ': ' + err3)
      }
    }

    console.log(
      '0126 backfill paid_date: atualizadas=' +
        updated +
        ' semFatura=' +
        skippedNoInvoice +
        ' faturaSemData=' +
        skippedNoInvoicePaidDate,
    )
  },
  (app) => {
    // Down: no-op deliberado (não remove paid_date já corrigido).
  },
)
