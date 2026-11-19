// invoices_overdue.js — marca faturas pendentes vencidas como 'em_atraso' (cron 06:00).
//
// FUSO: "hoje" é o dia no fuso do escritório America/Campo_Grande (UTC-4, sem horário
// de verão), NUNCA o dia UTC — uma fatura vencida em 30/11 às 23h só é marcada em
// atraso quando virar o dia 01/12 no fuso local.

cronAdd('invoices_overdue_mark', '0 6 * * *', () => {
  const now = new Date()

  // Data local YYYY-MM-DD no fuso do escritório (inline: JSVM não expõe helpers
  // de nível de topo dentro de callbacks).
  let todayStr = ''
  try {
    todayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Campo_Grande',
    }).format(now)
  } catch (_) {
    todayStr = new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString().slice(0, 10)
  }

  let updated = 0
  let checked = 0
  try {
    // Filtros PocketBase: SEMPRE aspas simples em literais de string.
    const pendentes = $app.findRecordsByFilter('invoices', "status = 'pendente'", '-due_date', 0, 0)
    for (const inv of pendentes) {
      checked++
      const rawDue = String(inv.getString('due_date') || '').slice(0, 10)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDue)) continue
      // Compara YYYY-MM-DD (dia civil) — vencida só quando due_date < hoje local
      if (rawDue < todayStr) {
        inv.set('status', 'em_atraso')
        $app.save(inv)
        updated++
      }
    }
  } catch (err) {
    console.log('[invoices_overdue] erro ao marcar atrasos:', err)
  }

  if (checked > 0 || updated > 0) {
    console.log(
      '[invoices_overdue] hoje(local)=' +
        todayStr +
        ' checadas=' +
        checked +
        ' marcadas=' +
        updated,
    )
  }
})
