onRecordAfterCreateSuccess((e) => {
  const grupoId = e.record.getString('grupo_id')
  if (!grupoId) return e.next()

  try {
    const existing = $app.findRecordsByFilter(
      'group_members',
      'group_id = {:groupId} && client_id = {:clientId}',
      '',
      1,
      0,
      { groupId: grupoId, clientId: e.record.id },
    )

    if (existing.length === 0) {
      const col = $app.findCollectionByNameOrId('group_members')
      const record = new Record(col)
      record.set('group_id', grupoId)
      record.set('client_id', e.record.id)
      $app.save(record)
    }
  } catch (err) {
    $app
      .logger()
      .error('sync group_members on create failed', 'id', e.record.id, 'error', err.message)
  }

  return e.next()
}, 'users')
