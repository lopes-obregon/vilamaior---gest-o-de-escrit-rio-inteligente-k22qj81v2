// fiscal_routes.js — rotas HTTP do módulo fiscal (NFS-e) sobre o adapter
// Focus NFe já publicado em globalThis.__fiscal* por fiscal_nfe.js (NÃO alterado aqui).
//
//   POST   /backend/v1/fiscal/emit        body {invoice_id} OU {fiscal_document_id}
//   GET    /backend/v1/fiscal/settings    devolve fiscal_settings SEM api_key (com config json)
//   GET    /backend/v1/fiscal/status/{id} (ou query ?id=)
//   DELETE /backend/v1/fiscal/cancel/{id} body {justificativa}  (15-255 caracteres)
//
// Caminho do FORMULÁRIO de emissão (multi-empresa): o frontend grava o
// fiscal_documents com status pendente_envio e snapshot do formulário em
// form_data (migration 0142) e chama /fiscal/emit com fiscal_document_id; a
// transmissão usa __fiscalEmitNfseFormulario (neste arquivo, mesmo padrão do
// adapter de fatura em fiscal_nfe.js).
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
    company_id: String(doc.getString('company_id') || ''),
    competencia: String(doc.getString('competencia') || ''),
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
      // bloco json livre da coleção (ex.: competencias_fechadas) — sem api_key
      config: globalThis.__fiscalParseConfig(settings),
    },
  })
})

// =============================================================================
// helpers do FORMULÁRIO de emissão (fiscal_document_id)
// =============================================================================

/**
 * Converte valor do snapshot do formulário ('1.234,56', '0,00', 1234.56) em
 * número. Retorna 0 quando vazio/inválido.
 */
globalThis.__fiscalNumeroDe = function (v) {
  if (v === null || v === undefined) return 0
  if (typeof v === 'number') return isFinite(v) ? v : 0
  let t = String(v).trim().replace(/\s/g, '').replace('R$', '')
  if (!t) return 0
  if (t.indexOf(',') !== -1) {
    t = t.replace(/\./g, '').replace(',', '.')
  }
  const n = Number(t)
  return isNaN(n) ? 0 : n
}

/**
 * Lê um campo json de fiscal_documents (form_data etc.) devolvendo objeto.
 * Aceita valor já parseado ou string json; {} quando vazio/inválido.
 */
globalThis.__fiscalParseJsonField = function (doc, field) {
  try {
    const v = doc.get(field)
    if (!v) return {}
    if (typeof v === 'object') return v
    const s = String(v)
    if (!s) return {}
    const p = JSON.parse(s)
    return p && typeof p === 'object' ? p : {}
  } catch (_) {
    return {}
  }
}

/**
 * Lê o bloco json `config` de fiscal_settings (ex.: competencias_fechadas).
 * NUNCA inclui api_key — é apenas o json livre de regras do escritório.
 */
globalThis.__fiscalParseConfig = function (settings) {
  try {
    const v = settings.get('config')
    if (!v) return null
    if (typeof v === 'object') return v
    const s = String(v)
    if (!s || s === 'null') return null
    const p = JSON.parse(s)
    return p && typeof p === 'object' ? p : null
  } catch (_) {
    return null
  }
}

/**
 * Transmite a NFS-e criada PELO FORMULÁRIO (fiscal_documents com form_data,
 * migration 0142) no provedor Focus NFe. Sem fatura vinculada.
 * ctx = { doc, userId } — doc é Record de fiscal_documents (pendente_envio).
 * Retorno: { ok, statusHttp, doc?, error?, details? }
 */
globalThis.__fiscalEmitNfseFormulario = function (ctx) {
  const doc = ctx.doc
  const userId = ctx.userId

  const cfg = globalThis.__fiscalLoadSettings(String(doc.getString('escritorio_id') || ''))
  if (!cfg.ok) {
    return { ok: false, statusHttp: 400, error: cfg.error, doc: doc }
  }
  const settings = cfg.settings

  // competência fechada (bloco json config das fiscal_settings) — bloqueio duro
  const configJson = globalThis.__fiscalParseConfig(settings)
  const fechadas = (configJson && configJson.competencias_fechadas) || []
  const competencia = String(doc.getString('competencia') || '').trim()
  if (competencia && fechadas.indexOf(competencia) !== -1) {
    return {
      ok: false,
      statusHttp: 400,
      error:
        'A competência ' +
        competencia +
        ' está fechada nas Configurações Fiscais — não é possível transmitir notas deste período.',
      doc: doc,
    }
  }

  const ambiente = String(
    doc.getString('ambiente') || settings.getString('ambiente') || 'HOMOLOGATION',
  ).toUpperCase()
  const baseUrl = globalThis.__fiscalBaseUrl(ambiente)
  const apiKey = String(settings.getString('api_key') || '').trim()

  // ---- snapshot do formulário -----------------------------------------------
  const fd = globalThis.__fiscalParseJsonField(doc, 'form_data')
  const emitente = fd.emitente || {}
  const tomador = fd.tomador || {}
  const servico = fd.servico || {}
  const valores = fd.valores || {}
  const rodape = fd.rodape || {}
  const resumo = valores.resumo || {}

  const valorServico = globalThis.__fiscalNumeroDe(
    resumo.valorServico !== undefined && resumo.valorServico !== null
      ? resumo.valorServico
      : valores.valor_servico,
  )
  if (valorServico <= 0) {
    return {
      ok: false,
      statusHttp: 400,
      error: 'Valor do serviço inválido (menor ou igual a zero) — revise o formulário.',
      doc: doc,
    }
  }

  const tomadorDoc = String(tomador.doc || '').replace(/\D/g, '')
  if (!tomadorDoc) {
    return {
      ok: false,
      statusHttp: 400,
      error: 'Tomador sem CPF/CNPJ no formulário — não é possível transmitir a NFS-e.',
      doc: doc,
    }
  }

  // prestador: snapshot do formulário; fallback para o CNPJ do escritório
  let prestadorCnpj = String(emitente.tax_id || '').replace(/\D/g, '')
  if (!prestadorCnpj) {
    try {
      prestadorCnpj = String(
        $app
          .findRecordById('escritorios', String(doc.getString('escritorio_id') || ''))
          .getString('cnpj') || '',
      ).replace(/\D/g, '')
    } catch (_) {
      prestadorCnpj = ''
    }
  }
  if (!prestadorCnpj) {
    return {
      ok: false,
      statusHttp: 400,
      error: 'CNPJ do prestador não informado (nem no formulário, nem no cadastro do escritório).',
      doc: doc,
    }
  }

  // ---- servico (Focus NFe) ----------------------------------------------------
  const servicoPayload = {
    aliquota: globalThis.__fiscalNumeroDe(valores.aliquota_iss),
    discriminacao:
      String(servico.descricao || '').trim() ||
      String(settings.getString('descricao_padrao') || '').trim() ||
      'Prestação de serviços.',
    iss_retido: Boolean(valores.iss_retido),
    valor_servicos: valorServico,
  }
  if (servico.codigo_lc116) servicoPayload.item_lista_servico = String(servico.codigo_lc116)
  if (servico.codigo_municipal) {
    servicoPayload.codigo_tributario_municipio = String(servico.codigo_municipal)
  }
  if (servico.cnae) servicoPayload.codigo_cnae = String(servico.cnae)

  const descIncond = globalThis.__fiscalNumeroDe(valores.desconto_incondicionado)
  const descCond = globalThis.__fiscalNumeroDe(valores.desconto_condicionado)
  if (descIncond > 0) servicoPayload.desconto_incondicionado = descIncond
  if (descCond > 0) servicoPayload.desconto_condicionado = descCond

  // retenções federais (somente as informadas)
  const retMap = [
    ['ret_ir', 'valor_ir'],
    ['ret_inss', 'valor_inss'],
    ['ret_pis', 'valor_pis'],
    ['ret_cofins', 'valor_cofins'],
    ['ret_csll', 'valor_csll'],
  ]
  for (const par of retMap) {
    const v = globalThis.__fiscalNumeroDe(valores[par[0]])
    if (v > 0) servicoPayload[par[1]] = v
  }

  // ---- tomador -----------------------------------------------------------------
  const tomadorPayload = {
    cpf_cnpj: tomadorDoc,
    razao_social: String(tomador.nome || '').trim() || 'Tomador de Serviço',
  }
  const tomadorEmail = String(tomador.email || '').trim()
  if (tomadorEmail) tomadorPayload.email = tomadorEmail

  const endTomador = {}
  const mapEnd = [
    ['cep', 'cep'],
    ['logradouro', 'logradouro'],
    ['numero', 'numero'],
    ['complemento', 'complemento'],
    ['bairro', 'bairro'],
    ['uf', 'uf'],
  ]
  for (const m of mapEnd) {
    const v = String(tomador[m[0]] || '').trim()
    if (v) endTomador[m[1]] = v
  }
  const ibgeTomador = String(tomador.municipio_ibge || '').trim()
  if (ibgeTomador) endTomador.codigo_municipio = ibgeTomador
  if (Object.keys(endTomador).length > 0) tomadorPayload.endereco = endTomador

  // ---- prestador + payload -------------------------------------------------------
  const prestadorPayload = { cnpj: prestadorCnpj }
  const imPrestador = String(emitente.im || '').trim()
  if (imPrestador) prestadorPayload.inscricao_municipal = imPrestador
  const ibgePrestador =
    String(emitente.municipio_ibge || '').trim() ||
    String(settings.getString('municipio_ibge') || '').trim()
  if (ibgePrestador) prestadorPayload.codigo_municipio = ibgePrestador

  const payload = {
    data_emissao: new Date().toISOString().slice(0, 10),
    natureza_operacao: 'Prestação de serviços',
    // CRT '1' = Simples Nacional (0142 users.fiscal_crt)
    optante_simples_nacional: String(emitente.crt || '').trim() === '1',
    status: 'Processando',
    prestador: prestadorPayload,
    tomador: tomadorPayload,
    servico: servicoPayload,
  }
  const infoCompl = String(rodape.info_complementares || '').trim()
  if (infoCompl) payload.informacoes_complementares = infoCompl

  // ref determinística no provedor = id do documento (idempotência)
  let ref = String(doc.getString('external_id') || '').trim()
  if (!ref) {
    ref = 'doc_' + String(doc.id)
    doc.set('external_id', ref)
  }

  // ---- chamada HTTP ----------------------------------------------------------------
  const url = baseUrl + '/v2/nfse?ref=' + encodeURIComponent(ref)
  let resposta = null
  try {
    resposta = $http.send({
      url: url,
      method: 'POST',
      headers: {
        Authorization: globalThis.__fiscalAuthHeader(apiKey),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      timeout: 30,
    })
  } catch (httpErr) {
    return {
      ok: false,
      statusHttp: 502,
      error: 'Falha de conexão com o provedor Focus NFe: ' + String(httpErr && httpErr.message),
      details: null,
      doc: doc,
    }
  }

  if (resposta.statusCode === 401) {
    return {
      ok: false,
      statusHttp: 401,
      error:
        'Chave de API do provedor fiscal inválida (401). Revise a api_key em Configurações Fiscais.',
      doc: doc,
    }
  }

  const respBody = resposta.json || {}
  const mappedStatus = globalThis.__fiscalMapStatus(respBody.status || '')

  // ---- persistência em fiscal_documents ---------------------------------------------
  try {
    doc.set('provedor', 'focus_nfe')
    doc.set('ambiente', ambiente)
    doc.set('status', mappedStatus)
    doc.set('numero', String(respBody.numero || respBody.numero_nfse || ''))
    doc.set('serie', String(respBody.serie || ''))
    doc.set('verification_code', String(respBody.codigo_verificacao || ''))
    if (respBody.pdf) doc.set('pdf_url', String(respBody.pdf))
    if (respBody.xml) doc.set('xml_url', String(respBody.xml))
    doc.set(
      'error_message',
      mappedStatus === 'rejeitada' ? globalThis.__fiscalExtractError(respBody) : '',
    )
    doc.set('raw_response', JSON.stringify(respBody))
    doc.set('return_history', JSON.stringify({ quando: new Date().toISOString(), ref: ref }))
    $app.save(doc)
  } catch (saveErr) {
    console.error('[fiscal] falha ao gravar fiscal_documents (formulário):', saveErr)
    return {
      ok: false,
      statusHttp: 500,
      error: 'Nota aceita pelo provedor, mas houve falha ao gravar o documento fiscal no sistema.',
      details: respBody,
      doc: doc,
    }
  }

  return {
    ok: mappedStatus !== 'rejeitada',
    statusHttp: mappedStatus === 'rejeitada' ? 422 : 201,
    doc: doc,
    error: mappedStatus === 'rejeitada' ? globalThis.__fiscalExtractError(respBody) : '',
    details: respBody,
    userId: userId,
  }
}

// =============================================================================
// POST /backend/v1/fiscal/emit — emite NFS-e da fatura (invoice_id) OU do
// formulário (fiscal_document_id) via Focus NFe
// =============================================================================

routerAdd('POST', '/backend/v1/fiscal/emit', (e) => {
  const userId = e.auth && e.auth.id
  if (!userId) return e.unauthorizedError('Autenticação necessária')

  const body = e.requestInfo().body || {}
  const docFormId = String(body.fiscal_document_id || body.fiscalDocumentId || '').trim()
  const invoiceId = String(body.invoice_id || body.invoiceId || '').trim()

  // ---- caminho do FORMULÁRIO (fiscal_document_id) ---------------------------
  if (docFormId) {
    let doc = null
    try {
      doc = $app.findRecordById('fiscal_documents', docFormId)
    } catch (_) {
      return e.json(404, { success: false, message: 'Documento fiscal não encontrado.' })
    }

    // gate 0.0.297: cargo admin/contador OU dono do documento fiscal
    if (!globalThis.__fiscalUserCanAccess(e.auth, doc)) {
      return e.forbiddenError('Você não tem permissão para transmitir este documento fiscal.')
    }

    const statusAtual = String(doc.getString('status') || '')
    if (statusAtual === 'autorizada' || statusAtual === 'processando') {
      return e.json(200, {
        success: true,
        message: 'Este documento já foi transmitido ao provedor (nada foi reemitido).',
        document: globalThis.__fiscalDocJson(doc),
      })
    }
    if (statusAtual !== 'pendente_envio') {
      return e.json(400, {
        success: false,
        message:
          'Somente documentos com status PENDENTE_ENVIO podem ser transmitidos. Status atual: ' +
          (statusAtual || 'vazio') +
          '.',
      })
    }

    let resultado = null
    try {
      resultado = globalThis.__fiscalEmitNfseFormulario({ doc: doc, userId: userId })
    } catch (emitErr) {
      return e.json(500, {
        success: false,
        message: 'Falha inesperada ao transmitir a NFS-e: ' + String(emitErr),
      })
    }

    if (!resultado || !resultado.ok) {
      return e.json((resultado && resultado.statusHttp) || 500, {
        success: false,
        message: (resultado && resultado.error) || 'Falha ao transmitir a NFS-e.',
        document: resultado && resultado.doc ? globalThis.__fiscalDocJson(resultado.doc) : null,
      })
    }

    return e.json(resultado.statusHttp || 200, {
      success: true,
      message: 'NFS-e enviada ao provedor com sucesso.',
      document: globalThis.__fiscalDocJson(resultado.doc),
    })
  }

  if (!invoiceId) {
    return e.json(400, {
      success: false,
      message:
        'Informe fiscal_document_id (emissão pelo formulário) ou invoice_id (emissão por fatura).',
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
