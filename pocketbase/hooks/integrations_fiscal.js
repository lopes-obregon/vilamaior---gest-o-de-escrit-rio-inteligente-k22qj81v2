// 1. Endpoint para testar conexão com o serviço externo (GET simples na base_url configurada)
routerAdd('POST', '/backend/v1/integrations/test-connection', (c) => {
  const auth = c.get('authRecord')
  if (!auth || auth.getString('role') !== 'admin') {
    return c.json(403, {
      error: 'Acesso não autorizado. Apenas gestores podem testar integrações.',
    })
  }

  let body = {}
  try {
    body = c.requestInfo().body || {}
  } catch (_) {}

  const baseUrl = (body.base_url || '').trim()
  if (!baseUrl) {
    return c.json(400, {
      success: false,
      message: 'Base URL não informada. Preencha o endereço da API do serviço para testar.',
    })
  }

  if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
    return c.json(400, {
      success: false,
      message: 'Base URL inválida. Deve iniciar com http:// ou https://',
    })
  }

  try {
    const headers = {
      'User-Agent': 'Vilamaior-Fiscal-Integrator/1.0',
    }
    if (body.api_key) {
      headers['Authorization'] = `Bearer ${body.api_key}`
      headers['X-API-Key'] = body.api_key
    }

    const res = $http.send({
      url: baseUrl,
      method: 'GET',
      headers: headers,
      timeout: 10,
    })

    return c.json(200, {
      success: true,
      status: res.statusCode,
      message: `Conexão efetuada com sucesso! Código HTTP retornado pelo serviço: ${res.statusCode}.`,
    })
  } catch (err) {
    return c.json(200, {
      success: false,
      message: `Não foi possível alcançar o serviço (${baseUrl}): ${err?.message || 'Falha na conexão de rede'}. Verifique a URL e credenciais.`,
    })
  }
})

// 2. Rota de webhook autenticada para RECEBER dados desses serviços (SEFAZ, SIEG HUB, e-Social, DOMINIO, etc.)
// Aceita payload com nota fiscal / documento XML, valida, identifica o cliente pelo CNPJ (tax_id),
// cria o documento na coleção documents vinculado ao cliente e gera transação quando houver valor financeiro.
routerAdd('POST', '/backend/v1/integrations/webhook/fiscal', (c) => {
  // Autenticação do webhook: Token via Header X-Webhook-Token ou query token
  const reqInfo = c.requestInfo()
  const headerToken = reqInfo.headers['x-webhook-token'] || reqInfo.query['token'] || ''

  // Buscar token configurado na integração ou variável de ambiente
  let expectedToken = $os.getenv('INTEGRATIONS_WEBHOOK_SECRET') || ''
  if (!expectedToken) {
    // Buscar se há alguma integração cadastrada com api_secret
    try {
      const integrations = $app.findRecordsByFilter(
        'integrations',
        "enabled = true && api_secret != ''",
        '',
        1,
        0,
      )
      if (integrations.length > 0) {
        expectedToken = integrations[0].getString('api_secret')
      }
    } catch (_) {}
  }

  // Se houver token configurado, validar
  if (expectedToken && headerToken !== expectedToken) {
    return c.json(401, {
      success: false,
      error: 'Acesso não autorizado. Token do webhook inválido ou ausente.',
    })
  }

  let payload = {}
  try {
    payload = reqInfo.body || {}
  } catch (parseErr) {
    return c.json(400, {
      success: false,
      error: 'Formato inválido de JSON no corpo da requisição.',
    })
  }

  const serviceName = (payload.service || 'SEFAZ/SIEG').toUpperCase()
  const docType = payload.type || 'NF-e'
  const docNumber = (payload.number || payload.numero || '').toString()
  const rawCnpj = (
    payload.cnpj ||
    payload.tax_id ||
    payload.destinatario_cnpj ||
    payload.emitente_cnpj ||
    ''
  )
    .toString()
    .replace(/\D/g, '')
  const docValue = Number(payload.value || payload.valor || 0)
  const description =
    payload.description ||
    payload.descricao ||
    `${docType} Nº ${docNumber || 'S/N'} (${serviceName})`
  const issueDate =
    payload.issue_date || payload.data_emissao || new Date().toISOString().slice(0, 10)
  const xmlContent = payload.xml || payload.conteudo_xml || ''

  if (!rawCnpj) {
    return c.json(422, {
      success: false,
      error:
        'CNPJ do cliente não informado no payload. Campo obrigatório para vincular o documento.',
    })
  }

  // 1. Identificar cliente pelo CNPJ / CPF na coleção users
  let clientId = ''
  let clientName = ''
  try {
    // Busca exata ou comparando números limpos
    const users = $app.findRecordsByFilter('users', "role = 'client'", '-created', 500, 0)
    for (let i = 0; i < users.length; i++) {
      const u = users[i]
      const uTax = (u.getString('tax_id') || '').replace(/\D/g, '')
      if (uTax && uTax === rawCnpj) {
        clientId = u.id
        clientName = u.getString('name')
        break
      }
    }
  } catch (searchErr) {
    console.log('Erro ao buscar cliente por CNPJ:', searchErr)
  }

  if (!clientId) {
    return c.json(404, {
      success: false,
      error: `Cliente com CNPJ/CPF "${rawCnpj}" não foi encontrado no sistema Vilamaior. Cadastre o cliente primeiro.`,
    })
  }

  let createdDocId = ''
  let createdTransId = ''
  let createdFiscalId = ''

  // 2. Criar registro no fiscal_documents
  try {
    const fiscalCol = $app.findCollectionByNameOrId('fiscal_documents')
    const fDoc = new Record(fiscalCol)
    fDoc.set('client_id', clientId)
    fDoc.set('type', docType === 'NFS-e' ? 'NFS-e' : 'NF-e')
    fDoc.set('number', docNumber)
    fDoc.set('value', docValue)
    fDoc.set('issue_date', issueDate)
    fDoc.set('status', 'autorizada')
    $app.save(fDoc)
    createdFiscalId = fDoc.id
  } catch (fErr) {
    console.log('Aviso: falha ao salvar fiscal_documents:', fErr)
  }

  // 3. Criar registro na coleção documents
  try {
    const docsCol = $app.findCollectionByNameOrId('documents')
    const docRec = new Record(docsCol)
    docRec.set('name', `${docType} ${docNumber || ''} - ${clientName}`)
    docRec.set('type', 'fiscal')
    docRec.set('category', 'fiscal')
    docRec.set('client_id', clientId)
    docRec.set(
      'description',
      `${description} recebida via integração ${serviceName}. CNPJ: ${rawCnpj}`,
    )
    docRec.set('status', 'ativo')
    docRec.set('source', 'integracao_fiscal')
    $app.save(docRec)
    createdDocId = docRec.id
  } catch (dErr) {
    console.log('Erro ao registrar documento:', dErr)
  }

  // 4. Criar transação quando houver valor financeiro
  if (docValue > 0) {
    try {
      const transCol = $app.findCollectionByNameOrId('transactions')
      const tRec = new Record(transCol)
      tRec.set('description', `${docType} ${docNumber || ''} - ${clientName}`)
      tRec.set('amount', docValue)
      tRec.set('type', 'receita')
      tRec.set('date', issueDate)
      tRec.set('status', 'pendente')
      tRec.set('client_id', clientId)
      tRec.set('category', 'Honorários / Serviços Fiscais')
      tRec.set('category_group', 'receitas_operacionais')
      $app.save(tRec)
      createdTransId = tRec.id
    } catch (tErr) {
      console.log('Erro ao criar transação financeira:', tErr)
    }
  }

  // 5. Registrar log de auditoria
  try {
    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const log = new Record(auditCol)
    log.set('collection_name', 'integrations')
    log.set('record_id', createdDocId || createdFiscalId || 'webhook')
    log.set('action', 'webhook_import')
    log.set('actor_id', `integration/${serviceName.toLowerCase()}`)
    log.set('actor_name', `Integração Fiscal ${serviceName}`)
    log.set('changes', {
      service: serviceName,
      cnpj: rawCnpj,
      client_id: clientId,
      doc_id: createdDocId,
      fiscal_id: createdFiscalId,
      trans_id: createdTransId,
      value: docValue,
    })
    log.set(
      'details',
      `Documento fiscal importado com sucesso via webhook para o cliente "${clientName}". Valor: R$ ${docValue.toFixed(2)}.`,
    )
    $app.save(log)
  } catch (_) {}

  return c.json(200, {
    success: true,
    message: 'Documento fiscal recebido e processado com sucesso no sistema Vilamaior.',
    data: {
      client_id: clientId,
      client_name: clientName,
      fiscal_document_id: createdFiscalId,
      document_id: createdDocId,
      transaction_id: createdTransId,
      service: serviceName,
    },
  })
})
