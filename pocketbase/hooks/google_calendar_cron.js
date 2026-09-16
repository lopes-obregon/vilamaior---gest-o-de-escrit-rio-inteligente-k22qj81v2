// Job periódico para sincronização incremental da agenda do Google (a cada 20 minutos)

cronAdd('google_calendar_cron_sync', '*/20 * * * *', () => {
  try {
    let configRec = null
    try {
      const list = $app.findRecordsByFilter(
        'google_calendar_config',
        'status = "conectado" && auto_sync = true',
        '',
        1,
        0,
      )
      if (list && list.length > 0) configRec = list[0]
    } catch (_) {}

    if (!configRec || !configRec.getString('access_token')) return

    let accessToken = configRec.getString('access_token')
    const refreshToken = configRec.getString('refresh_token')
    const expiryDate = configRec.getString('expiry_date')
    const calendarId = configRec.getString('calendar_id') || 'primary'
    const clientId = $os.getenv('GOOGLE_CLIENT_ID') || configRec.getString('client_id')
    const clientSecret = $os.getenv('GOOGLE_CLIENT_SECRET') || configRec.getString('client_secret')

    // Renovação se expirado
    if (expiryDate && Date.now() > new Date(expiryDate).getTime() - 60000) {
      if (refreshToken && clientId && clientSecret) {
        try {
          const refRes = $http.send({
            url: 'https://oauth2.googleapis.com/token',
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body:
              'client_id=' +
              encodeURIComponent(clientId) +
              '&client_secret=' +
              encodeURIComponent(clientSecret) +
              '&refresh_token=' +
              encodeURIComponent(refreshToken) +
              '&grant_type=refresh_token',
            timeout: 15,
          })
          if (refRes.statusCode >= 200 && refRes.statusCode < 300) {
            accessToken = refRes.json?.access_token || accessToken
            configRec.set('access_token', accessToken)
            configRec.set(
              'expiry_date',
              new Date(Date.now() + (refRes.json?.expires_in || 3600) * 1000).toISOString(),
            )
            $app.save(configRec)
          } else {
            configRec.set('status', 'expirado')
            configRec.set('last_error', 'Cron: Token expirado, renovação falhou.')
            $app.save(configRec)
            return
          }
        } catch (e) {
          return
        }
      } else {
        return
      }
    }

    let pulledCount = 0

    // Buscar eventos recentes e futuros
    const timeMin = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    const timeMax = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString()

    const listUrl =
      'https://www.googleapis.com/calendar/v3/calendars/' +
      encodeURIComponent(calendarId) +
      '/events?timeMin=' +
      encodeURIComponent(timeMin) +
      '&timeMax=' +
      encodeURIComponent(timeMax) +
      '&singleEvents=true&orderBy=startTime&maxResults=50'

    const listRes = $http.send({
      url: listUrl,
      method: 'GET',
      headers: { Authorization: 'Bearer ' + accessToken },
      timeout: 25,
    })

    if (listRes.statusCode >= 200 && listRes.statusCode < 300) {
      const items = listRes.json?.items || []
      const apptCol = $app.findCollectionByNameOrId('appointments')

      for (let i = 0; i < items.length; i++) {
        const ev = items[i]
        const gId = ev.id
        if (!gId || ev.status === 'cancelled') continue

        let startIso = ''
        let endIso = ''
        if (ev.start?.dateTime) startIso = new Date(ev.start.dateTime).toISOString()
        else if (ev.start?.date) startIso = new Date(ev.start.date + 'T08:00:00Z').toISOString()

        if (ev.end?.dateTime) endIso = new Date(ev.end.dateTime).toISOString()
        else if (ev.end?.date) endIso = new Date(ev.end.date + 'T18:00:00Z').toISOString()

        if (!startIso) startIso = new Date().toISOString()
        if (!endIso) endIso = new Date(Date.now() + 3600000).toISOString()

        const summary = ev.summary || '(Sem título - Google)'
        const desc = ev.description || ''

        let existing = null
        try {
          const matches = $app.findRecordsByFilter(
            'appointments',
            'google_event_id = "' + gId + '"',
            '',
            1,
            0,
          )
          if (matches && matches.length > 0) existing = matches[0]
        } catch (_) {}

        if (existing) {
          let chg = false
          if (existing.getString('title') !== summary) {
            existing.set('title', summary)
            chg = true
          }
          if (existing.getString('start_date') !== startIso) {
            existing.set('start_date', startIso)
            chg = true
          }
          if (existing.getString('end_date') !== endIso) {
            existing.set('end_date', endIso)
            chg = true
          }
          existing.set('google_synced_at', new Date().toISOString())
          if (chg) {
            $app.save(existing)
            pulledCount++
          }
        } else {
          const newAppt = new Record(apptCol)
          newAppt.set('title', summary)
          newAppt.set('description', desc)
          newAppt.set('start_date', startIso)
          newAppt.set('end_date', endIso)
          newAppt.set('status', 'agendado')
          newAppt.set('google_event_id', gId)
          newAppt.set('google_synced_at', new Date().toISOString())
          if (ev.htmlLink) newAppt.set('google_html_link', ev.htmlLink)
          $app.save(newAppt)
          pulledCount++
        }
      }

      configRec.set('last_sync', new Date().toISOString())
      $app.save(configRec)

      if (pulledCount > 0) {
        try {
          const logsCol = $app.findCollectionByNameOrId('google_calendar_sync_logs')
          const logRec = new Record(logsCol)
          logRec.set('direction', 'inbound')
          logRec.set('status', 'sucesso')
          logRec.set('events_pulled', pulledCount)
          logRec.set(
            'details',
            'Sync automático cron: ' + pulledCount + ' eventos sincronizados do Google.',
          )
          $app.save(logRec)
        } catch (_) {}
      }
    }
  } catch (err) {
    $app.logger().error('Erro no cron google_calendar_cron_sync', 'error', err.message)
  }
})
