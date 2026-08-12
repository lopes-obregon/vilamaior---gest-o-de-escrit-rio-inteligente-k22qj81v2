onRecordAfterUpdateSuccess((e) => {
  var isGlobal = e.record.getBool('is_global')
  var groupId = e.record.getString('group_id')
  if (!isGlobal || !groupId) return e.next()

  var valueChanged = e.record.get('value') !== e.record.original().get('value')
  var startChanged =
    e.record.getString('start_date') !== e.record.original().getString('start_date')
  var endChanged = e.record.getString('end_date') !== e.record.original().getString('end_date')
  var statusChanged = e.record.getString('status') !== e.record.original().getString('status')

  if (!valueChanged && !startChanged && !endChanged && !statusChanged) return e.next()

  try {
    var replicated = $app.findRecordsByFilter(
      'contracts',
      'parent_contract_id = {:pid}',
      '',
      1000,
      0,
      { pid: e.record.id },
    )

    var startDate = e.record.getString('start_date')
    var endDate = e.record.getString('end_date')
    var value = e.record.get('value') || 0
    var status = e.record.getString('status') || 'ativo'

    for (var i = 0; i < replicated.length; i++) {
      replicated[i].set('start_date', startDate)
      replicated[i].set('end_date', endDate)
      replicated[i].set('value', value)
      replicated[i].set('status', status)
      $app.saveNoValidate(replicated[i])
    }
  } catch (err) {
    $app
      .logger()
      .error('contract_group_replicate_update failed', 'id', e.record.id, 'error', String(err))
  }

  return e.next()
}, 'contracts')
