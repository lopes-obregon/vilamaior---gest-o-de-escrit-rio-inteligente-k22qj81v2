// Teste de conexão do WhatsApp (Meta Cloud API ou Gateway próprio)
// Quando provider = "none", retorna status claro "estrutura pronta — aguardando conexão"

routerAdd(
  'POST',
  '/backend/v1/whatsapp/test-connection',
  (e) => {
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('auth required')

    const body = e.requestInfo().body || {}
    const provider = body.provider || 'none'

    if (provider === 'none') {
      return e.json(200, {
        success: true,
        provider: 'none',
        connected: false,
        status: 'ready_for_connection',
        message:
          'Estrutura pronta — aguardando conexão futura. O webhook e a triagem do Ô Vila estão operacionais em modo passivo.',
      })
    }

    if (provider === 'meta_cloud') {
      const phoneId = (body.phone_number_id || '').trim()
      const token = (body.api_token || '').trim()

      if (!phoneId || !token) {
        return e.json(400, {
          success: false,
          provider: 'meta_cloud',
          message: 'Informe o Phone Number ID e o Token da Meta Cloud API para testar.',
        })
      }

      try {
        const res = $http.send({
          url: `https://graph.facebook.com/v19.0/${phoneId}`,
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          timeout: 10,
        })

        if (res.statusCode >= 200 && res.statusCode < 300) {
          const data = res.json || {}
          return e.json(200, {
            success: true,
            provider: 'meta_cloud',
            connected: true,
            message: `Conexão validada com sucesso! Número verificado: ${data.display_phone_number || phoneId}`,
            data: data,
          })
        } else {
          return e.json(200, {
            success: false,
            provider: 'meta_cloud',
            connected: false,
            message: `Meta API retornou HTTP ${res.statusCode}. Verifique o token e as permissões de WhatsApp Business.`,
          })
        }
      } catch (err) {
        return e.json(200, {
          success: false,
          provider: 'meta_cloud',
          connected: false,
          message: `Falha na requisição à Meta Cloud API: ${err?.message || 'Erro de rede'}.`,
        })
      }
    }

    if (provider === 'gateway') {
      const apiUrl = (body.api_url || '').trim()
      const token = (body.api_token || '').trim()
      const instance = (body.instance_name || '').trim()

      if (!apiUrl) {
        return e.json(400, {
          success: false,
          provider: 'gateway',
          message: 'Informe a URL do Gateway para testar.',
        })
      }

      try {
        const testUrl =
          apiUrl.replace(/\/+$/, '') +
          (instance ? `/instance/fetchInstances?instanceName=${instance}` : '')
        const headers = { 'User-Agent': 'Vilamaior-WhatsApp-Gateway-Tester/1.0' }
        if (token) headers['apikey'] = token

        const res = $http.send({
          url: testUrl || apiUrl,
          method: 'GET',
          headers: headers,
          timeout: 10,
        })

        if (res.statusCode >= 200 && res.statusCode < 400) {
          return e.json(200, {
            success: true,
            provider: 'gateway',
            connected: true,
            message: `Gateway respondeu com sucesso (HTTP ${res.statusCode}). Instância comunicando normalmente.`,
          })
        } else {
          return e.json(200, {
            success: false,
            provider: 'gateway',
            connected: false,
            message: `Gateway retornou HTTP ${res.statusCode}. Verifique a URL e a API key.`,
          })
        }
      } catch (err) {
        return e.json(200, {
          success: false,
          provider: 'gateway',
          connected: false,
          message: `Falha de conexão com o Gateway: ${err?.message || 'Host inacessível'}.`,
        })
      }
    }

    return e.json(400, { error: 'Provedor desconhecido' })
  },
  $apis.requireAuth(),
)
