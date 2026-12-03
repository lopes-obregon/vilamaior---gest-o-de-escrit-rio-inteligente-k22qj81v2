// Endpoint para consultar/atualizar o status de uma cobrança no Asaas
// POST /backend/v1/asaas/payment-status
// Regras obrigatórias:
// 1. Recebe invoice_id OU payment_id
// 2. Consulta GET /v3/payments/{id} no Asaas
// 3. Atualiza os campos asaas_payment_status, asaas_net_value, asaas_last_checked_at na fatura
// 4. Se o status vier RECEIVED ou CONFIRMED e a fatura local ainda não estiver paga:
//    - Atualiza a fatura para 'pago' e define paid_date
//    - Gera/vincula a receita correspondente em transactions (mesma lógica de baixa existente)

routerAdd(
  'POST',
  '/backend/v1/asaas/payment-status',
  (e) => {
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('Autenticação necessária')

    const body = e.requestInfo().body || {}
    const invoiceId = (body.invoice_id || body.invoiceId || '').trim()
    let paymentId = (body.payment_id || body.paymentId || '').trim()

    // 1. Obter credenciais de office_settings
    let office = null
    try {
      const officeRecords = $app.findRecordsByFilter('office_settings', '', '-created', 1, 0)
      if (officeRecords && officeRecords.length > 0) office = officeRecords[0]
    } catch (_) {}

    let baseUrl = office ? (office.getString('asaas_base_url') || '').trim() : ''
    let apiKey = office ? (office.getString('asaas_api_key') || '').trim() : ''

    if (baseUrl.endsWith('/')) baseUrl = baseUrl.slice(0, -1)

    if (!baseUrl || !apiKey) {
      return e.json(400, {
        success: false,
        message: 'Credenciais do Asaas não configuradas em office_settings.',
      })
    }

    // 2. Se temos invoiceId, carregar fatura
    let invoice = null
    if (invoiceId) {
      try {
        invoice = $app.findRecordById('invoices', invoiceId)
        if (!paymentId) {
          paymentId = (invoice.getString('asaas_payment_id') || '').trim()
        }
      } catch (err) {
        return e.json(404, {
          success: false,
          message: 'Fatura não encontrada.',
        })
      }

      // Segurança: só o dono da fatura (created_by) ou admin/contador podem consultar/alterar status
      const callerRole = String(e.auth.getString('role') || '')
      const invoiceOwnerId = String(invoice.getString('created_by') || '')
      if (
        invoiceOwnerId !== String(userId) &&
        callerRole !== 'admin' &&
        callerRole !== 'contador'
      ) {
        return e.forbiddenError(
          'Você não tem permissão para consultar ou alterar o status desta fatura.',
        )
      }
    }

    if (!paymentId && invoice) {
      paymentId = (invoice.getString('asaas_payment_id') || '').trim()
    }

    // 2.1 Sem invoice_id, localizar a fatura pelo asaas_payment_id antes de consultar o Asaas
    if (!invoice && paymentId) {
      try {
        const matching = $app.findRecordsByFilter(
          'invoices',
          'asaas_payment_id = {:paymentId}',
          '-created',
          1,
          0,
          { paymentId: paymentId },
        )
        if (matching && matching.length > 0) invoice = matching[0]
      } catch (_) {}
    }

    if (!paymentId) {
      return e.json(400, {
        success: false,
        message: 'Identificador de cobrança do Asaas não encontrado na fatura.',
      })
    }

    // Segurança: só o dono da fatura (created_by) ou admin/contador podem consultar/alterar status
    const callerRole = String(e.auth.getString('role') || '')
    if (invoice) {
      const invoiceOwnerId = String(invoice.getString('created_by') || '')
      if (
        invoiceOwnerId !== String(userId) &&
        callerRole !== 'admin' &&
        callerRole !== 'contador'
      ) {
        return e.forbiddenError(
          'Você não tem permissão para consultar ou alterar o status desta fatura.',
        )
      }
    }

    // 3. Consultar cobrança no Asaas (GET /v3/payments/{id})
    let asaasRes = null
    try {
      asaasRes = $http.send({
        url: `${baseUrl}/v3/payments/${paymentId}`,
        method: 'GET',
        headers: {
          access_token: apiKey,
          'User-Agent': 'OVila-GestaoEscritorio/1.0',
        },
        timeout: 20,
      })
    } catch (httpErr) {
      return e.json(500, {
        success: false,
        message: `Falha de conexão com Asaas: ${httpErr?.message || 'timeout'}`,
      })
    }

    if (asaasRes.statusCode === 401) {
      return e.json(401, {
        success: false,
        message: 'Chave de API do Asaas inválida (401).',
      })
    }

    if (asaasRes.statusCode < 200 || asaasRes.statusCode >= 300) {
      return e.json(asaasRes.statusCode, {
        success: false,
        message: `Asaas retornou HTTP ${asaasRes.statusCode}`,
        details: asaasRes.json || {},
      })
    }

    const data = asaasRes.json || {}
    const newStatus = data.status || 'PENDING'
    const nowIso = new Date().toISOString()
    let invoiceUpdated = false
    let autoPaid = false

    if (invoice) {
      invoice.set('asaas_payment_status', newStatus)
      invoice.set('asaas_last_checked_at', nowIso)
      if (typeof data.netValue === 'number') {
        invoice.set('asaas_net_value', data.netValue)
      }
      if (data.bankSlipUrl) {
        invoice.set('asaas_bank_slip_url', data.bankSlipUrl)
      }
      if (data.invoiceUrl) {
        invoice.set('asaas_payment_url', data.invoiceUrl)
      }

      // Se cobrança for liquidada no Asaas (RECEIVED, CONFIRMED, RECEIVED_IN_CASH)
      // e fatura local não estiver paga, realizar a baixa financeira
      const isPaidStatus =
        newStatus === 'RECEIVED' || newStatus === 'CONFIRMED' || newStatus === 'RECEIVED_IN_CASH'
      const currentLocalStatus = invoice.getString('status')

      if (isPaidStatus && currentLocalStatus !== 'pago') {
        const paymentDateStr = data.paymentDate || data.clientPaymentDate || nowIso.slice(0, 10)
        invoice.set('status', 'pago')
        invoice.set('paid_date', paymentDateStr)

        // Criar transação de receita vinculada se ainda não existir
        const existingTxId = invoice.getString('transaction_id')
        if (!existingTxId) {
          try {
            const txCol = $app.findCollectionByNameOrId('transactions')
            const newTx = new Record(txCol)
            const invNumber = invoice.getString('invoice_number') || invoice.id
            const invAmount = Number(invoice.get('amount')) || data.value || 0

            let clientName = 'Cliente'
            const clientId = invoice.getString('client_id')
            if (clientId) {
              try {
                const cRec = $app.findRecordById('users', clientId)
                clientName = cRec.getString('name') || clientName
              } catch (_) {}
            }

            newTx.set('description', `Recebimento Fatura ${invNumber} — ${clientName} (Asaas)`)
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
            console.log('Aviso: Falha ao criar transação para fatura liquidada via Asaas:', txErr)
          }
        } else {
          // Ativar a transação existente se houver
          try {
            const existingTx = $app.findRecordById('transactions', existingTxId)
            existingTx.set('is_active', true)
            existingTx.set('paid_date', paymentDateStr)
            $app.save(existingTx)
            autoPaid = true
          } catch (_) {}
        }
      }

      // Se no Asaas vier OVERDUE e fatura local for pendente
      if (newStatus === 'OVERDUE' && currentLocalStatus === 'pendente') {
        invoice.set('status', 'em_atraso')
      }

      try {
        $app.save(invoice)
        invoiceUpdated = true
      } catch (saveErr) {
        console.log('Erro ao atualizar fatura com status do Asaas:', saveErr)
      }
    }

    return e.json(200, {
      success: true,
      message: `Status consultado: ${newStatus}${autoPaid ? ' (Fatura baixada e receita registrada no sistema!)' : ''}`,
      payment: {
        id: paymentId,
        status: newStatus,
        value: data.value,
        net_value: data.netValue,
        billing_type: data.billingType,
        payment_date: data.paymentDate,
        client_payment_date: data.clientPaymentDate,
        due_date: data.dueDate,
        invoice_url: data.invoiceUrl,
        bank_slip_url: data.bankSlipUrl,
        auto_paid_locally: autoPaid,
        invoice_updated: invoiceUpdated,
      },
    })
  },
  $apis.requireAuth(),
)
