// Endpoint para criação de cobrança no Asaas a partir de uma fatura do Financeiro
// POST /backend/v1/asaas/create-payment
// Regras obrigatórias:
// 1. Lê URL base e API key de office_settings (nunca fixar sandbox nem chave no código)
// 2. Resolve o asaas_customer_id do cliente da fatura. Se não tiver, retorna erro claro orientando a sincronizar em Integrações -> Asaas
// 3. Suporta billingType: BOLETO, PIX, CREDIT_CARD (gera link de checkout), UNDEFINED
// 4. Suporta multa de atraso (fine.value, fine.type) e juros diário/mensal (interest.value)
// 5. Após criar o payment no Asaas, se for BOLETO busca /identificationField; se for PIX ou BOLETO busca /pixQrCode
// 6. Atualiza a fatura local com asaas_payment_id, asaas_payment_url, asaas_payment_status, asaas_billing_type, etc.

routerAdd(
  'POST',
  '/backend/v1/asaas/create-payment',
  (e) => {
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('Autenticação necessária')

    const body = e.requestInfo().body || {}
    const invoiceId = (body.invoice_id || body.invoiceId || '').trim()
    const billingType = (body.billing_type || body.billingType || 'BOLETO').toUpperCase()
    const fineValue =
      typeof body.fine_value === 'number'
        ? body.fine_value
        : typeof body.fineValue === 'number'
          ? body.fineValue
          : null
    const fineType = (body.fine_type || body.fineType || 'PERCENTAGE').toUpperCase() // PERCENTAGE ou FIXED
    const interestValue =
      typeof body.interest_value === 'number'
        ? body.interest_value
        : typeof body.interestValue === 'number'
          ? body.interestValue
          : null
    const descriptionOverride = (body.description || '').trim()
    // Roteamento: default_payment_provider do escritório decide o emissor.
    // Valor vazio/desconhecido => fallback Asaas com aviso em log.
    const savedProvider = (body.payment_provider || body.provider || '')
      .toString()
      .trim()
      .toLowerCase()

    if (!invoiceId) {
      return e.json(400, {
        success: false,
        message: 'O ID da fatura é obrigatório para gerar a cobrança no Asaas.',
      })
    }

    // 1. Obter credenciais de office_settings
    let office = null
    try {
      const officeRecords = $app.findRecordsByFilter('office_settings', '', '-created', 1, 0)
      if (officeRecords && officeRecords.length > 0) office = officeRecords[0]
    } catch (_) {}

    let baseUrl = office ? (office.getString('asaas_base_url') || '').trim() : ''
    let apiKey = office ? (office.getString('asaas_api_key') || '').trim() : ''

    if (baseUrl.endsWith('/')) baseUrl = baseUrl.slice(0, -1)

    // Roteamento central: office_settings.default_payment_provider decide o
    // emissor da cobrança. Como este é o endpoint do Asaas, um pedido roteado
    // aqui só é legítimo quando o provedor efetivo é 'asaas' — o que inclui
    // valor vazio/desconhecido (fallback) e chamadas explícitas do frontend.
    const savedDefaultProvider = office
      ? (office.getString('default_payment_provider') || '').trim().toLowerCase()
      : ''
    const KNOWN_PROVIDERS = ['asaas', 'inter']
    const effectiveProvider =
      savedDefaultProvider && KNOWN_PROVIDERS.indexOf(savedDefaultProvider) !== -1
        ? savedDefaultProvider
        : 'asaas'
    if (savedProvider && savedProvider !== 'asaas') {
      return e.json(400, {
        success: false,
        error_code: 'provider_mismatch',
        message:
          'Esta cobrança está configurada para o provedor "' +
          savedProvider +
          '", mas foi enviada ao endpoint do Asaas.',
      })
    }
    if (effectiveProvider !== 'asaas') {
      console.log(
        'Aviso: default_payment_provider="' +
          savedDefaultProvider +
          '" aponta para outro provedor, mas a cobrança chegou ao endpoint do Asaas — usando fallback Asaas.',
      )
    } else if (savedDefaultProvider !== 'asaas') {
      console.log(
        'Aviso: default_payment_provider vazio/desconhecido ("' +
          savedDefaultProvider +
          '") — usando fallback Asaas para a cobrança.',
      )
    }

    if (!baseUrl || !apiKey) {
      return e.json(400, {
        success: false,
        error_code: 'credentials_missing',
        message:
          'Credenciais do Asaas não configuradas. Acesse "Integrações → Asaas (Pagamentos)" e informe a URL base e chave de API.',
      })
    }

    // 2. Buscar a fatura no PocketBase
    let invoice = null
    try {
      invoice = $app.findRecordById('invoices', invoiceId)
    } catch (err) {
      return e.json(404, {
        success: false,
        message: 'Fatura não encontrada no sistema.',
      })
    }

    // Segurança: só o dono da fatura (created_by) ou admin/contador podem criar cobrança
    const callerRole = String(e.auth.getString('role') || '')
    const invoiceOwnerId = String(invoice.getString('created_by') || '')
    if (invoiceOwnerId !== String(userId) && callerRole !== 'admin' && callerRole !== 'contador') {
      return e.forbiddenError('Você não tem permissão para gerar cobrança desta fatura.')
    }

    const clientId = invoice.getString('client_id')
    if (!clientId) {
      return e.json(400, {
        success: false,
        message: 'A fatura selecionada não possui cliente vinculado.',
      })
    }

    // 3. Buscar o cliente e verificar asaas_customer_id
    let client = null
    try {
      client = $app.findRecordById('users', clientId)
    } catch (err) {
      return e.json(404, {
        success: false,
        message: 'Cliente vinculado à fatura não encontrado.',
      })
    }

    let asaasCustomerId = (client.getString('asaas_customer_id') || '').trim()
    const clientName = client.getString('name') || 'Cliente'

    if (!asaasCustomerId) {
      return e.json(400, {
        success: false,
        error_code: 'customer_not_synced',
        message: `Cliente "${clientName}" não sincronizado com o Asaas. Acesse a aba "Integrações → Asaas (Pagamentos)" e execute a sincronização de clientes antes de gerar a cobrança.`,
      })
    }

    // 4. Preparar payload de criação de cobrança no Asaas
    const invoiceAmount = Number(invoice.get('amount')) || 0
    if (invoiceAmount <= 0) {
      return e.json(400, {
        success: false,
        message: 'O valor da fatura precisa ser maior que zero para gerar cobrança.',
      })
    }

    let dueDate = invoice.getString('due_date')
    if (dueDate && dueDate.length > 10) {
      dueDate = dueDate.slice(0, 10)
    }
    if (!dueDate) {
      // Se não tiver vencimento, usar hoje + 3 dias
      const d = new Date()
      d.setDate(d.getDate() + 3)
      dueDate = d.toISOString().slice(0, 10)
    }

    const invNumber = invoice.getString('invoice_number') || invoice.id
    const description =
      descriptionOverride || `Fatura ${invNumber} — Honorários Contábeis (${clientName})`

    const paymentPayload = {
      customer: asaasCustomerId,
      billingType: billingType || 'UNDEFINED',
      value: invoiceAmount,
      dueDate: dueDate,
      description: description.slice(0, 500),
      externalReference: invoice.id,
      postalService: false,
    }

    // Configurar multa por atraso conforme documentação Asaas (fine)
    if (fineValue !== null && fineValue > 0) {
      paymentPayload.fine = {
        value: fineValue,
        type: fineType === 'FIXED' ? 'FIXED' : 'PERCENTAGE',
      }
    }

    // Configurar juros mensais conforme documentação Asaas (interest)
    if (interestValue !== null && interestValue > 0) {
      paymentPayload.interest = {
        value: interestValue,
      }
    }

    // 5. Enviar POST /v3/payments ao Asaas
    let asaasRes = null
    try {
      asaasRes = $http.send({
        url: `${baseUrl}/v3/payments`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          access_token: apiKey,
          'User-Agent': 'OVila-GestaoEscritorio/1.0',
        },
        body: JSON.stringify(paymentPayload),
        timeout: 30,
      })
    } catch (httpErr) {
      return e.json(500, {
        success: false,
        message: `Falha de rede ao contatar a API do Asaas: ${httpErr?.message || 'timeout/erro de conexão'}.`,
      })
    }

    const statusCode = asaasRes.statusCode
    const resJson = asaasRes.json || {}

    if (statusCode === 401) {
      return e.json(401, {
        success: false,
        error_code: 'unauthorized',
        message:
          'Chave de API do Asaas inválida ou expirada (HTTP 401). Verifique suas credenciais em Integrações → Asaas.',
      })
    }

    if (statusCode < 200 || statusCode >= 300) {
      let errorMsg = 'Erro retornado pela API do Asaas.'
      if (Array.isArray(resJson.errors) && resJson.errors.length > 0) {
        errorMsg = resJson.errors.map((it) => it.description || it.code).join('; ')
      } else if (resJson.message) {
        errorMsg = resJson.message
      }
      return e.json(statusCode >= 400 && statusCode < 500 ? 400 : 500, {
        success: false,
        error_code: 'asaas_api_error',
        message: `Asaas: ${errorMsg}`,
        details: resJson.errors || [],
      })
    }

    // Cobrança criada com sucesso no Asaas!
    const paymentData = resJson
    const paymentId = paymentData.id || ''
    const paymentUrl = paymentData.invoiceUrl || paymentData.bankSlipUrl || ''
    const paymentStatus = paymentData.status || 'PENDING'
    const returnedBillingType = paymentData.billingType || billingType
    const netValue = typeof paymentData.netValue === 'number' ? paymentData.netValue : null
    const bankSlipUrl = paymentData.bankSlipUrl || ''

    let identificationField = ''
    let pixPayload = ''
    let pixQrCode = ''

    // 6. Se cobrança for BOLETO ou UNDEFINED, tentar obter a linha digitável
    if (paymentId && (returnedBillingType === 'BOLETO' || returnedBillingType === 'UNDEFINED')) {
      try {
        const idFieldRes = $http.send({
          url: `${baseUrl}/v3/payments/${paymentId}/identificationField`,
          method: 'GET',
          headers: {
            access_token: apiKey,
            'User-Agent': 'OVila-GestaoEscritorio/1.0',
          },
          timeout: 15,
        })
        if (idFieldRes.statusCode === 200 && idFieldRes.json) {
          identificationField = idFieldRes.json.identificationField || ''
        }
      } catch (idErr) {
        console.log('Aviso: Não foi possível obter linha digitável de imediato:', idErr)
      }
    }

    // 7. Se cobrança for PIX, BOLETO ou UNDEFINED, tentar obter o QR Code Pix
    if (
      paymentId &&
      (returnedBillingType === 'PIX' ||
        returnedBillingType === 'BOLETO' ||
        returnedBillingType === 'UNDEFINED')
    ) {
      try {
        const pixRes = $http.send({
          url: `${baseUrl}/v3/payments/${paymentId}/pixQrCode`,
          method: 'GET',
          headers: {
            access_token: apiKey,
            'User-Agent': 'OVila-GestaoEscritorio/1.0',
          },
          timeout: 15,
        })
        if (pixRes.statusCode === 200 && pixRes.json) {
          pixPayload = pixRes.json.payload || ''
          pixQrCode = pixRes.json.encodedImage || ''
        }
      } catch (pixErr) {
        console.log('Aviso: Não foi possível obter QR Code Pix de imediato:', pixErr)
      }
    }

    // 8. Atualizar registro da fatura localmente
    const nowIso = new Date().toISOString()
    invoice.set('asaas_payment_id', paymentId)
    invoice.set('asaas_payment_url', paymentUrl)
    invoice.set('asaas_payment_status', paymentStatus)
    invoice.set('asaas_billing_type', returnedBillingType)
    if (netValue !== null) invoice.set('asaas_net_value', netValue)
    if (fineValue !== null) invoice.set('asaas_late_fee_value', fineValue)
    if (identificationField) invoice.set('asaas_identification_field', identificationField)
    if (bankSlipUrl) invoice.set('asaas_bank_slip_url', bankSlipUrl)
    if (pixPayload) invoice.set('asaas_pix_payload', pixPayload)
    if (pixQrCode) invoice.set('asaas_pix_qr_code', pixQrCode)
    invoice.set('asaas_created_at', paymentData.dateCreated || nowIso)
    invoice.set('asaas_last_checked_at', nowIso)

    try {
      $app.save(invoice)
    } catch (saveErr) {
      console.log('Erro ao salvar campos do Asaas na fatura local:', saveErr)
    }

    return e.json(200, {
      success: true,
      message: 'Cobrança gerada com sucesso no Asaas!',
      payment: {
        provider: effectiveProvider,
        id: paymentId,
        invoice_id: invoice.id,
        invoice_url: paymentUrl,
        bank_slip_url: bankSlipUrl,
        status: paymentStatus,
        billing_type: returnedBillingType,
        value: paymentData.value || invoiceAmount,
        net_value: netValue,
        due_date: paymentData.dueDate || dueDate,
        identification_field: identificationField,
        pix_payload: pixPayload,
        pix_qr_code: pixQrCode,
        late_fee_value: fineValue,
        created_at: paymentData.dateCreated || nowIso,
      },
    })
  },
  $apis.requireAuth(),
)
