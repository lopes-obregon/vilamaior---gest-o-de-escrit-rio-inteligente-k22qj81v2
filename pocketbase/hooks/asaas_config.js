// Endpoint para obter e salvar configurações do Asaas de forma segura
// GET /backend/v1/asaas/config: retorna base_url, masked_api_key, environment, configured, last_sync, last_sync_result
// POST /backend/v1/asaas/config: salva base_url, api_key (se enviada), environment

routerAdd(
  'GET',
  '/backend/v1/asaas/config',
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
      console.log('Erro ao buscar office_settings:', err)
    }

    const rawBaseUrl = office ? office.getString('asaas_base_url') : ''
    const rawApiKey = office ? office.getString('asaas_api_key') : ''
    const rawEnv = office ? office.getString('asaas_environment') : ''
    const lastSync = office ? office.getString('asaas_last_sync') : ''
    let lastSyncResult = null
    try {
      if (office) {
        const val = office.get('asaas_last_sync_result')
        if (val) lastSyncResult = val
      }
    } catch (_) {}

    const hasApiKey = Boolean(rawApiKey && rawApiKey.trim().length > 0)
    let maskedKey = ''
    if (hasApiKey) {
      const trimmed = rawApiKey.trim()
      if (trimmed.length > 8) {
        maskedKey = '***' + trimmed.slice(-6)
      } else {
        maskedKey = '***'
      }
    }

    return e.json(200, {
      base_url: rawBaseUrl || '',
      masked_api_key: maskedKey,
      has_api_key: hasApiKey,
      environment: rawEnv || (rawBaseUrl.includes('sandbox') ? 'sandbox' : 'production'),
      configured: Boolean(rawBaseUrl && hasApiKey),
      last_sync: lastSync || '',
      last_sync_result: lastSyncResult,
    })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/asaas/config',
  (e) => {
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('auth required')

    // Verificar se usuário é admin/contador
    const userRole = e.auth.getString('role')
    if (userRole !== 'admin' && userRole !== 'contador') {
      return e.forbiddenError('Apenas administradores e contadores podem configurar integrações')
    }

    const body = e.requestInfo().body || {}
    let baseUrl = (body.base_url || '').trim()
    if (baseUrl.endsWith('/')) {
      baseUrl = baseUrl.slice(0, -1)
    }

    const apiKey = (body.api_key || '').trim()
    const environment = (body.environment || '').trim()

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

    if (baseUrl !== undefined) {
      office.set('asaas_base_url', baseUrl)
    }
    // Só atualiza apiKey se veio valor não mascarado preenchido
    if (apiKey && !apiKey.startsWith('***')) {
      office.set('asaas_api_key', apiKey)
    } else if (body.clear_api_key === true) {
      office.set('asaas_api_key', '')
    }

    if (environment) {
      office.set('asaas_environment', environment)
    } else if (baseUrl) {
      office.set('asaas_environment', baseUrl.includes('sandbox') ? 'sandbox' : 'production')
    }

    try {
      $app.save(office)
    } catch (err) {
      return e.badRequestError('Erro ao salvar configurações do Asaas: ' + err)
    }

    const savedKey = office.getString('asaas_api_key')
    const hasApiKey = Boolean(savedKey && savedKey.trim().length > 0)
    let maskedKey = ''
    if (hasApiKey) {
      const trimmed = savedKey.trim()
      maskedKey = trimmed.length > 8 ? '***' + trimmed.slice(-6) : '***'
    }

    return e.json(200, {
      success: true,
      message: 'Configurações do Asaas salvas com sucesso!',
      base_url: office.getString('asaas_base_url'),
      masked_api_key: maskedKey,
      has_api_key: hasApiKey,
      environment: office.getString('asaas_environment'),
      configured: Boolean(office.getString('asaas_base_url') && hasApiKey),
    })
  },
  $apis.requireAuth(),
)
