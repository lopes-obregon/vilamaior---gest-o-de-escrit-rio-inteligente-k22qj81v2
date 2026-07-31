onRecordAfterUpdateSuccess((e) => {
  var newVal = e.record.getBool('is_responsavel_financeiro')
  var oldVal = e.record.original().getBool('is_responsavel_financeiro')
  if (newVal === oldVal) return e.next()
  if (!newVal) return e.next()

  try {
    var groupId = e.record.getString('group_id')
    var members = $app.findRecordsByFilter(
      'group_members',
      'group_id = {:gid} && id != {:id}',
      '',
      100,
      0,
      { gid: groupId, id: e.record.id },
    )
    for (var i = 0; i < members.length; i++) {
      if (members[i].getBool('is_responsavel_financeiro')) {
        members[i].set('is_responsavel_financeiro', false)
        $app.saveNoValidate(members[i])
      }
    }
  } catch (err) {
    $app.logger().error('financial_resp_update failed', 'id', e.record.id, 'error', String(err))
  }

  return e.next()
}, 'group_members')
