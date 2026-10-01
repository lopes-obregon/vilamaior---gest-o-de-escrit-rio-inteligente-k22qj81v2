// Endpoint para obter e salvar configurações do Banco Inter de forma segura
// GET /backend/v1/inter/config: retorna base_url, masked_client_id, masked_client_secret, has_cert, has_key, pix_key, environment, configured, default_provider
// POST /backend/v1/inter/config: salva base_url, client_id, client_secret (se enviado), cert_pem, key_pem, pix_key, environment, default_provider

routerAdd(
  'GET',
  '/backend/v1/inter/config',
  (e) => {
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('auth required')

    let office = null
    try {
      const records = $app.findRecordsByFilter('office_settings', '', '-created', 1, 0)
      if (records && records.length > 0) {
        office = records[0]
      }
    } catch (err) {
      console.log('Erro ao buscar office_settings para Inter config:', err)
    }

    const rawBaseUrl = office ? office.getString('inter_base_url') : ''
    const rawClientId = office ? office.getString('inter_client_id') : ''
    const rawClientSecret = office ? office.getString('inter_client_secret') : ''
    const rawCertPem = office ? office.getString('inter_cert_pem') : ''
    const rawKeyPem = office ? office.getString('inter_key_pem') : ''
    const rawPixKey = office ? office.getString('inter_pix_key') : ''
    const rawAccountNumber = office ? office.getString('inter_account_number') : ''
    const rawEnv = office ? office.getString('inter_environment') : ''
    const lastSync = office ? office.getString('inter_last_sync') : ''
    const defaultProvider = office
      ? office.getString('default_payment_provider') || 'asaas'
      : 'asaas'

    const asaasBaseUrl = office ? office.getString('asaas_base_url') : ''
    const asaasApiKey = office ? office.getString('asaas_api_key') : ''
    const isAsaasConfigured = Boolean(asaasBaseUrl && asaasApiKey)

    const hasClientId = Boolean(rawClientId && rawClientId.trim().length > 0)
    const hasClientSecret = Boolean(rawClientSecret && rawClientSecret.trim().length > 0)
    const hasCert = Boolean(rawCertPem && rawCertPem.trim().length > 0)
    const hasKey = Boolean(rawKeyPem && rawKeyPem.trim().length > 0)

    let maskedSecret = ''
    if (hasClientSecret) {
      const trimmed = rawClientSecret.trim()
      maskedSecret = trimmed.length > 8 ? '***' + trimmed.slice(-6) : '***'
    }

    const isInterConfigured = Boolean(
      rawBaseUrl && hasClientId && hasClientSecret && hasCert && hasKey,
    )

    return e.json(200, {
      base_url: rawBaseUrl || 'https://cdpj.partners.bancointer.com.br',
      client_id: rawClientId || '',
      masked_client_secret: maskedSecret,
      has_client_secret: hasClientSecret,
      has_cert: hasCert,
      has_key: hasKey,
      pix_key: rawPixKey || '',
      account_number: rawAccountNumber || '',
      environment: rawEnv || (rawBaseUrl.includes('sandbox') ? 'sandbox' : 'production'),
      configured: isInterConfigured,
      last_sync: lastSync || '',
      default_payment_provider: defaultProvider,
      is_asaas_configured: isAsaasConfigured,
      is_inter_configured: isInterConfigured,
    })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/inter/config',
  (e) => {
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('auth required')

    const userRole = e.auth.getString('role')
    if (userRole !== 'admin' && userRole !== 'contador') {
      return e.forbiddenError('Apenas administradores e contadores podem configurar integrações')
    }

    const body = e.requestInfo().body || {}
    let baseUrl = (body.base_url || '').trim()
    if (baseUrl.endsWith('/')) {
      baseUrl = baseUrl.slice(0, -1)
    }

    const clientId = (body.client_id || '').trim()
    const clientSecret = (body.client_secret || '').trim()
    const certPem = (body.cert_pem || '').trim()
    const keyPem = (body.key_pem || '').trim()
    const pixKey = (body.pix_key || '').trim()
    const accountNumber = (body.account_number || '').trim()
    const environment = (body.environment || '').trim()
    const defaultProvider = (body.default_payment_provider || '').trim().toLowerCase()

    let office = null
    try {
      const records = $app.findRecordsByFilter('office_settings', '', '-created', 1, 0)
      if (records && records.length > 0) {
        office = records[0]
      }
    } catch (_) {}

    if (!office) {
      try {
        const col = $app.findCollectionByNameOrId('office_settings')
        office = new Record(col)
        office.set('office_name', 'Escritório Contábil & Financeiro')
        office.set('doc_type', 'CNPJ')
      } catch (err) {
        return e.badRequestError('Falha ao instanciar office_settings: ' + err)
      }
    }

    if (baseUrl !== undefined && baseUrl !== '') {
      office.set('inter_base_url', baseUrl)
    }
    if (clientId !== undefined) {
      office.set('inter_client_id', clientId)
    }
    if (clientSecret && !clientSecret.startsWith('***')) {
      office.set('inter_client_secret', clientSecret)
    } else if (body.clear_client_secret === true) {
      office.set('inter_client_secret', '')
    }

    if (certPem && !certPem.startsWith('***')) {
      office.set('inter_cert_pem', certPem)
    } else if (body.clear_cert === true) {
      office.set('inter_cert_pem', '')
    }

    if (keyPem && !keyPem.startsWith('***')) {
      office.set('inter_key_pem', keyPem)
    } else if (body.clear_key === true) {
      office.set('inter_key_pem', '')
    }

    if (pixKey !== undefined) {
      office.set('inter_pix_key', pixKey)
    }
    if (accountNumber !== undefined) {
      office.set('inter_account_number', accountNumber)
    }

    if (environment) {
      office.set('inter_environment', environment)
    } else if (baseUrl) {
      office.set('inter_environment', baseUrl.includes('sandbox') ? 'sandbox' : 'production')
    }

    if (defaultProvider === 'asaas' || defaultProvider === 'inter') {
      office.set('default_payment_provider', defaultProvider)
    }

    try {
      $app.save(office)
    } catch (err) {
      return e.badRequestError('Erro ao salvar configurações do Banco Inter: ' + err)
    }

    const savedSecret = office.getString('inter_client_secret')
    const hasSecret = Boolean(savedSecret && savedSecret.trim().length > 0)
    let maskedSecret = ''
    if (hasSecret) {
      const trimmed = savedSecret.trim()
      maskedSecret = trimmed.length > 8 ? '***' + trimmed.slice(-6) : '***'
    }

    const hasCert = Boolean(office.getString('inter_cert_pem'))
    const hasKey = Boolean(office.getString('inter_key_pem'))
    const isConfigured = Boolean(
      office.getString('inter_base_url') &&
      office.getString('inter_client_id') &&
      hasSecret &&
      hasCert &&
      hasKey,
    )

    return e.json(200, {
      success: true,
      message: 'Configurações do Banco Inter salvas com sucesso!',
      base_url: office.getString('inter_base_url'),
      client_id: office.getString('inter_client_id'),
      masked_client_secret: maskedSecret,
      has_client_secret: hasSecret,
      has_cert: hasCert,
      has_key: hasKey,
      pix_key: office.getString('inter_pix_key'),
      account_number: office.getString('inter_account_number'),
      environment: office.getString('inter_environment'),
      configured: isConfigured,
      default_payment_provider: office.getString('default_payment_provider') || 'asaas',
    })
  },
  $apis.requireAuth(),
)
