// fiscal_routes.js — rotas HTTP do módulo fiscal (NFS-e) sobre o adapter
// Focus NFe já publicado em globalThis.__fiscal* por fiscal_nfe.js (NÃO alterado aqui).
//
//   POST   /backend/v1/fiscal/emit        body {invoice_id}
//   GET    /backend/v1/fiscal/status/{id} (ou query ?id=)
//   DELETE /backend/v1/fiscal/cancel/{id} body {justificativa}  (15-255 caracteres)
//
// Padrão de rota: pocketbase/hooks/asaas_payment_status.js (gate 0.0.297):
//   - autenticação: e.auth.id, senão e.unauthorizedError (mensagem em português)
//   - gate de permissão: cargo (users.role = admin/contador) OU dono do registro
//     (invoices.created_by / fiscal_documents.created_by)
//   - mensagens de erro em português; a resposta serializa SOMENTE o documento
//     fiscal — nunca a api_key nem as fiscal_settings.
//
// JSVM (regras do projeto): aspas DUPLAS falham silenciosamente nos filtros —
// usar aspas simples + {:param}. Toda função do adapter vive em globalThis.

// =============================================================================
// helper: serializa fiscal_documents para a resposta SEM campos sensíveis
// =============================================================================

globalThis.__fiscalDocJson = function (doc) {
  if (!doc) return null
  return {
    id: String(doc.id || ''),
    invoice_id: String(doc.getString('invoice_id') || ''),
    client_id: String(doc.getString('client_id') || ''),
    status: String(doc.getString('status') || ''),
    provedor: String(doc.getString('provedor') || ''),
    external_id: String(doc.getString('external_id') || ''),
    numero: String(doc.getString('numero') || ''),
    serie: String(doc.getString('serie') || ''),
    valor: doc.getFloat('valor'),
    ambiente: String(doc.getString('ambiente') || ''),
    pdf_url: String(doc.getString('pdf_url') || ''),
    xml_url: String(doc.getString('xml_url') || ''),
    verification_code: String(doc.getString('verification_code') || ''),
    error_message: String(doc.getString('error_message') || ''),
    data_emissao: String(doc.getString('data_emissao') || ''),
    created: String(doc.getString('created') || ''),
    updated: String(doc.getString('updated') || ''),
  }
}

// =============================================================================
// helper: resolve o id do documento a partir do path param ou da query ?id=
// =============================================================================

globalThis.__fiscalResolveDocId = function (e) {
  let id = ''
  // path param correto no JSVM: e.request.pathValue('id') — request.pathParams não existe
  try {
    id = String(e.request.pathValue('id') || '').trim()
  } catch (_) {}
  if (!id) {
    try {
      const qp = e.requestInfo().query || {}
      id = String(qp.id || '').trim()
    } catch (_) {}
  }
  return id
}

// =============================================================================
// helper: gate de permissão (0.0.297) — cargo admin/contador OU dono do registro
// =============================================================================

globalThis.__fiscalUserCanAccess = function (auth, record) {
  const cargo = String((auth && auth.getString('role')) || '')
  if (cargo === 'admin' || cargo === 'contador') return true
  const ownerId = String(record.getString('created_by') || '')
  return ownerId === String(auth && auth.id)
}

// =============================================================================
// GET /backend/v1/fiscal/settings — configurações fiscais do escritório do
// usuário, SEM a api_key (campo hidden): devolve apenas api_key_configured.
// =============================================================================

routerAdd('GET', '/backend/v1/fiscal/settings', (e) => {
  const auth = e.auth
  if (!auth || !auth.id) return e.unauthorizedError('Autenticação necessária')

  const escritorioId = String((auth && auth.getString('escritorio_id')) || '').trim()
  if (!escritorioId) {
    return e.json(400, {
      success: false,
      message:
        'Seu usuário não está vinculado a um escritório. Salve o cadastro em Dados do Escritório.',
    })
  }

  let settings = null
  try {
    const found = $app.findRecordsByFilter(
      'fiscal_settings',
      'escritorio_id = {:esc}',
      '-created',
      1,
      0,
      { esc: escritorioId },
    )
    if (found && found.length > 0) settings = found[0]
  } catch (findErr) {
    return e.json(500, {
      success: false,
      message: 'Falha ao carregar as configurações fiscais: ' + String(findErr),
    })
  }

  if (!settings) {
    // primeira configuração: devolve vazio, sem erro
    return e.json(200, { success: true, settings: null })
  }

  return e.json(200, {
    success: true,
    settings: {
      id: String(settings.id || ''),
      escritorio_id: String(settings.getString('escritorio_id') || ''),
      provider: String(settings.getString('provider') || ''),
      issuer_uf: String(settings.getString('issuer_uf') || ''),
      municipio_ibge: String(settings.getString('municipio_ibge') || ''),
      ambiente: String(settings.getString('ambiente') || ''),
      // NUNCA ecoar api_key — apenas o indicador de configurada
      api_key_configured: Boolean(String(settings.getString('api_key') || '').trim()),
      enabled: Boolean(settings.getBool('enabled')),
      cnae_code: String(settings.getString('cnae_code') || ''),
      item_lista_servico: String(settings.getString('item_lista_servico') || ''),
      codigo_tributario_municipio: String(settings.getString('codigo_tributario_municipio') || ''),
      aliquota: settings.getFloat('aliquota'),
      iss_retido: Boolean(settings.getBool('iss_retido')),
      descricao_padrao: String(settings.getString('descricao_padrao') || ''),
    },
  })
})

// =============================================================================
// POST /backend/v1/fiscal/emit — emite NFS-e da fatura via Focus NFe
// =============================================================================

routerAdd('POST', '/backend/v1/fiscal/emit', (e) => {
  const userId = e.auth && e.auth.id
  if (!userId) return e.unauthorizedError('Autenticação necessária')

  const body = e.requestInfo().body || {}
  const invoiceId = String(body.invoice_id || body.invoiceId || '').trim()
  if (!invoiceId) {
    return e.json(400, {
      success: false,
      message: 'Informe o campo invoice_id da fatura que deseja emitir a NFS-e.',
    })
  }

  // fatura
  let invoice = null
  try {
    invoice = $app.findRecordById('invoices', invoiceId)
  } catch (_) {
    return e.json(404, { success: false, message: 'Fatura não encontrada.' })
  }

  // gate 0.0.297: cargo admin/contador OU dono da fatura
  if (!globalThis.__fiscalUserCanAccess(e.auth, invoice)) {
    return e.forbiddenError('Você não tem permissão para emitir NFS-e desta fatura.')
  }

  // configurações fiscais do escritório da fatura
  const escritorioId = String(invoice.getString('escritorio_id') || '')
  let settings = null
  try {
    const cfg = globalThis.__fiscalLoadSettings(escritorioId)
    if (!cfg.ok) {
      return e.json(400, { success: false, message: cfg.error })
    }
    settings = cfg.settings
  } catch (cfgErr) {
    return e.json(500, {
      success: false,
      message: 'Falha ao carregar a configuração fiscal do escritório: ' + String(cfgErr),
    })
  }

  // fatura paga ou cancelada não permite emitir (mesma regra do registro manual)
  // status da fatura neste app: pendente / pago / em_atraso / parcial / cancelado
  const invStatus = String(invoice.getString('status') || '').toLowerCase()
  if (invStatus === 'pago' || invStatus === 'cancelado') {
    return e.json(400, {
      success: false,
      message:
        'Fatura paga ou cancelada não permite emissão de NFS-e. Somente faturas em aberto podem ter nota emitida.',
    })
  }

  // emissão via adapter
  let resultado = null
  try {
    resultado = globalThis.__fiscalEmitNfse({
      invoice: invoice,
      settings: settings,
      userId: userId,
    })
  } catch (emitErr) {
    return e.json(500, {
      success: false,
      message: 'Falha inesperada ao emitir a NFS-e: ' + String(emitErr),
    })
  }

  if (!resultado || !resultado.ok) {
    return e.json((resultado && resultado.statusHttp) || 500, {
      success: false,
      message: (resultado && resultado.error) || 'Falha ao emitir a NFS-e.',
      document: resultado && resultado.doc ? globalThis.__fiscalDocJson(resultado.doc) : null,
    })
  }

  return e.json(resultado.statusHttp || 200, {
    success: true,
    message: 'NFS-e enviada ao provedor com sucesso.',
    document: globalThis.__fiscalDocJson(resultado.doc),
  })
})

// =============================================================================
// GET /backend/v1/fiscal/status/{id} — consulta o status da nota no provedor
// =============================================================================

routerAdd('GET', '/backend/v1/fiscal/status/{id}', (e) => {
  const userId = e.auth && e.auth.id
  if (!userId) return e.unauthorizedError('Autenticação necessária')

  const docId = globalThis.__fiscalResolveDocId(e)
  if (!docId) {
    return e.json(400, {
      success: false,
      message: 'Informe o id do documento fiscal no caminho ou na query (?id=).',
    })
  }

  let doc = null
  try {
    doc = $app.findRecordById('fiscal_documents', docId)
  } catch (_) {
    return e.json(404, { success: false, message: 'Documento fiscal não encontrado.' })
  }

  // gate 0.0.297: cargo admin/contador OU dono do documento fiscal
  if (!globalThis.__fiscalUserCanAccess(e.auth, doc)) {
    return e.forbiddenError('Você não tem permissão para consultar este documento fiscal.')
  }

  let resultado = null
  try {
    resultado = globalThis.__fiscalQueryStatus(doc)
  } catch (queryErr) {
    return e.json(500, {
      success: false,
      message: 'Falha inesperada ao consultar o status da NFS-e: ' + String(queryErr),
    })
  }

  if (!resultado || !resultado.ok) {
    return e.json((resultado && resultado.statusHttp) || 500, {
      success: false,
      message: (resultado && resultado.error) || 'Falha ao consultar o status da NFS-e.',
    })
  }

  return e.json(resultado.statusHttp || 200, {
    success: true,
    message: 'Status da NFS-e atualizado.',
    document: globalThis.__fiscalDocJson(resultado.doc),
  })
})

// =============================================================================
// DELETE /backend/v1/fiscal/cancel/{id} — cancela a NFS-e no provedor
// =============================================================================

routerAdd('DELETE', '/backend/v1/fiscal/cancel/{id}', (e) => {
  const userId = e.auth && e.auth.id
  if (!userId) return e.unauthorizedError('Autenticação necessária')

  const docId = globalThis.__fiscalResolveDocId(e)
  if (!docId) {
    return e.json(400, {
      success: false,
      message: 'Informe o id do documento fiscal no caminho ou na query (?id=).',
    })
  }

  const body = e.requestInfo().body || {}
  const justificativa = String(body.justificativa || '').trim()
  if (justificativa.length < 15 || justificativa.length > 255) {
    return e.json(400, {
      success: false,
      message: 'A justificativa do cancelamento deve ter entre 15 e 255 caracteres.',
    })
  }

  let doc = null
  try {
    doc = $app.findRecordById('fiscal_documents', docId)
  } catch (_) {
    return e.json(404, { success: false, message: 'Documento fiscal não encontrado.' })
  }

  // gate 0.0.297: cargo admin/contador OU dono do documento fiscal
  if (!globalThis.__fiscalUserCanAccess(e.auth, doc)) {
    return e.forbiddenError('Você não tem permissão para cancelar este documento fiscal.')
  }

  let resultado = null
  try {
    resultado = globalThis.__fiscalCancel(doc, justificativa)
  } catch (cancelErr) {
    return e.json(500, {
      success: false,
      message: 'Falha inesperada ao cancelar a NFS-e: ' + String(cancelErr),
    })
  }

  if (!resultado || !resultado.ok) {
    return e.json((resultado && resultado.statusHttp) || 500, {
      success: false,
      message: (resultado && resultado.error) || 'Falha ao cancelar a NFS-e.',
      document: resultado && resultado.doc ? globalThis.__fiscalDocJson(resultado.doc) : null,
    })
  }

  return e.json(resultado.statusHttp || 200, {
    success: true,
    message: 'Cancelamento da NFS-e solicitado ao provedor.',
    document: globalThis.__fiscalDocJson(resultado.doc),
  })
})
