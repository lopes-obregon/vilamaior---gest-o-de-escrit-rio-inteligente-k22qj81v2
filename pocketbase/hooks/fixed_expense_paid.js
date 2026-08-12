onRecordAfterUpdateSuccess((e) => {
  var categoryGroup = e.record.getString('category_group')
  if (categoryGroup !== 'fixed_expense') return e.next()

  var oldPaidDate = e.record.original().getString('paid_date')
  var newPaidDate = e.record.getString('paid_date')

  if (oldPaidDate || !newPaidDate) return e.next()

  try {
    var hash = 'paid_' + e.record.id
    var existing = $app.findRecordsByFilter('transactions', 'source_hash = {:hash}', '', 1, 0, {
      hash: hash,
    })

    if (existing.length > 0) return e.next()

    var txCol = $app.findCollectionByNameOrId('transactions')
    var bankingTx = new Record(txCol)
    bankingTx.set('description', e.record.getString('description') + ' (Pago)')
    bankingTx.set('amount', e.record.get('amount') || 0)
    bankingTx.set('type', e.record.getString('type'))
    bankingTx.set('date', newPaidDate)
    bankingTx.set('category', e.record.getString('category') || '')
    bankingTx.set('category_group', 'banking')
    bankingTx.set('account_type', e.record.getString('account_type') || 'pj')
    bankingTx.set('is_active', true)
    bankingTx.set('source_hash', hash)
    bankingTx.set('created_by', e.record.getString('created_by'))
    $app.save(bankingTx)
  } catch (err) {
    $app.logger().error('fixed_expense_paid failed', 'id', e.record.id, 'error', String(err))
  }

  return e.next()
}, 'transactions')
