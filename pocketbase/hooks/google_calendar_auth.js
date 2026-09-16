routerAdd(
  'GET',
  '/backend/v1/google-calendar/auth-url',
  (e) => {
    try {
      const user = e.auth
      if (!user) return e.unauthorizedError('auth required')
      const role = user.getString('role')
      if (role !== 'admin') {
        return e.forbiddenError('Apenas administradores podem configurar o Google Calendar')
      }

      let envClientId = $os.getenv('GOOGLE_CLIENT_ID') || ''
      let clientId = envClientId

      // Se não houver no env, buscar na coleção google_calendar_config
      let configRec = null
      try {
        const configs = $app.findRecordsByFilter('google_calendar_config', '', '-created', 1, 0)
        if (configs && configs.length > 0) {
          configRec = configs[0]
          if (!clientId) {
            clientId = configRec.getString('client_id') || ''
          }
        }
      } catch (_) {}

      if (!clientId) {
        return e.badRequestError(
          'Google Client ID não configurado. Adicione o Client ID na tela de Integrações ou como variável de ambiente GOOGLE_CLIENT_ID.',
        )
      }

      // Determinar redirect_uri
      const reqQuery = e.requestInfo().query || {}
      let redirectUri = reqQuery.redirect_uri || ''
      if (!redirectUri) {
        let instanceUrl = $os.getenv('PB_INSTANCE_URL') || $os.getenv('SITE_URL') || ''
        if (instanceUrl.endsWith('/')) instanceUrl = instanceUrl.slice(0, -1)
        redirectUri = instanceUrl + '/backend/v1/google-calendar/callback'
      }

      const scopes = [
        'https://www.googleapis.com/auth/calendar.events',
        'https://www.googleapis.com/auth/calendar.readonly',
        'https://www.googleapis.com/auth/userinfo.email',
      ].join(' ')

      const stateData = {
        user_id: user.id,
        redirect_uri: redirectUri,
        ts: Date.now(),
        client_redirect: reqQuery.client_redirect || '',
      }
      const state =
        $security.sha256(JSON.stringify(stateData)) +
        '.' +
        encodeURIComponent(JSON.stringify(stateData))

      const authUrl =
        'https://accounts.google.com/o/oauth2/v2/auth?' +
        'client_id=' +
        encodeURIComponent(clientId) +
        '&redirect_uri=' +
        encodeURIComponent(redirectUri) +
        '&response_type=code' +
        '&scope=' +
        encodeURIComponent(scopes) +
        '&access_type=offline' +
        '&prompt=consent' +
        '&state=' +
        encodeURIComponent(state)

      return e.json(200, {
        auth_url: authUrl,
        redirect_uri: redirectUri,
        client_id_configured: true,
      })
    } catch (err) {
      $app.logger().error('Erro ao gerar URL de autorização Google', 'error', err.message)
      return e.json(500, { error: err.message || 'Erro ao gerar URL de autorização' })
    }
  },
  $apis.requireAuth(),
)
