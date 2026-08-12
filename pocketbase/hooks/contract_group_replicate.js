onRecordAfterCreateSuccess((e) => {
  var isGlobal = e.record.getBool('is_global')
  var groupId = e.record.getString('group_id')
  if (!isGlobal || !groupId) return e.next()

  try {
    var members = $app.findRecordsByFilter('group_members', 'group_id = {:gid}', '', 1000, 0, {
      gid: groupId,
    })

    var contractsCol = $app.findCollectionByNameOrId('contracts')
    var startDate = e.record.getString('start_date')
    var endDate = e.record.getString('end_date')
    var value = e.record.get('value') || 0
    var status = e.record.getString('status') || 'ativo'

    for (var i = 0; i < members.length; i++) {
      var clientId = members[i].getString('client_id')

      var existingIndividual = $app.findRecordsByFilter(
        'contracts',
        'client_id = {:cid} && group_id = {:gid} && is_global = false && parent_contract_id = ""',
        '',
        1,
        0,
        { cid: clientId, gid: groupId },
      )

      if (existingIndividual.length > 0) continue

      var replicated = $app.findRecordsByFilter(
        'contracts',
        'client_id = {:cid} && parent_contract_id = {:pid}',
        '',
        1,
        0,
        { cid: clientId, pid: e.record.id },
      )

      if (replicated.length === 0) {
        var c = new Record(contractsCol)
        c.set('client_id', clientId)
        c.set('group_id', groupId)
        c.set('start_date', startDate)
        c.set('end_date', endDate)
        c.set('value', value)
        c.set('is_global', false)
        c.set('status', status)
        c.set('parent_contract_id', e.record.id)
        $app.save(c)
      }
    }
  } catch (err) {
    $app.logger().error('contract_group_replicate failed', 'id', e.record.id, 'error', String(err))
  }

  return e.next()
}, 'contracts')
