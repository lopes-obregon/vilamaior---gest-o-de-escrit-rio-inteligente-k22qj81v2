cronAdd('generate_fixed_expenses', '0 6 * * *', () => {
  try {
    var templates = $app.findRecordsByFilter(
      'transactions',
      "category_group = 'fixed_expense' && is_active = true && parent_transaction_id = null",
      '',
      1000,
      0,
    )

    var txCol = $app.findCollectionByNameOrId('transactions')
    var now = new Date()
    var year = now.getFullYear()

    for (var i = 0; i < templates.length; i++) {
      var template = templates[i]
      var templateDateStr = template.getString('date')
      var templateDate = templateDateStr ? new Date(templateDateStr) : now
      var dueDay = templateDate.getDate()
      if (dueDay > 28) dueDay = 28

      for (var month = 0; month < 12; month++) {
        var instanceDate = new Date(year, month, dueDay)
        var dateStr = instanceDate.toISOString().slice(0, 10)

        var existing = $app.findRecordsByFilter(
          'transactions',
          'parent_transaction_id = {:pid} && date = {:date}',
          '',
          1,
          0,
          { pid: template.id, date: dateStr },
        )

        if (existing.length === 0) {
          var inst = new Record(txCol)
          inst.set('description', template.getString('description'))
          inst.set('amount', template.get('amount') || 0)
          inst.set('type', template.getString('type'))
          inst.set('date', dateStr)
          inst.set('category', template.getString('category') || '')
          inst.set('category_group', 'fixed_expense')
          inst.set('account_type', template.getString('account_type') || 'pj')
          inst.set('frequency', template.getString('frequency') || 'mensal')
          inst.set('is_active', true)
          inst.set('parent_transaction_id', template.id)
          inst.set('created_by', template.getString('created_by'))
          $app.save(inst)
        }
      }
    }
  } catch (err) {
    $app.logger().error('generate_fixed_expenses failed', 'error', String(err))
  }
})
