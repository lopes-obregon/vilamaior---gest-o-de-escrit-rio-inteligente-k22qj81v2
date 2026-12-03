routerAdd(
  'POST',
  '/backend/v1/billing/transfer',
  (e) => {
    try {
      // Segurança: apenas admin/contador podem registrar transferências financeiras
      var callerRole = e.auth ? String(e.auth.getString('role') || '') : ''
      if (callerRole !== 'admin' && callerRole !== 'contador') {
        return e.forbiddenError(
          'Apenas admin ou contador podem registrar transferências financeiras.',
        )
      }

      var body = e.requestInfo().body || {}
      var amount = Number(body.amount)
      var transferType = body.type || 'prolabore'

      if (!amount || amount <= 0) return e.badRequestError('Valor invalido')
      if (transferType !== 'prolabore' && transferType !== 'distribuicao_lucros') {
        return e.badRequestError("Tipo deve ser 'prolabore' ou 'distribuicao_lucros'")
      }

      var date = body.date || new Date().toISOString().slice(0, 10)
      var txCol = $app.findCollectionByNameOrId('transactions')
      var label = transferType === 'prolabore' ? 'Pro-Labore' : 'Distribuicao de Lucros'

      var txOut = new Record(txCol)
      txOut.set('description', label + ' (PJ -> PF)')
      txOut.set('amount', amount)
      txOut.set('type', 'saida')
      txOut.set('date', date)
      txOut.set('category', label)
      txOut.set('category_group', 'banking')
      txOut.set('account_type', 'pj')
      txOut.set('created_by', e.auth ? e.auth.id : '')
      $app.save(txOut)

      var txIn = new Record(txCol)
      txIn.set('description', label + ' (Recebimento PF)')
      txIn.set('amount', amount)
      txIn.set('type', 'entrada')
      txIn.set('date', date)
      txIn.set('category', label)
      txIn.set('category_group', 'banking')
      txIn.set('account_type', 'pessoal')
      txIn.set('created_by', e.auth ? e.auth.id : '')
      $app.save(txIn)

      return e.json(200, {
        pj_transaction: txOut.id,
        pf_transaction: txIn.id,
        message: 'Transferencia registrada: saida no PJ e entrada no PF',
      })
    } catch (err) {
      return e.json(500, { error: 'Erro ao registrar transferencia: ' + String(err) })
    }
  },
  $apis.requireAuth(),
)
