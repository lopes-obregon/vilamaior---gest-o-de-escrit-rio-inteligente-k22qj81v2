// Endpoint para consultar/atualizar o status de uma cobrança no Banco Inter
// POST /backend/v1/inter/charge-status
// Regras obrigatórias:
// 1. Recebe invoice_id OU nosso_numero OU codigo_solicitacao
// 2. Consulta GET /cobranca/v3/cobrancas/{nossoNumero} no Banco Inter
// 3. Atualiza os campos inter_status, inter_last_checked_at e campos unificados na fatura
// 4. Se a cobrança constar como PAGO ou RECEBIDO e a fatura local ainda não estiver paga:
//    - Atualiza a fatura para 'pago' e define paid_date
//    - Cria ou atualiza a receita correspondente em transactions (mesma baixa automática do Asaas)

routerAdd(
  'POST',
  '/backend/v1/inter/charge-status',
  (e) => {
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('Autenticação necessária')

    const body = e.requestInfo().body || {}
    const invoiceId = (body.invoice_id || body.invoiceId || '').trim()
    let nossoNumero = (body.nosso_numero || body.nossoNumero || '').trim()

    // 1. Obter credenciais de office_settings
    let office = null
    try {
      const officeRecords = $app.findRecordsByFilter('office_settings', '', '-created', 1, 0)
      if (officeRecords && officeRecords.length > 0) office = officeRecords[0]
    } catch (_) {}

    let baseUrl = office ? (office.getString('inter_base_url') || '').trim() : ''
    let clientId = office ? (office.getString('inter_client_id') || '').trim() : ''
    let clientSecret = office ? (office.getString('inter_client_secret') || '').trim() : ''
    let accountNumber = office ? (office.getString('inter_account_number') || '').trim() : ''

    if (baseUrl.endsWith('/')) baseUrl = baseUrl.slice(0, -1)

    if (!baseUrl || !clientId || !clientSecret) {
      return e.json(400, {
        success: false,
        message: 'Credenciais do Banco Inter não configuradas em office_settings.',
      })
    }

    // 2. Localizar fatura se foi passado invoiceId
    let invoice = null
    if (invoiceId) {
      try {
        invoice = $app.findRecordById('invoices', invoiceId)
        if (!nossoNumero) {
          nossoNumero = (
            invoice.getString('inter_nosso_numero') ||
            invoice.getString('inter_codigo_solicitacao') ||
            ''
          ).trim()
        }
      } catch (err) {
        return e.json(404, {
          success: false,
          message: 'Fatura não encontrada.',
        })
      }
    }

    if (!nossoNumero && invoice) {
      nossoNumero = (
        invoice.getString('inter_nosso_numero') ||
        invoice.getString('inter_codigo_solicitacao') ||
        ''
      ).trim()
    }

    if (!nossoNumero) {
      return e.json(400, {
        success: false,
        message: 'Nosso Número ou Código de Solicitação do Banco Inter não localizado.',
      })
    }

    // 3. Autenticar OAuth v2
    const tokenUrl = `${baseUrl}/oauth/v2/token`
    const scopes = 'boleto-cobranca.read cob.read pix.read'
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
      } else if (authRes.statusCode >= 400) {
        // O Inter responde 400 sem corpo quando a requisição chega SEM o certificado
        // digital (mTLS obrigatório, inclusive no /oauth/v2/token). A JSVM do
        // PocketBase não suporta anexar certificado de cliente ao $http.send,
        // então esse caso é esperado mesmo com credenciais corretas.
        return e.json(authRes.statusCode >= 400 && authRes.statusCode < 500 ? 400 : 502, {
          success: false,
          error_code: 'inter_auth_failed',
          message: `Falha na autenticação OAuth com Banco Inter (HTTP ${authRes.statusCode} sem detalhes). Causa mais provável: o Banco Inter exige certificado digital (mTLS) em TODAS as chamadas — inclusive na geração do token OAuth — e a plataforma ainda não consegue anexar o certificado às requisições. Por isso a consulta falha mesmo com Client ID e Client Secret corretos. Recomendação: utilize o Asaas como provedor de cobrança enquanto essa limitação existir.`,
        })
      }
    } catch (_) {}

    if (!accessToken) {
      return e.json(401, {
        success: false,
        message: 'Falha ao autenticar no Banco Inter para consultar cobrança.',
      })
    }

    // 4. Consultar cobrança no Banco Inter: GET /cobranca/v3/cobrancas/{nossoNumero}
    const reqHeaders = {
      Authorization: `Bearer ${accessToken}`,
      'User-Agent': 'OVila-GestaoEscritorio/1.0',
    }
    if (accountNumber) reqHeaders['x-conta-corrente'] = accountNumber

    let interRes = null
    try {
      interRes = $http.send({
        url: `${baseUrl}/cobranca/v3/cobrancas/${encodeURIComponent(nossoNumero)}`,
        method: 'GET',
        headers: reqHeaders,
        timeout: 20,
      })
    } catch (httpErr) {
      return e.json(500, {
        success: false,
        message: `Falha de conexão com Banco Inter: ${httpErr?.message || 'timeout'}`,
      })
    }

    if (interRes.statusCode < 200 || interRes.statusCode >= 300) {
      let statusMsg = `Banco Inter retornou HTTP ${interRes.statusCode}`
      const errJson = interRes.json || {}
      if (
        !(
          errJson.title ||
          errJson.detail ||
          errJson.message ||
          (Array.isArray(errJson.violacoes) && errJson.violacoes.length > 0)
        )
      ) {
        // Erro sem corpo — o Inter devolve isso quando a requisição chega SEM o
        // certificado digital (mTLS obrigatório em todas as chamadas).
        statusMsg = `Banco Inter retornou HTTP ${interRes.statusCode} sem detalhes. Causa mais provável: o Banco Inter exige certificado digital (mTLS) em TODAS as chamadas e a plataforma ainda não consegue anexar o certificado às requisições. Recomendação: utilize o Asaas como provedor de cobrança enquanto essa limitação existir.`
      }
      return e.json(interRes.statusCode, {
        success: false,
        message: statusMsg,
        details: interRes.json || {},
      })
    }

    const data = interRes.json || {}
    // Situações do Inter: EMABERTO, PAGO, RECEBIDO, CANCELADO, EXPIRADO, PROTESTADO
    const rawStatus = (data.situacao || data.status || 'EMABERTO').toUpperCase()
    const nowIso = new Date().toISOString()
    let invoiceUpdated = false
    let autoPaid = false

    // Se ainda não temos invoice mas temos o nossoNumero, buscar na coleção
    if (!invoice && nossoNumero) {
      try {
        const matches = $app.findRecordsByFilter(
          'invoices',
          'inter_nosso_numero = {:n} || inter_codigo_solicitacao = {:n}',
          '-created',
          1,
          0,
          { n: nossoNumero },
        )
        if (matches && matches.length > 0) invoice = matches[0]
      } catch (_) {}
    }

    if (invoice) {
      invoice.set('inter_status', rawStatus)
      invoice.set('inter_last_checked_at', nowIso)

      if (data.linhaDigitavel) {
        invoice.set('linha_digitavel', data.linhaDigitavel)
      }
      if (data.codigoBarras) {
        invoice.set('codigo_barras', data.codigoBarras)
      }
      if (data.pixCopiaECola) {
        invoice.set('pix_copia_cola', data.pixCopiaECola)
      }

      // Baixa automática se status for PAGO, RECEBIDO ou LIQUIDADO
      const isPaidStatus =
        rawStatus === 'PAGO' ||
        rawStatus === 'RECEBIDO' ||
        rawStatus === 'LIQUIDADO' ||
        rawStatus === 'BAIXADO_RECEBIDO'
      const currentLocalStatus = invoice.getString('status')

      if (isPaidStatus && currentLocalStatus !== 'pago') {
        const paymentDateStr =
          data.dataHoraSituacao?.slice(0, 10) || data.dataPagamento || nowIso.slice(0, 10)
        invoice.set('status', 'pago')
        invoice.set('paid_date', paymentDateStr)

        const existingTxId = invoice.getString('transaction_id')
        if (!existingTxId) {
          try {
            const txCol = $app.findCollectionByNameOrId('transactions')
            const newTx = new Record(txCol)
            const invNumber = invoice.getString('invoice_number') || invoice.id
            const invAmount = Number(invoice.get('amount')) || data.valorTotalRecebido || 0

            let clientName = 'Cliente'
            const clientId = invoice.getString('client_id')
            if (clientId) {
              try {
                const cRec = $app.findRecordById('users', clientId)
                clientName = cRec.getString('name') || clientName
              } catch (_) {}
            }

            newTx.set(
              'description',
              `Recebimento Fatura ${invNumber} — ${clientName} (Banco Inter)`,
            )
            newTx.set('amount', invAmount)
            newTx.set('type', 'entrada')
            newTx.set('date', paymentDateStr)
            newTx.set('paid_date', paymentDateStr)
            newTx.set('category', 'Honorários Contábeis')
            newTx.set('category_group', 'contract_revenue')
            newTx.set('account_type', 'pj')
            newTx.set('is_active', true)
            newTx.set('created_by', userId)
            $app.save(newTx)

            invoice.set('transaction_id', newTx.id)
            autoPaid = true
          } catch (txErr) {
            console.log(
              'Aviso: Falha ao criar transação para fatura liquidada via Banco Inter:',
              txErr,
            )
          }
        } else {
          try {
            const existingTx = $app.findRecordById('transactions', existingTxId)
            existingTx.set('is_active', true)
            existingTx.set('paid_date', paymentDateStr)
            $app.save(existingTx)
            autoPaid = true
          } catch (_) {}
        }
      }

      if (
        (rawStatus === 'EXPIRADO' || rawStatus === 'VENCIDO') &&
        currentLocalStatus === 'pendente'
      ) {
        invoice.set('status', 'em_atraso')
      }

      try {
        $app.save(invoice)
        invoiceUpdated = true
      } catch (saveErr) {
        console.log('Erro ao atualizar fatura com status do Banco Inter:', saveErr)
      }
    }

    return e.json(200, {
      success: true,
      message: `Status da cobrança no Banco Inter: ${rawStatus}${autoPaid ? ' (Fatura baixada e receita registrada no sistema!)' : ''}`,
      payment: {
        provider: 'inter',
        nosso_numero: nossoNumero,
        status: rawStatus,
        valor_nominal: data.valorNominal,
        valor_total_recebido: data.valorTotalRecebido,
        data_vencimento: data.dataVencimento,
        linha_digitavel: data.linhaDigitavel,
        codigo_barras: data.codigoBarras,
        pix_copia_cola: data.pixCopiaECola,
        auto_paid_locally: autoPaid,
        invoice_updated: invoiceUpdated,
      },
    })
  },
  $apis.requireAuth(),
)
