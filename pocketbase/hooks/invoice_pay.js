routerAdd(
  'POST',
  '/backend/v1/billing/invoices/{id}/pay',
  (e) => {
    try {
      var invoiceId = e.request.pathValue('id')
      var invoice = $app.findRecordById('invoices', invoiceId)

      var body = {}
      try {
        body = e.requestInfo().body || {}
      } catch (_) {}

      var paidDate = body.paid_date || body.paidDate || new Date().toISOString().slice(0, 10)
      var amount = invoice.get('amount') || 0
      var existingTxId = invoice.getString('transaction_id')

      var txId = existingTxId
      if (txId) {
        try {
          var existingTx = $app.findRecordById('transactions', txId)
          existingTx.set('is_active', true)
          existingTx.set('date', paidDate)
          $app.save(existingTx)
        } catch (_) {
          txId = ''
        }
      }

      if (!txId) {
        var txCol = $app.findCollectionByNameOrId('transactions')
        var tx = new Record(txCol)
        tx.set('description', 'Recebimento - Fatura ' + invoice.getString('invoice_number'))
        tx.set('amount', amount)
        tx.set('type', 'entrada')
        tx.set('date', paidDate)
        tx.set('category', 'Honorarios')
        tx.set('category_group', 'contract_revenue')
        tx.set('account_type', 'pj')
        tx.set('created_by', e.auth ? e.auth.id : '')
        tx.set('is_active', true)
        $app.save(tx)
        txId = tx.id
      }

      // C2: Recalcula o status da fatura no mesmo ato:
      // Se há pagamento registrado, status DEVE ser "pago"
      invoice.set('status', 'pago')
      invoice.set('paid_date', paidDate)
      invoice.set('transaction_id', txId)
      $app.save(invoice)

      return e.json(200, {
        invoice_id: invoice.id,
        transaction_id: txId,
        status: 'pago',
        paid_date: paidDate,
        message: 'Fatura paga e receita registrada no contexto PJ',
      })
    } catch (err) {
      return e.json(500, { error: 'Erro ao processar pagamento: ' + String(err) })
    }
  },
  $apis.requireAuth(),
)
