/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // Correção de dados C1 -> C2 aprovada explicitamente pelo escritório (Vilamaior Contabilidade):
    // 1) Voltar as faturas FAT-202610 para status = "pendente", paid_date = "" e desativar transações indevidas vinculadas
    // 2) Corrigir o status da FAT-202608 (JAKSON): com paid_date 10/09 e pagamento registrado, status = "pago"
    // 3) NÃO tocar na baixa de abril do Veri nem na competência 09/2026

    // 1. Reverter faturas FAT-202610 (lote gerado em 26/10 com vencimento em 10/11)
    try {
      const octInvoices = app.findRecordsByFilter(
        'invoices',
        "invoice_number ~ 'FAT-202610'",
        'id',
        100,
        0,
      )

      for (let i = 0; i < octInvoices.length; i++) {
        const inv = octInvoices[i]
        const txId = inv.getString('transaction_id')

        inv.set('status', 'pendente')
        inv.set('paid_date', '')
        inv.set('transaction_id', '')
        app.save(inv)

        if (txId) {
          try {
            const tx = app.findRecordById('transactions', txId)
            tx.set('is_active', false)
            app.save(tx)
          } catch (_) {}
        }
      }
    } catch (err) {
      console.error(
        '[0096_reconcile_c1_c2_invoices_data] Erro ao reverter FAT-202610:',
        String(err),
      )
    }

    // 2. Corrigir FAT-202608 do JAKSON: invoice_number ~ 'FAT-202608-gflg8s'
    try {
      const jaksonInvoices = app.findRecordsByFilter(
        'invoices',
        "invoice_number ~ 'FAT-202608-gflg8s' || id = 'ne5ae2yic5h6y8u'",
        'id',
        10,
        0,
      )

      for (let j = 0; j < jaksonInvoices.length; j++) {
        const invJ = jaksonInvoices[j]
        invJ.set('status', 'pago')
        if (!invJ.getString('paid_date')) {
          invJ.set('paid_date', '2026-09-10 00:00:00.000Z')
        }
        const txIdJ = invJ.getString('transaction_id')
        if (txIdJ) {
          try {
            const txJ = app.findRecordById('transactions', txIdJ)
            if (!txJ.getBool('is_active')) {
              txJ.set('is_active', true)
              app.save(txJ)
            }
          } catch (_) {}
        }
        app.save(invJ)
      }
    } catch (err2) {
      console.error(
        '[0096_reconcile_c1_c2_invoices_data] Erro ao corrigir FAT-202608 JAKSON:',
        String(err2),
      )
    }
  },
  (app) => {
    // Revert / down: idempotente
  },
)
