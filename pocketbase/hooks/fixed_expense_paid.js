onRecordAfterUpdateSuccess((e) => {
  var categoryGroup = e.record.getString('category_group')
  if (categoryGroup !== 'fixed_expense') return e.next()

  var oldPaidDate = e.record.original().getString('paid_date')
  var newPaidDate = e.record.getString('paid_date')

  // Only trigger when paid_date is newly set (was empty, now populated)
  if (oldPaidDate || !newPaidDate) return e.next()

  try {
    var txCol = $app.findCollectionByNameOrId('transactions')

    // 1. Realize transaction in Movimentações (Banking)
    var paidHash = 'paid_' + e.record.id
    var existingPaid = $app.findRecordsByFilter('transactions', 'source_hash = {:hash}', '', 1, 0, {
      hash: paidHash,
    })

    if (existingPaid.length === 0) {
      var bankingTx = new Record(txCol)
      bankingTx.set('description', e.record.getString('description') + ' (Pago)')
      bankingTx.set('amount', e.record.get('amount') || 0)
      bankingTx.set('type', e.record.getString('type') || 'saida')
      bankingTx.set('date', newPaidDate)
      bankingTx.set('category', e.record.getString('category') || '')
      bankingTx.set('category_group', 'banking')
      bankingTx.set('account_type', e.record.getString('account_type') || 'pj')
      bankingTx.set('is_active', true)
      bankingTx.set('source_hash', paidHash)
      bankingTx.set('created_by', e.record.getString('created_by'))
      $app.save(bankingTx)
    }

    // 2. Automated Recurring Cycle: Renew fixed account for next period
    var renewHash = 'renew_' + e.record.id
    var existingRenew = $app.findRecordsByFilter(
      'transactions',
      'source_hash = {:hash}',
      '',
      1,
      0,
      {
        hash: renewHash,
      },
    )

    // Determine interval months based on frequency
    var freq = e.record.getString('frequency') || 'mensal'
    var monthsToAdd = 1
    if (freq === 'trimestral') monthsToAdd = 3
    else if (freq === 'semestral') monthsToAdd = 6
    else if (freq === 'anual') monthsToAdd = 12

    var currentDateStr = e.record.getString('date')
    var currentDate = currentDateStr ? new Date(currentDateStr) : new Date()
    var nextDate = new Date(currentDate)
    var originalDay = currentDate.getDate()

    nextDate.setMonth(nextDate.getMonth() + monthsToAdd)
    if (nextDate.getDate() !== originalDay) {
      nextDate.setDate(0)
    }
    var nextDateStr = nextDate.toISOString().slice(0, 10)

    var parentId = e.record.getString('parent_transaction_id') || e.record.id

    // Duplication Prevention: Check if future cycle already exists for parent_transaction_id & nextDate
    var existingFuture = $app.findRecordsByFilter(
      'transactions',
      'parent_transaction_id = {:pid} && date = {:date} && is_active = true',
      '',
      1,
      0,
      { pid: parentId, date: nextDateStr },
    )

    if (existingRenew.length === 0 && existingFuture.length === 0) {
      var nextTx = new Record(txCol)
      nextTx.set('description', e.record.getString('description'))
      nextTx.set('amount', e.record.get('amount') || 0) // Inherit last known value (editable in UI)
      nextTx.set('type', e.record.getString('type') || 'saida')
      nextTx.set('date', nextDateStr)
      nextTx.set('category', e.record.getString('category') || '')
      nextTx.set('category_group', 'fixed_expense')
      nextTx.set('account_type', e.record.getString('account_type') || 'pj')
      nextTx.set('frequency', freq)
      nextTx.set('is_active', true)
      nextTx.set('paid_date', '') // Pending for next month
      nextTx.set('parent_transaction_id', parentId)
      nextTx.set('source_hash', renewHash)
      nextTx.set('created_by', e.record.getString('created_by'))
      $app.save(nextTx)
    }
  } catch (err) {
    $app.logger().error('fixed_expense_paid failed', 'id', e.record.id, 'error', String(err))
  }

  return e.next()
}, 'transactions')
