routerAdd('GET', '/backend/v1/google-calendar/callback', (e) => {
  try {
    const query = e.requestInfo().query || {}
    const code = query.code || ''
    const error = query.error || ''
    const stateRaw = query.state || ''

    let clientRedirect = ''
    let expectedRedirectUri = ''
    if (stateRaw) {
      try {
        const parts = stateRaw.split('.')
        if (parts.length >= 2) {
          const jsonStr = decodeURIComponent(parts.slice(1).join('.'))
          const parsed = JSON.parse(jsonStr)
          clientRedirect = parsed.client_redirect || ''
          expectedRedirectUri = parsed.redirect_uri || ''
        }
      } catch (_) {}
    }

    if (error) {
      $app.logger().warn('OAuth Google retornou erro no callback', 'error', error)
      let htmlErr = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Erro de Conexão Google</title></head>
        <body style="font-family:sans-serif;padding:40px;text-align:center;background:#f8fafc;color:#1e293b">
          <h2 style="color:#e11d48">Erro na autorização do Google Calendar</h2>
          <p>O Google retornou o seguinte erro: <strong>${error}</strong></p>
          <p><a href="/#/integracoes" style="color:#1d4ed8;font-weight:bold">Voltar para o sistema</a></p>
        </body></html>`
      return e.html(400, htmlErr)
    }

    if (!code) {
      return e.badRequestError('Código de autorização não fornecido pelo Google.')
    }

    let envClientId = $os.getenv('GOOGLE_CLIENT_ID') || ''
    let envClientSecret = $os.getenv('GOOGLE_CLIENT_SECRET') || ''
    let clientId = envClientId
    let clientSecret = envClientSecret

    let configRec = null
    try {
      const configs = $app.findRecordsByFilter('google_calendar_config', '', '-created', 1, 0)
      if (configs && configs.length > 0) {
        configRec = configs[0]
        if (!clientId) clientId = configRec.getString('client_id') || ''
        if (!clientSecret) clientSecret = configRec.getString('client_secret') || ''
      }
    } catch (_) {}

    if (!clientId || !clientSecret) {
      let htmlMissing = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Configuração Ausente</title></head>
        <body style="font-family:sans-serif;padding:40px;text-align:center;background:#f8fafc;color:#1e293b">
          <h2 style="color:#e11d48">Client ID ou Client Secret ausente</h2>
          <p>Cadastre as credenciais do Google na aba de Integrações.</p>
          <p><a href="/#/integracoes" style="color:#1d4ed8;font-weight:bold">Voltar para o sistema</a></p>
        </body></html>`
      return e.html(400, htmlMissing)
    }

    let redirectUri = expectedRedirectUri
    if (!redirectUri) {
      let instanceUrl = $os.getenv('PB_INSTANCE_URL') || $os.getenv('SITE_URL') || ''
      if (instanceUrl.endsWith('/')) instanceUrl = instanceUrl.slice(0, -1)
      redirectUri = instanceUrl + '/backend/v1/google-calendar/callback'
    }

    // Troca code por tokens via $http.send
    const tokenPayload =
      'code=' +
      encodeURIComponent(code) +
      '&client_id=' +
      encodeURIComponent(clientId) +
      '&client_secret=' +
      encodeURIComponent(clientSecret) +
      '&redirect_uri=' +
      encodeURIComponent(redirectUri) +
      '&grant_type=authorization_code'

    const tokenRes = $http.send({
      url: 'https://oauth2.googleapis.com/token',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: tokenPayload,
      timeout: 25,
    })

    if (tokenRes.statusCode < 200 || tokenRes.statusCode >= 300) {
      $app
        .logger()
        .error(
          'Falha ao trocar code por token no Google',
          'status',
          tokenRes.statusCode,
          'body',
          tokenRes.raw,
        )
      let htmlFail = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Falha na autenticação</title></head>
        <body style="font-family:sans-serif;padding:40px;text-align:center;background:#f8fafc;color:#1e293b">
          <h2 style="color:#e11d48">Falha ao obter credenciais do Google</h2>
          <p>O Google recusou a troca de token. Detalhe: ${tokenRes.raw}</p>
          <p><a href="/#/integracoes" style="color:#1d4ed8;font-weight:bold">Voltar para Integrações</a></p>
        </body></html>`
      return e.html(400, htmlFail)
    }

    const tokenData = tokenRes.json || {}
    const accessToken = tokenData.access_token || ''
    const refreshToken = tokenData.refresh_token || ''
    const expiresIn = tokenData.expires_in || 3600
    const expiryDate = new Date(Date.now() + expiresIn * 1000).toISOString()

    // Obter email da conta conectada via userinfo
    let connectedEmail = ''
    try {
      const userInfoRes = $http.send({
        url: 'https://www.googleapis.com/oauth2/v2/userinfo',
        method: 'GET',
        headers: {
          Authorization: 'Bearer ' + accessToken,
        },
        timeout: 15,
      })
      if (userInfoRes.statusCode >= 200 && userInfoRes.statusCode < 300) {
        connectedEmail = userInfoRes.json?.email || ''
      }
    } catch (uiErr) {
      $app.logger().warn('Não foi possível obter email do perfil Google', 'error', uiErr.message)
    }

    // Persistir na coleção google_calendar_config
    const configCol = $app.findCollectionByNameOrId('google_calendar_config')
    let recToSave = configRec
    if (!recToSave) {
      recToSave = new Record(configCol)
    }

    recToSave.set('access_token', accessToken)
    if (refreshToken) {
      recToSave.set('refresh_token', refreshToken)
    }
    recToSave.set('expiry_date', expiryDate)
    recToSave.set('status', 'conectado')
    recToSave.set('calendar_id', 'primary')
    if (connectedEmail) {
      recToSave.set('connected_email', connectedEmail)
    }
    recToSave.set('last_sync', new Date().toISOString())
    recToSave.set('last_error', '')
    recToSave.set('auto_sync', true)
    $app.save(recToSave)

    // Registrar no log de auditoria
    try {
      const logsCol = $app.findCollectionByNameOrId('google_calendar_sync_logs')
      const logRec = new Record(logsCol)
      logRec.set('direction', 'bidirectional')
      logRec.set('status', 'sucesso')
      logRec.set(
        'details',
        'Google Calendar conectado com sucesso para a conta: ' + (connectedEmail || 'primária'),
      )
      $app.save(logRec)
    } catch (_) {}

    // Redirecionamento amigável para a tela do frontend
    let targetUrl = clientRedirect || '/#/integracoes'
    if (!targetUrl.startsWith('http') && !targetUrl.startsWith('/')) {
      targetUrl = '/#/' + targetUrl
    }

    let htmlSuccess = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Conectado ao Google Calendar</title>
      <meta http-equiv="refresh" content="2;url=${targetUrl}">
      <script>
        window.opener && window.opener.postMessage({ type: 'GOOGLE_CALENDAR_CONNECTED', email: '${connectedEmail}' }, '*');
        setTimeout(function(){ window.location.href = '${targetUrl}'; }, 1500);
      </script>
      </head>
      <body style="font-family:sans-serif;padding:50px;text-align:center;background:#f8fafc;color:#1e293b">
        <div style="max-width:500px;margin:0 auto;background:#fff;padding:30px;border-radius:12px;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1);border:1px solid #e2e8f0">
          <div style="color:#059669;font-size:48px;margin-bottom:12px">✓</div>
          <h2 style="color:#0f172a;margin:0 0 8px 0">Google Calendar Conectado!</h2>
          <p style="color:#64748b;margin:0 0 20px 0">Conta vinculada: <strong>${connectedEmail || 'Principal'}</strong></p>
          <p style="font-size:13px;color:#94a3b8">Redirecionando de volta para o sistema...</p>
          <p><a href="${targetUrl}" style="display:inline-block;background:#0284c7;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600;font-size:14px">Voltar para o Sistema</a></p>
        </div>
      </body></html>`

    return e.html(200, htmlSuccess)
  } catch (err) {
    $app.logger().error('Erro no callback do Google Calendar', 'error', err.message)
    return e.html(
      500,
      `<!DOCTYPE html><html><body><h2>Erro interno no callback</h2><p>${err.message}</p></body></html>`,
    )
  }
})
