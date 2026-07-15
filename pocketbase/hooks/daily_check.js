cronAdd('daily_document_check', '0 8 * * *', () => {
  const now = new Date()
  const limitDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
  const limitStr = limitDate.toISOString().replace('T', ' ').substring(0, 19)

  const documents = $app.findRecordsByFilter(
    'documents',
    `expiry_date != '' && expiry_date <= {:limitStr} && status = 'ativo'`,
    '-created',
    1000,
    0,
    { limitStr },
  )

  for (const doc of documents) {
    const notif = new Record($app.findCollectionByNameOrId('notifications'))
    const userId = doc.getString('client_id') || doc.getString('created_by')
    if (userId) {
      notif.set('user_id', userId)
      notif.set(
        'message',
        `Atenção: O documento '${doc.getString('name')}' expira nos próximos dias.`,
      )
      notif.set('type', 'expiry')
      notif.set('read', false)
      $app.save(notif)
    }
  }
})

cronAdd('weekly_productivity_check', '0 9 * * 1', () => {
  const now = new Date()

  const thisWeekStart = new Date(now)
  thisWeekStart.setDate(now.getDate() - 7)
  const lastWeekStart = new Date(now)
  lastWeekStart.setDate(now.getDate() - 14)

  const thisWeekStr = thisWeekStart.toISOString().slice(0, 10)
  const lastWeekStr = lastWeekStart.toISOString().slice(0, 10)
  const nowStr = now.toISOString().slice(0, 10)

  const users = $app.findRecordsByFilter(
    'users',
    "role = 'admin' || role = 'employee'",
    '',
    1000,
    0,
  )

  const tasksThisWeek = $app.findRecordsByFilter(
    'tasks',
    `status = 'concluido' && created >= {:start} && created <= {:end}`,
    '-created',
    1000,
    0,
    { start: thisWeekStr, end: nowStr + ' 23:59:59' },
  )
  const tasksLastWeek = $app.findRecordsByFilter(
    'tasks',
    `status = 'concluido' && created >= {:start} && created < {:end}`,
    '-created',
    1000,
    0,
    { start: lastWeekStr, end: thisWeekStr },
  )

  const apptsThisWeek = $app.findRecordsByFilter(
    'appointments',
    `status = 'concluido' && start_date >= {:start} && start_date <= {:end}`,
    '-created',
    1000,
    0,
    { start: thisWeekStr, end: nowStr },
  )
  const apptsLastWeek = $app.findRecordsByFilter(
    'appointments',
    `status = 'concluido' && start_date >= {:start} && start_date < {:end}`,
    '-created',
    1000,
    0,
    { start: lastWeekStr, end: thisWeekStr },
  )

  const docsThisWeek = $app.findRecordsByFilter(
    'documents',
    `created >= {:start} && created <= {:end}`,
    '-created',
    1000,
    0,
    { start: thisWeekStr + ' 00:00:00', end: nowStr + ' 23:59:59' },
  )
  const docsLastWeek = $app.findRecordsByFilter(
    'documents',
    `created >= {:start} && created < {:end}`,
    '-created',
    1000,
    0,
    { start: lastWeekStr + ' 00:00:00', end: thisWeekStr + ' 00:00:00' },
  )

  function calcScores(tasks, appts, docs, userIds) {
    const scores = {}
    userIds.forEach(function (id) {
      scores[id] = 0
    })
    tasks.forEach(function (t) {
      var uid = t.getString('assignee_id')
      if (scores[uid] !== undefined) scores[uid]++
    })
    appts.forEach(function (a) {
      var uid = a.getString('created_by')
      if (scores[uid] !== undefined) scores[uid]++
    })
    docs.forEach(function (d) {
      var uid = d.getString('created_by')
      if (scores[uid] !== undefined) scores[uid]++
    })
    return scores
  }

  var userIds = users.map(function (u) {
    return u.id
  })
  var scoresThisWeek = calcScores(tasksThisWeek, apptsThisWeek, docsThisWeek, userIds)
  var scoresLastWeek = calcScores(tasksLastWeek, apptsLastWeek, docsLastWeek, userIds)

  var sumThis = 0
  var sumLast = 0
  userIds.forEach(function (id) {
    sumThis += scoresThisWeek[id] || 0
    sumLast += scoresLastWeek[id] || 0
  })
  var avgThis = userIds.length > 0 ? sumThis / userIds.length : 0
  var avgLast = userIds.length > 0 ? sumLast / userIds.length : 0

  var admins = users.filter(function (u) {
    return u.getString('role') === 'admin'
  })
  if (admins.length === 0) return

  for (var i = 0; i < users.length; i++) {
    var user = users[i]
    var uid = user.id
    var scoreThis = scoresThisWeek[uid] || 0
    var scoreLast = scoresLastWeek[uid] || 0

    var belowThis = avgThis > 0 && scoreThis < avgThis * 0.5
    var belowLast = avgLast > 0 && scoreLast < avgLast * 0.5

    if (belowThis && belowLast) {
      var userName = user.getString('name') || user.getString('email')
      var message =
        'Alerta de Produtividade: O colaborador ' +
        userName +
        ' apresentou desempenho abaixo da média nas últimas 2 semanas. Considere uma reunião de feedback ou capacitação.'

      for (var j = 0; j < admins.length; j++) {
        var adminId = admins[j].id
        var existing = $app.findRecordsByFilter(
          'notifications',
          'user_id = {:uid} && type = {:type}',
          '-created',
          50,
          0,
          { uid: adminId, type: 'performance_alert' },
        )
        var alreadyNotified = false
        for (var k = 0; k < existing.length; k++) {
          if (existing[k].getString('message') === message) {
            alreadyNotified = true
            break
          }
        }
        if (!alreadyNotified) {
          var notif = new Record($app.findCollectionByNameOrId('notifications'))
          notif.set('user_id', adminId)
          notif.set('message', message)
          notif.set('type', 'performance_alert')
          notif.set('read', false)
          $app.save(notif)
        }
      }
    }
  }
})
