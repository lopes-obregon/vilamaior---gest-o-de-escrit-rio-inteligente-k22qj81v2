routerAdd(
  'GET',
  '/backend/v1/google-calendar/status',
  (e) => {
    try {
      const user = e.auth
      if (!user) return e.unauthorizedError('auth required')

      let envClientId = $os.getenv('GOOGLE_CLIENT_ID') || ''
      let envClientSecret = $os.getenv('GOOGLE_CLIENT_SECRET') || ''

      let configRec = null
      try {
        const configs = $app.findRecordsByFilter('google_calendar_config', '', '-created', 1, 0)
        if (configs && configs.length > 0) {
          configRec = configs[0]
        }
      } catch (_) {}

      const hasClientId = !!(envClientId || (configRec && configRec.getString('client_id')))
      const hasClientSecret = !!(
        envClientSecret ||
        (configRec && configRec.getString('client_secret'))
      )
      const isOAuthConfigured = hasClientId && hasClientSecret

      let status = 'desconectado'
      let connectedEmail = ''
      let lastSync = ''
      let lastError = ''
      let calendarId = 'primary'
      let autoSync = true
      let expiryDate = ''
      let isTokenExpired = false

      if (configRec) {
        status = configRec.getString('status') || 'desconectado'
        connectedEmail = configRec.getString('connected_email') || ''
        lastSync = configRec.getString('last_sync') || ''
        lastError = configRec.getString('last_error') || ''
        calendarId = configRec.getString('calendar_id') || 'primary'
        autoSync = configRec.getBool('auto_sync')
        expiryDate = configRec.getString('expiry_date') || ''

        const accessToken = configRec.getString('access_token') || ''
        const refreshToken = configRec.getString('refresh_token') || ''

        if (accessToken) {
          if (expiryDate) {
            const expTime = new Date(expiryDate).getTime()
            if (Date.now() > expTime - 60000) {
              if (refreshToken) {
                // Token expirou mas pode renovar via refresh
                status = 'conectado'
                isTokenExpired = true
              } else {
                status = 'expirado'
              }
            }
          }
        } else {
          status = 'desconectado'
        }
      }

      let instanceUrl = $os.getenv('PB_INSTANCE_URL') || $os.getenv('SITE_URL') || ''
      if (instanceUrl.endsWith('/')) instanceUrl = instanceUrl.slice(0, -1)
      const callbackUrl = instanceUrl + '/backend/v1/google-calendar/callback'

      // Buscar contagem de compromissos sincronizados
      let syncedCount = 0
      try {
        const syncedAppts = $app.findRecordsByFilter(
          'appointments',
          'google_event_id != ""',
          '',
          1000,
          0,
        )
        syncedCount = syncedAppts ? syncedAppts.length : 0
      } catch (_) {}

      return e.json(200, {
        configured: isOAuthConfigured,
        has_client_id: hasClientId,
        has_client_secret: hasClientSecret,
        using_env_credentials: !!(envClientId && envClientSecret),
        status: status,
        connected_email: connectedEmail,
        calendar_id: calendarId,
        last_sync: lastSync,
        last_error: lastError,
        auto_sync: autoSync,
        synced_appointments_count: syncedCount,
        callback_url: callbackUrl,
        is_token_expired: isTokenExpired,
      })
    } catch (err) {
      $app.logger().error('Erro ao consultar status Google Calendar', 'error', err.message)
      return e.json(500, { error: err.message })
    }
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/google-calendar/credentials',
  (e) => {
    try {
      const user = e.auth
      if (!user) return e.unauthorizedError('auth required')
      if (user.getString('role') !== 'admin') {
        return e.forbiddenError('Apenas administradores podem atualizar as credenciais do Google')
      }

      const body = e.requestInfo().body || {}
      const clientId = (body.client_id || '').trim()
      const clientSecret = (body.client_secret || '').trim()

      const configCol = $app.findCollectionByNameOrId('google_calendar_config')
      let configRec = null
      try {
        const list = $app.findRecordsByFilter('google_calendar_config', '', '-created', 1, 0)
        if (list && list.length > 0) configRec = list[0]
      } catch (_) {}

      if (!configRec) {
        configRec = new Record(configCol)
        configRec.set('status', 'desconectado')
        configRec.set('auto_sync', true)
        configRec.set('calendar_id', 'primary')
      }

      if (clientId) configRec.set('client_id', clientId)
      if (clientSecret) configRec.set('client_secret', clientSecret)

      $app.save(configRec)

      return e.json(200, {
        success: true,
        message: 'Credenciais salvas com sucesso. Você já pode conectar a conta Google.',
      })
    } catch (err) {
      $app.logger().error('Erro ao salvar credenciais Google', 'error', err.message)
      return e.json(500, { error: err.message })
    }
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/google-calendar/disconnect',
  (e) => {
    try {
      const user = e.auth
      if (!user) return e.unauthorizedError('auth required')
      if (user.getString('role') !== 'admin') {
        return e.forbiddenError('Apenas administradores podem desconectar o Google Calendar')
      }

      try {
        const list = $app.findRecordsByFilter('google_calendar_config', '', '-created', 1, 0)
        if (list && list.length > 0) {
          const rec = list[0]
          const oldEmail = rec.getString('connected_email')
          rec.set('access_token', '')
          rec.set('refresh_token', '')
          rec.set('expiry_date', '')
          rec.set('connected_email', '')
          rec.set('status', 'desconectado')
          rec.set('sync_token', '')
          rec.set('last_error', '')
          $app.save(rec)

          // Registrar no log
          try {
            const logsCol = $app.findCollectionByNameOrId('google_calendar_sync_logs')
            const logRec = new Record(logsCol)
            logRec.set('direction', 'bidirectional')
            logRec.set('status', 'aviso')
            logRec.set(
              'details',
              'Google Calendar desconectado manualmente pelo gestor (conta anterior: ' +
                (oldEmail || 'n/a') +
                ')',
            )
            $app.save(logRec)
          } catch (_) {}
        }
      } catch (_) {}

      return e.json(200, { success: true, message: 'Google Calendar desconectado com sucesso.' })
    } catch (err) {
      $app.logger().error('Erro ao desconectar Google Calendar', 'error', err.message)
      return e.json(500, { error: err.message })
    }
  },
  $apis.requireAuth(),
)
