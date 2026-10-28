/**
 * OnRecordListRequest hook for `invoices`.
 *
 * Before returning the invoice list to the client, this hook promotes every
 * invoice that is "pendente" but past its due_date to "em_atraso", so the
 * displayed status always reflects reality. It also exposes a manual
 * /backend/v1/billing/mark-overdue route that does the same promotion in bulk
 * (used by the frontend notification flow).
 */
onRecordsListRequest((e) => {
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
      try {
        var inv = overdue[i]
        var rawDue = inv.getString('due_date') || ''
        if (rawDue) {
          var parsedDate = new Date(rawDue)
          if (isNaN(parsedDate.getTime())) {
            console.warn('[invoices_overdue] Invalid due_date on invoice ' + inv.id + ': ' + rawDue)
            continue
          }
        }
        inv.set('status', 'em_atraso')
        $app.save(inv)
      } catch (itemErr) {
        console.error(
          '[invoices_overdue] Erro ao processar fatura individual ' +
            (overdue[i] && overdue[i].id) +
            ':',
          String(itemErr),
        )
      }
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
        try {
          var inv = overdue[i]
          var rawDue = inv.getString('due_date') || ''
          if (rawDue) {
            var parsedDate = new Date(rawDue)
            if (isNaN(parsedDate.getTime())) {
              console.warn(
                '[invoices_overdue mark-overdue] Data invalida na fatura ' + inv.id + ': ' + rawDue,
              )
              continue
            }
          }
          inv.set('status', 'em_atraso')
          $app.save(inv)
          count++
        } catch (singleErr) {
          console.error(
            '[invoices_overdue mark-overdue] Erro na fatura ' + (overdue[i] && overdue[i].id) + ':',
            String(singleErr),
          )
        }
      }
      return e.json(200, { updated: count })
    } catch (err) {
      return e.json(500, { error: 'Erro ao marcar atrasadas: ' + String(err) })
    }
  },
  $apis.requireAuth(),
)

// C3: Rotina diária agendada para atualizar status de faturas vencidas
// Roda todos os dias às 00:05 para garantir sincronismo permanente no banco
cronAdd('daily_invoice_overdue_check', '5 0 * * *', () => {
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
    for (var i = 0; i < overdue.length; i++) {
      try {
        var inv = overdue[i]
        inv.set('status', 'em_atraso')
        $app.save(inv)
      } catch (err) {
        console.error(
          '[daily_invoice_overdue_cron] Erro ao atualizar fatura ' + overdue[i].id + ':',
          String(err),
        )
      }
    }
  } catch (err) {
    console.error('[daily_invoice_overdue_cron] Falha geral:', String(err))
  }
})
