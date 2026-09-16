// Sincronização automática para Google Calendar ao criar/atualizar/excluir appointment

onRecordAfterCreateSuccess('appointments', (e) => {
  try {
    const record = e.record
    if (!record) return

    // Se já veio do Google (tem google_event_id), não reenvia para evitar loop
    if (record.getString('google_event_id')) return

    let configRec = null
    try {
      const list = $app.findRecordsByFilter(
        'google_calendar_config',
        'status = "conectado"',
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

    // Refresh se necessário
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
          }
        } catch (_) {}
      }
    }

    const title = record.getString('title') || 'Compromisso'
    const description = record.getString('description') || ''
    const startDate = record.getString('start_date')
    const endDate = record.getString('end_date')

    if (!startDate || !endDate) return

    const eventBody = {
      summary: title,
      description:
        (description ? description + '\n\n' : '') + '— Criado via Sistema Vilamaior Contabilidade',
      start: {
        dateTime: startDate.indexOf('T') !== -1 ? startDate : startDate + 'T09:00:00Z',
      },
      end: {
        dateTime: endDate.indexOf('T') !== -1 ? endDate : endDate + 'T10:00:00Z',
      },
    }

    const res = $http.send({
      url:
        'https://www.googleapis.com/calendar/v3/calendars/' +
        encodeURIComponent(calendarId) +
        '/events',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + accessToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(eventBody),
      timeout: 15,
    })

    if (res.statusCode >= 200 && res.statusCode < 300) {
      const gEvent = res.json || {}
      record.set('google_event_id', gEvent.id || '')
      record.set('google_synced_at', new Date().toISOString())
      if (gEvent.htmlLink) {
        record.set('google_html_link', gEvent.htmlLink)
      }
      $app.save(record)
    } else {
      $app.logger().warn('Falha ao enviar novo evento ao Google Calendar', 'response', res.raw)
    }
  } catch (err) {
    $app
      .logger()
      .error('Erro no hook onRecordAfterCreateSuccess appointments', 'error', err.message)
  }
})

onRecordAfterUpdateSuccess('appointments', (e) => {
  try {
    const record = e.record
    if (!record) return

    const googleEventId = record.getString('google_event_id')
    if (!googleEventId) return

    let configRec = null
    try {
      const list = $app.findRecordsByFilter(
        'google_calendar_config',
        'status = "conectado"',
        '',
        1,
        0,
      )
      if (list && list.length > 0) configRec = list[0]
    } catch (_) {}

    if (!configRec || !configRec.getString('access_token')) return

    let accessToken = configRec.getString('access_token')
    const calendarId = configRec.getString('calendar_id') || 'primary'
    const status = record.getString('status')

    if (status === 'cancelado') {
      // Exclui do Google se cancelado
      try {
        $http.send({
          url:
            'https://www.googleapis.com/calendar/v3/calendars/' +
            encodeURIComponent(calendarId) +
            '/events/' +
            encodeURIComponent(googleEventId),
          method: 'DELETE',
          headers: { Authorization: 'Bearer ' + accessToken },
          timeout: 15,
        })
      } catch (_) {}
      return
    }

    const title = record.getString('title') || 'Compromisso'
    const description = record.getString('description') || ''
    const startDate = record.getString('start_date')
    const endDate = record.getString('end_date')

    if (!startDate || !endDate) return

    const eventBody = {
      summary: title,
      description:
        (description ? description + '\n\n' : '') +
        '— Atualizado via Sistema Vilamaior Contabilidade',
      start: {
        dateTime: startDate.indexOf('T') !== -1 ? startDate : startDate + 'T09:00:00Z',
      },
      end: {
        dateTime: endDate.indexOf('T') !== -1 ? endDate : endDate + 'T10:00:00Z',
      },
    }

    $http.send({
      url:
        'https://www.googleapis.com/calendar/v3/calendars/' +
        encodeURIComponent(calendarId) +
        '/events/' +
        encodeURIComponent(googleEventId),
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer ' + accessToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(eventBody),
      timeout: 15,
    })
  } catch (err) {
    $app
      .logger()
      .error('Erro no hook onRecordAfterUpdateSuccess appointments', 'error', err.message)
  }
})

onRecordAfterDeleteSuccess('appointments', (e) => {
  try {
    const record = e.record
    if (!record) return

    const googleEventId = record.getString('google_event_id')
    if (!googleEventId) return

    let configRec = null
    try {
      const list = $app.findRecordsByFilter(
        'google_calendar_config',
        'status = "conectado"',
        '',
        1,
        0,
      )
      if (list && list.length > 0) configRec = list[0]
    } catch (_) {}

    if (!configRec || !configRec.getString('access_token')) return

    const accessToken = configRec.getString('access_token')
    const calendarId = configRec.getString('calendar_id') || 'primary'

    $http.send({
      url:
        'https://www.googleapis.com/calendar/v3/calendars/' +
        encodeURIComponent(calendarId) +
        '/events/' +
        encodeURIComponent(googleEventId),
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + accessToken },
      timeout: 15,
    })
  } catch (err) {
    $app
      .logger()
      .error('Erro no hook onRecordAfterDeleteSuccess appointments', 'error', err.message)
  }
})
