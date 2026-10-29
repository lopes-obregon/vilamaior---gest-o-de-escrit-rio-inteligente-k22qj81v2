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
      var totalInvoiceAmount = invoice.get('amount') || 0
      var paidAmount = body.amount !== undefined ? Number(body.amount) : totalInvoiceAmount
      if (isNaN(paidAmount) || paidAmount <= 0) paidAmount = totalInvoiceAmount
      var paymentMethod = body.payment_method || body.paymentMethod || 'Pix'

      var isPartial = paidAmount < totalInvoiceAmount
      var newStatus = isPartial ? 'parcial' : 'pago'

      var txCol = $app.findCollectionByNameOrId('transactions')
      var tx = new Record(txCol)
      tx.set(
        'description',
        'Recebimento (' +
          paymentMethod +
          ') - Fatura ' +
          invoice.getString('invoice_number') +
          (isPartial ? ' (Parcial)' : ''),
      )
      tx.set('amount', paidAmount)
      tx.set('type', 'entrada')
      tx.set('date', paidDate)
      tx.set('category', 'Honorarios')
      tx.set('category_group', 'contract_revenue')
      tx.set('account_type', 'pj')
      tx.set('created_by', e.auth ? e.auth.id : '')
      tx.set('is_active', true)
      $app.save(tx)
      var txId = tx.id

      invoice.set('status', newStatus)
      invoice.set('paid_date', paidDate)
      invoice.set('transaction_id', txId)
      $app.save(invoice)

      return e.json(200, {
        invoice_id: invoice.id,
        transaction_id: txId,
        status: newStatus,
        paid_date: paidDate,
        paid_amount: paidAmount,
        payment_method: paymentMethod,
        message: isPartial
          ? 'Pagamento parcial de R$ ' +
            paidAmount.toFixed(2) +
            ' registrado. Fatura mantida em aberto parcial.'
          : 'Fatura quitada integralmente e receita registrada.',
      })
    } catch (err) {
      return e.json(500, { error: 'Erro ao processar pagamento: ' + String(err) })
    }
  },
  $apis.requireAuth(),
)
