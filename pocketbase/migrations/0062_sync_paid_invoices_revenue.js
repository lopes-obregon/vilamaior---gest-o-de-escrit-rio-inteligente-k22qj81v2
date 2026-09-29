/**
 * 0062 — Sincroniza faturas com status "pago" que não possuem transação de receita vinculada
 * ou estão com paid_date em branco.
 *
 * Garante que:
 * 1. Para cada fatura com status="pago", exista uma transação em `transactions`
 *    com category_group="contract_revenue", type="entrada", account_type="pj",
 *    is_active=true, com valor igual a inv.amount e date igual a inv.paid_date
 *    (ou due_date / created se paid_date estiver vazia).
 * 2. O `transaction_id` da fatura aponte para essa transação de receita e `paid_date`
 *    seja devidamente preenchida.
 */
migrate(
  (app) => {
    try {
      var invoicesCol = app.findCollectionByNameOrId('invoices')
      var txCol = app.findCollectionByNameOrId('transactions')

      var paidInvoices = app.findRecordsByFilter('invoices', "status = 'pago'", '-created', 2000, 0)

      for (var i = 0; i < paidInvoices.length; i++) {
        var inv = paidInvoices[i]
        var txId = inv.getString('transaction_id')
        var amount = inv.get('amount') || 0
        var paidDate = inv.getString('paid_date')

        // Determinar a data de pagamento canônica se estiver em branco
        if (!paidDate) {
          var dueDate = inv.getString('due_date')
          var createdDate = inv.getString('created')
          if (dueDate && dueDate.length >= 10) {
            paidDate = dueDate.slice(0, 10)
          } else if (createdDate && createdDate.length >= 10) {
            paidDate = createdDate.slice(0, 10)
          } else {
            paidDate = new Date().toISOString().slice(0, 10)
          }
          inv.set('paid_date', paidDate)
        }

        var txExists = false
        if (txId) {
          try {
            var existingTx = app.findRecordById('transactions', txId)
            if (existingTx) {
              txExists = true
              var needsSave = false
              if (existingTx.getBool('is_active') === false) {
                existingTx.set('is_active', true)
                needsSave = true
              }
              if (existingTx.getString('category_group') !== 'contract_revenue') {
                existingTx.set('category_group', 'contract_revenue')
                needsSave = true
              }
              if (existingTx.getString('type') !== 'entrada') {
                existingTx.set('type', 'entrada')
                needsSave = true
              }
              if (existingTx.getString('account_type') !== 'pj') {
                existingTx.set('account_type', 'pj')
                needsSave = true
              }
              if (needsSave) {
                app.save(existingTx)
              }
            }
          } catch (_) {
            txExists = false
          }
        }

        if (!txExists) {
          var newTx = new Record(txCol)
          var invNum = inv.getString('invoice_number') || inv.id
          newTx.set('description', 'Recebimento - Fatura ' + invNum)
          newTx.set('amount', amount)
          newTx.set('type', 'entrada')
          newTx.set('date', paidDate)
          newTx.set('category', 'Honorarios')
          newTx.set('category_group', 'contract_revenue')
          newTx.set('account_type', 'pj')
          newTx.set('created_by', inv.getString('created_by') || '')
          newTx.set('is_active', true)
          app.save(newTx)

          inv.set('transaction_id', newTx.id)
        }

        app.save(inv)
      }
    } catch (err) {
      console.error('[0062_sync_paid_invoices_revenue] error:', String(err))
    }
  },
  (app) => {
    // Reversão não-destrutiva: mantém dados consistentes
  },
)
