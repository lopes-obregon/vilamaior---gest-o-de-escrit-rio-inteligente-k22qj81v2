// Endpoint para testar conexão com a API do Banco Inter
// Realiza autenticação OAuth v2 (client_credentials) com escopos de boleto e pix
// POST /backend/v1/inter/test-connection

routerAdd(
  'POST',
  '/backend/v1/inter/test-connection',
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

    let baseUrl = (body.base_url || (office ? office.getString('inter_base_url') : '')).trim()
    let clientId = (body.client_id || (office ? office.getString('inter_client_id') : '')).trim()
    let clientSecret = (body.client_secret || '').trim()
    let certPem = (body.cert_pem || '').trim()
    let keyPem = (body.key_pem || '').trim()

    if (!clientSecret || clientSecret.startsWith('***')) {
      clientSecret = office ? office.getString('inter_client_secret') : ''
    }
    if (!certPem || certPem.startsWith('***')) {
      certPem = office ? office.getString('inter_cert_pem') : ''
    }
    if (!keyPem || keyPem.startsWith('***')) {
      keyPem = office ? office.getString('inter_key_pem') : ''
    }

    if (baseUrl.endsWith('/')) {
      baseUrl = baseUrl.slice(0, -1)
    }

    if (!baseUrl) {
      return e.json(400, {
        success: false,
        message: 'A URL base da API do Banco Inter não foi informada.',
      })
    }

    if (!clientId) {
      return e.json(400, {
        success: false,
        message: 'O Client ID do Banco Inter não foi informado.',
      })
    }

    if (!clientSecret) {
      return e.json(400, {
        success: false,
        message: 'O Client Secret do Banco Inter não foi informado.',
      })
    }

    if (!certPem || !keyPem) {
      return e.json(400, {
        success: false,
        message:
          'Certificado público (PEM) e chave privada (PEM) são obrigatórios para a autenticação mTLS do Banco Inter.',
      })
    }

    // Validações básicas de formato PEM
    if (!certPem.includes('BEGIN CERTIFICATE') && !certPem.includes('CERTIFICATE')) {
      return e.json(400, {
        success: false,
        message:
          'O conteúdo do certificado deve estar no formato PEM (ex: -----BEGIN CERTIFICATE-----).',
      })
    }
    if (!keyPem.includes('KEY')) {
      return e.json(400, {
        success: false,
        message:
          'O conteúdo da chave privada deve estar no formato PEM (ex: -----BEGIN PRIVATE KEY----- ou RSA).',
      })
    }

    const tokenUrl = `${baseUrl}/oauth/v2/token`
    const scopes =
      'boleto-cobranca.read boleto-cobranca.write cob.read cob.write pix.read pix.write'
    const formParams = `grant_type=client_credentials&client_id=${encodeURIComponent(clientId)}&client_secret=${encodeURIComponent(clientSecret)}&scope=${encodeURIComponent(scopes)}`

    try {
      const res = $http.send({
        url: tokenUrl,
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'OVila-GestaoEscritorio/1.0',
        },
        body: formParams,
        timeout: 20,
      })

      if (res.statusCode === 200) {
        const json = res.json || {}
        const tokenType = json.token_type || 'Bearer'
        const expiresIn = json.expires_in || 3600
        const scope = json.scope || scopes

        // Atualizar last_sync em office_settings
        if (office) {
          try {
            office.set('inter_last_sync', new Date().toISOString())
            $app.save(office)
          } catch (_) {}
        }

        return e.json(200, {
          success: true,
          status_code: 200,
          token_type: tokenType,
          expires_in: expiresIn,
          scope: scope,
          message:
            'Conexão com a API do Banco Inter estabelecida com sucesso! Autenticação OAuth v2 e credenciais validadas.',
        })
      }

      if (res.statusCode === 401) {
        return e.json(200, {
          success: false,
          status_code: 401,
          message:
            'Credenciais inválidas (HTTP 401). Verifique o Client ID e Client Secret gerados na aplicação do Banco Inter.',
        })
      }

      if (res.statusCode === 403) {
        return e.json(200, {
          success: false,
          status_code: 403,
          message:
            'Acesso negado (HTTP 403). Verifique se sua aplicação possui permissões para os escopos de Cobrança e Pix.',
        })
      }

      let errorDetail = ''
      try {
        const errJson = res.json || {}
        if (errJson.error_description) {
          errorDetail = errJson.error_description
        } else if (errJson.error) {
          errorDetail = errJson.error
        } else if (errJson.title || errJson.detail) {
          errorDetail = `${errJson.title || ''}: ${errJson.detail || ''}`
        }
      } catch (_) {}

      // O Inter responde 400 sem corpo quando a requisição chega SEM o certificado
      // digital (mTLS obrigatório, inclusive no /oauth/v2/token). A JSVM do PocketBase
      // não suporta anexar certificado de cliente ao $http.send, então esse caso é
      // esperado mesmo com credenciais corretas — a mensagem precisa explicar isso.
      let genericMessage
      if (errorDetail) {
        genericMessage = `O Banco Inter retornou HTTP ${res.statusCode}: ${errorDetail}`
      } else {
        genericMessage = `O Banco Inter retornou HTTP ${res.statusCode} sem detalhes adicionais. Causa mais provável: o Banco Inter exige certificado digital (mTLS) em TODAS as chamadas — inclusive na geração do token OAuth — e a plataforma ainda não consegue anexar o certificado às requisições. Por isso o teste falha mesmo com Client ID e Client Secret corretos. Recomendação: utilize o Asaas como provedor de cobrança enquanto essa limitação existir.`
      }

      return e.json(200, {
        success: false,
        status_code: res.statusCode,
        message: genericMessage,
      })
    } catch (err) {
      return e.json(200, {
        success: false,
        message: `Falha na requisição ao Banco Inter: ${err?.message || 'Erro de rede ou timeout'}. Verifique se a URL base está acessível.`,
      })
    }
  },
  $apis.requireAuth(),
)
