// Endpoint para criação de cobrança no Banco Inter a partir de uma fatura do Financeiro
// POST /backend/v1/inter/create-charge
//
// Regras obrigatórias:
// 1. Lê credenciais de office_settings (inter_base_url, inter_client_id, inter_client_secret, inter_cert_pem, inter_key_pem, inter_pix_key)
// 2. Autentica no Banco Inter via POST /oauth/v2/token (client_credentials)
// 3. Monta o payload de cobrança com seuNumero (invoice.invoice_number ou invoice.id), valorNominal, dataVencimento, pagador (cpfCnpj, tipo FISICA/JURIDICA, nome, endereco) e multa/juros
// 4. Cria a cobrança via POST /cobranca/v3/cobrancas (ou endpoint compatível da API Cobrança v3 do Inter)
// 5. Retorna e salva: inter_nosso_numero, inter_codigo_solicitacao, linha_digitavel, codigo_barras, pix_copia_cola, link_pdf_boleto
// 6. Atualiza a fatura com payment_provider = 'inter', status da cobrança e campos unificados

routerAdd(
  'POST',
  '/backend/v1/inter/create-charge',
  (e) => {
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('Autenticação necessária')

    const body = e.requestInfo().body || {}
    const invoiceId = (body.invoice_id || body.invoiceId || '').trim()
    const fineValue =
      typeof body.fine_value === 'number'
        ? body.fine_value
        : typeof body.fineValue === 'number'
          ? body.fineValue
          : null
    const fineType = (body.fine_type || body.fineType || 'PERCENTAGE').toUpperCase()
    const interestValue =
      typeof body.interest_value === 'number'
        ? body.interest_value
        : typeof body.interestValue === 'number'
          ? body.interestValue
          : null
    const descriptionOverride = (body.description || '').trim()

    if (!invoiceId) {
      return e.json(400, {
        success: false,
        message: 'O ID da fatura é obrigatório para gerar a cobrança no Banco Inter.',
      })
    }

    // 1. Obter credenciais de office_settings
    let office = null
    try {
      const officeRecords = $app.findRecordsByFilter('office_settings', '', '-created', 1, 0)
      if (officeRecords && officeRecords.length > 0) office = officeRecords[0]
    } catch (_) {}

    let baseUrl = office ? (office.getString('inter_base_url') || '').trim() : ''
    let clientId = office ? (office.getString('inter_client_id') || '').trim() : ''
    let clientSecret = office ? (office.getString('inter_client_secret') || '').trim() : ''
    let certPem = office ? (office.getString('inter_cert_pem') || '').trim() : ''
    let keyPem = office ? (office.getString('inter_key_pem') || '').trim() : ''
    let pixKey = office ? (office.getString('inter_pix_key') || '').trim() : ''
    let accountNumber = office ? (office.getString('inter_account_number') || '').trim() : ''

    if (baseUrl.endsWith('/')) baseUrl = baseUrl.slice(0, -1)

    if (!baseUrl || !clientId || !clientSecret || !certPem || !keyPem) {
      return e.json(400, {
        success: false,
        error_code: 'credentials_missing',
        message:
          'Credenciais do Banco Inter incompletas. Acesse "Integrações → Banco Inter" e informe Client ID, Client Secret e Certificados PEM.',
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

    const clientIdFromInv = invoice.getString('client_id')
    let client = null
    if (clientIdFromInv) {
      try {
        client = $app.findRecordById('users', clientIdFromInv)
      } catch (_) {}
    }

    const clientName = (client ? client.getString('name') : 'Cliente') || 'Cliente'
    const rawTaxId = (client ? client.getString('tax_id') : '') || ''
    const cleanTaxId = rawTaxId.replace(/\D/g, '')

    if (!cleanTaxId) {
      return e.json(400, {
        success: false,
        message: `O cliente "${clientName}" não possui CPF ou CNPJ cadastrado. Atualize o cadastro do cliente antes de gerar a cobrança no Banco Inter.`,
      })
    }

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
      const d = new Date()
      d.setDate(d.getDate() + 3)
      dueDate = d.toISOString().slice(0, 10)
    }

    // 3. Autenticação OAuth v2 para obter token do Inter
    const tokenUrl = `${baseUrl}/oauth/v2/token`
    const scopes =
      'boleto-cobranca.read boleto-cobranca.write cob.read cob.write pix.read pix.write'
    const formParams = `grant_type=client_credentials&client_id=${encodeURIComponent(clientId)}&client_secret=${encodeURIComponent(clientSecret)}&scope=${encodeURIComponent(scopes)}`

    let accessToken = ''
    try {
      const authRes = $http.send({
        url: tokenUrl,
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'OVila-GestaoEscritorio/1.0',
        },
        body: formParams,
        timeout: 20,
      })

      if (authRes.statusCode === 200 && authRes.json) {
        accessToken = authRes.json.access_token || ''
      } else if (authRes.statusCode === 401) {
        return e.json(authRes.statusCode || 401, {
          success: false,
          error_code: 'inter_auth_failed',
          message: `Falha na autenticação OAuth com Banco Inter (HTTP ${authRes.statusCode}). Verifique Client ID e Secret.`,
        })
      } else {
        // O Inter responde 400 sem corpo quando a requisição chega SEM o certificado
        // digital (mTLS obrigatório, inclusive no /oauth/v2/token). A JSVM do
        // PocketBase não suporta anexar certificado de cliente ao $http.send,
        // então esse caso é esperado mesmo com credenciais corretas.
        return e.json(authRes.statusCode || 401, {
          success: false,
          error_code: 'inter_auth_failed',
          message: `Falha na autenticação OAuth com Banco Inter (HTTP ${authRes.statusCode} sem detalhes). Causa mais provável: o Banco Inter exige certificado digital (mTLS) em TODAS as chamadas — inclusive na geração do token OAuth — e a plataforma ainda não consegue anexar o certificado às requisições. Por isso a chamada falha mesmo com Client ID e Client Secret corretos. Recomendação: utilize o Asaas como provedor de cobrança enquanto essa limitação existir.`,
        })
      }
    } catch (authErr) {
      return e.json(500, {
        success: false,
        message: `Falha de rede ao autenticar no Banco Inter: ${authErr?.message || 'timeout'}.`,
      })
    }

    if (!accessToken) {
      return e.json(401, {
        success: false,
        message: 'Não foi possível obter o token de acesso do Banco Inter.',
      })
    }

    // 4. Montar payload da cobrança para o Banco Inter
    // Documentação Inter Cobrança v3: POST /cobranca/v3/cobrancas
    const invNumber = invoice.getString('invoice_number') || `INV-${invoice.id.slice(0, 8)}`
    const seuNumero =
      invNumber.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 15) || invoice.id.slice(0, 15)
    const isCnpj = cleanTaxId.length > 11
    const tipoPessoa = isCnpj ? 'JURIDICA' : 'FISICA'

    const street = (client ? client.getString('address_street') : '') || 'Não informado'
    const num = (client ? client.getString('address_number') : '') || 'S/N'
    const neighborhood = (client ? client.getString('address_neighborhood') : '') || 'Centro'
    const city = (client ? client.getString('address_city') : '') || 'São Paulo'
    const uf = (client ? client.getString('address_uf') : '') || 'SP'
    const cep = ((client ? client.getString('address_zip') : '') || '01001000').replace(/\D/g, '')

    const chargePayload = {
      seuNumero: seuNumero,
      valorNominal: invoiceAmount,
      dataVencimento: dueDate,
      numDiasAgenda: 30,
      pagador: {
        cpfCnpj: cleanTaxId,
        tipoPessoa: tipoPessoa,
        nome: clientName.slice(0, 100),
        endereco: street.slice(0, 90),
        numero: num.slice(0, 10),
        bairro: neighborhood.slice(0, 60),
        cidade: city.slice(0, 60),
        uf: uf.slice(0, 2).toUpperCase(),
        cep: cep.padStart(8, '0').slice(0, 8),
      },
      mensagem: {
        linha1: (descriptionOverride || `Fatura ${invNumber} - Honorários Contábeis`).slice(0, 80),
      },
    }

    // Multa por atraso conforme requisito do usuário
    if (fineValue !== null && fineValue > 0) {
      chargePayload.multa = {
        codigo: fineType === 'FIXED' ? 'VALORFIXO' : 'PERCENTUAL',
        taxa: fineType === 'FIXED' ? 0 : fineValue,
        valor: fineType === 'FIXED' ? fineValue : 0,
      }
    }

    // Juros por atraso
    if (interestValue !== null && interestValue > 0) {
      chargePayload.mora = {
        codigo: 'TAXAMENSAL',
        taxa: interestValue,
        valor: 0,
      }
    }

    const reqHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      'User-Agent': 'OVila-GestaoEscritorio/1.0',
    }
    if (accountNumber) {
      reqHeaders['x-conta-corrente'] = accountNumber
    }

    // 5. Enviar requisição POST /cobranca/v3/cobrancas ao Banco Inter
    let chargeRes = null
    try {
      chargeRes = $http.send({
        url: `${baseUrl}/cobranca/v3/cobrancas`,
        method: 'POST',
        headers: reqHeaders,
        body: JSON.stringify(chargePayload),
        timeout: 30,
      })
    } catch (httpErr) {
      return e.json(500, {
        success: false,
        message: `Falha de rede ao contatar a API do Banco Inter: ${httpErr?.message || 'timeout/erro de conexão'}.`,
      })
    }

    const statusCode = chargeRes.statusCode
    const resJson = chargeRes.json || {}

    if (statusCode < 200 || statusCode >= 300) {
      let errorMsg = 'Erro retornado pela API do Banco Inter.'
      if (resJson.title || resJson.detail) {
        errorMsg = `${resJson.title || ''}: ${resJson.detail || ''}`
      } else if (Array.isArray(resJson.violacoes) && resJson.violacoes.length > 0) {
        errorMsg = resJson.violacoes
          .map((v) => `${v.propriedade || ''}: ${v.razao || ''}`)
          .join('; ')
      } else if (resJson.message) {
        errorMsg = resJson.message
      } else {
        // Erro sem corpo (ex.: HTTP 400) — o Inter devolve isso quando a requisição
        // chega SEM o certificado digital (mTLS obrigatório em todas as chamadas).
        errorMsg = `O Banco Inter retornou HTTP ${statusCode} sem detalhes. Causa mais provável: o Banco Inter exige certificado digital (mTLS) em TODAS as chamadas e a plataforma ainda não consegue anexar o certificado às requisições. Recomendação: utilize o Asaas como provedor de cobrança enquanto essa limitação existir.`
      }
      return e.json(statusCode >= 400 && statusCode < 500 ? 400 : 500, {
        success: false,
        error_code: 'inter_api_error',
        message: `Banco Inter (HTTP ${statusCode}): ${errorMsg}`,
        details: resJson,
      })
    }

    // 6. Resposta de sucesso do Inter
    // Retorna codigoSolicitacao e/ou nossoNumero
    const codigoSolicitacao = resJson.codigoSolicitacao || ''
    let nossoNumero = resJson.nossoNumero || resJson.seuNumero || seuNumero
    let linhaDigitavel = resJson.linhaDigitavel || ''
    let codigoBarras = resJson.codigoBarras || ''
    let pixCopiaECola = resJson.pixCopiaECola || ''
    let txid = resJson.txid || ''

    // Se a criação retornar codigoSolicitacao mas não retornar linhaDigitavel de imediato,
    // consultar detalhes em GET /cobranca/v3/cobrancas/{codigoSolicitacao}
    const idToQuery = codigoSolicitacao || nossoNumero
    if (idToQuery && (!linhaDigitavel || !pixCopiaECola)) {
      try {
        const detailRes = $http.send({
          url: `${baseUrl}/cobranca/v3/cobrancas/${idToQuery}`,
          method: 'GET',
          headers: reqHeaders,
          timeout: 15,
        })
        if (detailRes.statusCode === 200 && detailRes.json) {
          const det = detailRes.json
          if (det.nossoNumero) nossoNumero = det.nossoNumero
          if (det.linhaDigitavel) linhaDigitavel = det.linhaDigitavel
          if (det.codigoBarras) codigoBarras = det.codigoBarras
          if (det.pixCopiaECola) pixCopiaECola = det.pixCopiaECola
          if (det.txid) txid = det.txid
        }
      } catch (detErr) {
        console.log('Aviso: Falha ao obter detalhes imediatos da cobrança no Inter:', detErr)
      }
    }

    // Se ainda não temos o Pix copia e cola e a chave Pix está configurada, consultar pix da cobrança
    if (idToQuery && !pixCopiaECola) {
      try {
        const pixRes = $http.send({
          url: `${baseUrl}/cobranca/v3/cobrancas/${idToQuery}/pix`,
          method: 'GET',
          headers: reqHeaders,
          timeout: 15,
        })
        if (pixRes.statusCode === 200 && pixRes.json) {
          pixCopiaECola = pixRes.json.pixCopiaECola || ''
          if (pixRes.json.txid) txid = pixRes.json.txid
        }
      } catch (_) {}
    }

    // URL para download do PDF do boleto (endpoint Inter /cobranca/v3/cobrancas/{nossoNumero}/pdf)
    const pdfUrl = `${baseUrl}/cobranca/v3/cobrancas/${idToQuery}/pdf`

    // 7. Atualizar registro da fatura localmente com campos Inter e normalizados
    const nowIso = new Date().toISOString()
    invoice.set('payment_provider', 'inter')
    invoice.set('inter_nosso_numero', nossoNumero)
    invoice.set('inter_codigo_solicitacao', codigoSolicitacao)
    invoice.set('inter_status', 'EMABERTO')
    invoice.set('inter_txid', txid)
    invoice.set('inter_created_at', nowIso)
    invoice.set('inter_last_checked_at', nowIso)

    // Campos normalizados para comunicação (WhatsApp / e-mail / tela)
    if (linhaDigitavel) invoice.set('linha_digitavel', linhaDigitavel)
    if (codigoBarras) invoice.set('codigo_barras', codigoBarras)
    if (pixCopiaECola) invoice.set('pix_copia_cola', pixCopiaECola)
    invoice.set('link_pdf_boleto', pdfUrl)

    try {
      $app.save(invoice)
    } catch (saveErr) {
      console.log('Erro ao salvar campos do Banco Inter na fatura:', saveErr)
    }

    return e.json(200, {
      success: true,
      message: 'Cobrança Boleto + Pix gerada com sucesso no Banco Inter!',
      payment: {
        provider: 'inter',
        nosso_numero: nossoNumero,
        codigo_solicitacao: codigoSolicitacao,
        status: 'EMABERTO',
        valor: invoiceAmount,
        due_date: dueDate,
        linha_digitavel: linhaDigitavel,
        codigo_barras: codigoBarras,
        pix_copia_cola: pixCopiaECola,
        link_pdf_boleto: pdfUrl,
        late_fee_value: fineValue,
        created_at: nowIso,
      },
    })
  },
  $apis.requireAuth(),
)
