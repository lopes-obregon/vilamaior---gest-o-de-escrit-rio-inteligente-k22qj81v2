/**
 * OnRecordListRequest hook for `invoices`.
 *
 * Before returning the invoice list to the client, this hook promotes every
 * invoice that is "pendente" but past its due_date to "em_atraso", so the
 * displayed status always reflects reality. It also exposes a manual
 * /backend/v1/billing/mark-overdue route that does the same promotion in bulk
 * (used by the frontend notification flow).
 */
onRecordListRequest((e) => {
  // onRecordListRequest fires for EVERY collection; the second argument of the
  // registration is a priority, not a collection filter. Guard explicitly so
  // the overdue promotion only runs for `invoices` and never touches other
  // collections (which would make findRecordsByFilter fail/behave oddly).
  if (e.collection?.name !== 'invoices') {
    e.next()
    return
  }
  try {
    var todayStr = new Date().toISOString().slice(0, 10)
    // Find overdue pending invoices: status pendente AND due_date < today.
    var overdue = $app.findRecordsByFilter(
      'invoices',
      "status = 'pendente' && due_date != '' && due_date < {:today}",
      '-created',
      500,
      0,
      { today: todayStr },
    )
    for (var i = 0; i < overdue.length; i++) {
      var inv = overdue[i]
      inv.set('status', 'em_atraso')
      $app.save(inv)
    }
  } catch (err) {
    console.error('[invoices_overdue]', String(err))
  }
  e.next()
})

// Manual trigger used by the frontend before loading the notification counts,
// so the counts are accurate even on the very first load of the day.
routerAdd(
  'POST',
  '/backend/v1/billing/mark-overdue',
  (e) => {
    try {
      var todayStr = new Date().toISOString().slice(0, 10)
      var overdue = $app.findRecordsByFilter(
        'invoices',
        "status = 'pendente' && due_date != '' && due_date < {:today}",
        '-created',
        1000,
        0,
        { today: todayStr },
      )
      var count = 0
      for (var i = 0; i < overdue.length; i++) {
        var inv = overdue[i]
        inv.set('status', 'em_atraso')
        $app.save(inv)
        count++
      }
      return e.json(200, { updated: count })
    } catch (err) {
      return e.json(500, { error: 'Erro ao marcar atrasadas: ' + String(err) })
    }
  },
  $apis.requireAuth(),
)
