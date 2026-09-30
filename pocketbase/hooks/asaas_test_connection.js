// Endpoint para testar conexão com a API do Asaas
// Realiza chamada leve: GET /v3/customers?limit=1 com o access_token configurado

routerAdd(
  'POST',
  '/backend/v1/asaas/test-connection',
  (e) => {
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('auth required')

    const body = e.requestInfo().body || {}

    // Buscar credenciais salvas em office_settings
    let office = null
    try {
      const records = $app.findRecordsByFilter('office_settings', '', '-created', 1, 0)
      if (records && records.length > 0) office = records[0]
    } catch (_) {}

    let baseUrl = (body.base_url || (office ? office.getString('asaas_base_url') : '')).trim()
    let apiKey = (body.api_key || '').trim()

    // Se a chave não veio no body ou veio mascarada, usar a salva
    if (!apiKey || apiKey.startsWith('***')) {
      apiKey = office ? office.getString('asaas_api_key') : ''
    }

    if (baseUrl.endsWith('/')) {
      baseUrl = baseUrl.slice(0, -1)
    }

    if (!baseUrl) {
      return e.json(400, {
        success: false,
        message: 'A URL base da API do Asaas não foi informada.',
      })
    }

    if (!apiKey) {
      return e.json(400, {
        success: false,
        message: 'A chave de API (access_token) do Asaas não foi informada.',
      })
    }

    const testUrl = `${baseUrl}/v3/customers?limit=1`

    try {
      const res = $http.send({
        url: testUrl,
        method: 'GET',
        headers: {
          access_token: apiKey,
          'User-Agent': 'OVila-GestaoEscritorio/1.0',
        },
        timeout: 15,
      })

      if (res.statusCode === 200) {
        const json = res.json || {}
        const total = typeof json.totalCount === 'number' ? json.totalCount : null
        return e.json(200, {
          success: true,
          status_code: 200,
          total_customers_in_asaas: total,
          message:
            'Conexão com a API do Asaas estabelecida com sucesso! Autenticação válida e endpoint operacional.',
        })
      }

      if (res.statusCode === 401) {
        return e.json(200, {
          success: false,
          status_code: 401,
          message:
            'Chave de API inválida (HTTP 401: Unauthorized). Verifique o token de acesso gerado no painel do Asaas.',
        })
      }

      if (res.statusCode === 403) {
        return e.json(200, {
          success: false,
          status_code: 403,
          message:
            'Acesso negado (HTTP 403: Forbidden). Verifique as permissões da chave ou parâmetros da conta Asaas.',
        })
      }

      let errorDetail = ''
      try {
        const errJson = res.json || {}
        if (Array.isArray(errJson.errors) && errJson.errors.length > 0) {
          errorDetail = errJson.errors.map((it) => it.description || it.code).join('; ')
        }
      } catch (_) {}

      return e.json(200, {
        success: false,
        status_code: res.statusCode,
        message: `O Asaas retornou HTTP ${res.statusCode}${errorDetail ? ': ' + errorDetail : '. Verifique a URL e credenciais.'}`,
      })
    } catch (err) {
      return e.json(200, {
        success: false,
        message: `Falha na requisição ao Asaas: ${err?.message || 'Erro de rede ou timeout'}.`,
      })
    }
  },
  $apis.requireAuth(),
)
