cronAdd('generate_fixed_expenses', '0 6 * * *', () => {
  try {
    var templates = $app.findRecordsByFilter(
      'transactions',
      "category_group = 'fixed_expense' && is_active = true && (parent_transaction_id = null || parent_transaction_id = '')",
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
        var instanceDate = new Date(Date.UTC(year, month, dueDay, 0, 0, 0))
        var datePrefix = instanceDate.toISOString().slice(0, 10)
        var comp = datePrefix.slice(0, 7) // YYYY-MM
        var sourceHash = 'fixed_' + template.id + '_' + comp

        // Verificação estrita por source_hash OU (parent + competência YYYY-MM) independentemente de is_active
        var existing = $app.findRecordsByFilter(
          'transactions',
          'source_hash = {:sh} || (parent_transaction_id = {:pid} && date ~ {:comp})',
          '',
          1,
          0,
          { sh: sourceHash, pid: template.id, comp: comp },
        )

        if (existing.length === 0) {
          var inst = new Record(txCol)
          inst.set('description', template.getString('description'))
          inst.set('amount', template.get('amount') || 0)
          inst.set('type', 'saida')
          inst.set('date', datePrefix + ' 00:00:00.000Z')
          inst.set('category', template.getString('category') || 'Custo')
          inst.set('category_group', 'fixed_expense')
          inst.set('account_type', template.getString('account_type') || 'pj')
          inst.set('frequency', template.getString('frequency') || 'mensal')
          inst.set('is_active', true)
          inst.set('parent_transaction_id', template.id)
          inst.set('source_hash', sourceHash)
          inst.set('created_by', template.getString('created_by'))
          $app.save(inst)
        }
      }
    }
  } catch (err) {
    $app.logger().error('generate_fixed_expenses failed', 'error', String(err))
  }
})
