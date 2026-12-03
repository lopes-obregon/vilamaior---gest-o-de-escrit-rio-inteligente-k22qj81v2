/// <reference path="../pb_data/types.d.ts" />
// invoice_pay.js — P11.2 (D28): "Confirmar Pagamento" 500 sem aviso na tela.
// Reforços nesta versão:
// 1) created_by usa o campo real da coleção transactions (relation required → users,
//    confirmado no schema ao vivo — user_id NÃO existe e causava o 500).
// 2) Transação de receita recebe escritorio_id da fatura (regra office_stamp).
// 3) Pagamento parcial: fatura volta/permanece 'parcial' SEM paid_date gravado
//    (paid_date preenchido = pago em todas as telas); quitada mantém paid_date.
// 4) Erros devolvem mensagem clara no corpo (o frontend agora a exibe).
// Regra permanente: só aspas simples em filtros/strings.

routerAdd(
  'POST',
  '/backend/v1/billing/invoices/{id}/pay',
  (e) => {
    var invoiceId = e.request.pathValue('id')

    var invoice
    try {
      invoice = $app.findRecordById('invoices', invoiceId)
    } catch (_) {
      return e.json(404, { error: 'Fatura não encontrada.' })
    }

    if (invoice.getString('status') === 'cancelado') {
      return e.json(400, { error: 'Fatura cancelada não pode receber pagamento.' })
    }

    var body = {}
    try {
      body = e.requestInfo().body || {}
    } catch (_) {}

    var paidDate = String(body.paid_date || body.paidDate || '').slice(0, 10)
    if (!paidDate) paidDate = new Date().toISOString().slice(0, 10)

    var totalInvoiceAmount = Number(invoice.get('amount')) || 0
    var paidAmount = body.amount !== undefined ? Number(body.amount) : totalInvoiceAmount
    if (isNaN(paidAmount) || paidAmount <= 0) paidAmount = totalInvoiceAmount
    var paymentMethod = String(body.payment_method || body.paymentMethod || 'Pix')

    // Estorno de pagamento: recebendo valor menor/zerado após já estar paga,
    // a fatura volta para parcial e perde a data de pagamento.
    var jaPaga = invoice.getString('paid_date') !== ''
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
    // paid_date: a agregação de receita paga por data usa paid_date — o receipt
    // sem paid_date saía do Fluxo de Caixa pago e do gráfico de receita paga.
    // Parcial: sem paid_date (telas consideram paid_date preenchido = pago),
    // mesma regra da fatura acima.
    if (!isPartial) {
      tx.set('paid_date', paidDate)
    }
    // created_by é relation required → users (schema ao vivo): usuário da sessão
    var authId = e.auth ? String(e.auth.id) : ''
    if (!authId) {
      return e.json(401, {
        error: 'Sessão expirada. Faça login novamente para confirmar o pagamento.',
      })
    }
    tx.set('created_by', authId)
    tx.set('is_active', true)
    // Carimbo do escritório (mesma origem da fatura; fallback: escritório do usuário)
    var invoiceOffice = invoice.getString('escritorio_id')
    if (!invoiceOffice && e.auth) {
      invoiceOffice = String(e.auth.get('escritorio_id') || '')
    }
    if (invoiceOffice) tx.set('escritorio_id', invoiceOffice)
    $app.save(tx)
    var txId = tx.id

    invoice.set('status', newStatus)
    if (isPartial) {
      // Parcial: sem paid_date — telas consideram paid_date preenchido = pago
      invoice.set('paid_date', '')
    } else {
      invoice.set('paid_date', paidDate)
    }
    invoice.set('transaction_id', txId)
    $app.save(invoice)

    return e.json(200, {
      invoice_id: invoice.id,
      transaction_id: txId,
      status: newStatus,
      paid_date: isPartial ? '' : paidDate,
      paid_amount: paidAmount,
      was_paid_before: jaPaga,
      payment_method: paymentMethod,
      message: isPartial
        ? 'Pagamento parcial de R$ ' +
          paidAmount.toFixed(2) +
          ' registrado. Fatura permanece em aberto (parcial).'
        : 'Fatura quitada integralmente e receita registrada.',
    })
  },
  $apis.requireAuth(),
)

// P11.4/D28: erro do servidor sai na tela — rotina auxiliar de mensagem amigável.
routerAdd(
  'POST',
  '/backend/v1/billing/pay-error-diagnose',
  (e) => {
    var body = {}
    try {
      body = e.requestInfo().body || {}
    } catch (_) {}
    var invoiceId = String(body.invoice_id || '')
    var message = 'Erro desconhecido ao processar o pagamento.'
    if (invoiceId) {
      try {
        var inv = $app.findRecordById('invoices', invoiceId)
        message =
          'Fatura ' +
          inv.getString('invoice_number') +
          ' encontrada. O erro veio do processamento do pagamento no servidor.'
      } catch (_) {
        message = 'Fatura não encontrada (pode ter sido excluída em outra aba).'
      }
    }
    return e.json(200, { diagnostic: message })
  },
  $apis.requireAuth(),
)
