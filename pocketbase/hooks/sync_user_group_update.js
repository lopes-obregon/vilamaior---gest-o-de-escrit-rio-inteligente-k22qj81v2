onRecordAfterUpdateSuccess((e) => {
  const newGrupoId = e.record.getString('grupo_id')
  const oldGrupoId = e.record.original().getString('grupo_id')

  if (newGrupoId === oldGrupoId) return e.next()

  try {
    if (oldGrupoId) {
      var oldMembers = $app.findRecordsByFilter(
        'group_members',
        'group_id = {:groupId} && client_id = {:clientId}',
        '',
        100,
        0,
        { groupId: oldGrupoId, clientId: e.record.id },
      )
      for (var i = 0; i < oldMembers.length; i++) {
        $app.delete(oldMembers[i])
      }
    }

    if (newGrupoId) {
      var existing = $app.findRecordsByFilter(
        'group_members',
        'group_id = {:groupId} && client_id = {:clientId}',
        '',
        1,
        0,
        { groupId: newGrupoId, clientId: e.record.id },
      )
      if (existing.length === 0) {
        var col = $app.findCollectionByNameOrId('group_members')
        var record = new Record(col)
        record.set('group_id', newGrupoId)
        record.set('client_id', e.record.id)
        $app.save(record)
      }
    }
  } catch (err) {
    $app
      .logger()
      .error('sync group_members on update failed', 'id', e.record.id, 'error', err.message)
  }

  return e.next()
}, 'users')
