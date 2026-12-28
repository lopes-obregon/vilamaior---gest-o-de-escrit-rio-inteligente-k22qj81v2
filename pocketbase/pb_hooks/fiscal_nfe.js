/// <reference path="../pb_data/types.d.ts" />
// fiscal_nfe.js — PARTE 2 do módulo fiscal (backend): adapter do gateway Focus NFe
// + persistência em fiscal_documents. Sem telas frontend (parte 3).
//
// Modelo de processamento Focus NFe (documentação oficial):
//   Emitir:    POST {base}/v2/nfse?ref=...        -> 201/202 (aceita, em processamento)
//   Consultar: GET  {base}/v2/nfse/{referencia}   -> 200 (status atual da nota)
//   Cancelar:  DELETE {base}/v2/nfse/{referencia} -> 200 (síncrono, exige justificativa
//              de 15 a 255 caracteres). Cancelamento é DEFINITIVO.
//   Base homologação: https://homologacao.focusnfe.com.br
//   Base produção:    https://api.focusnfe.com.br
//   Autenticação: Basic, token como usuário, senha vazia.
//
// JSVM (regras do projeto):
//  - aspas DUPLAS falham silenciosamente nos filtros — usar aspas simples no filtro
//    e {:param} para valores dinâmicos.
//  - declarações top-level NÃO são visíveis dentro de callbacks (pool de VM
//    separado): toda função compartilhada é publicada em globalThis e chamada
//    pelos hooks (mesmo padrão de integrity_audit.js).
//
// O módulo NUNCA emite sem provedor/api_key configurada: erro claro em português.
// A api_key do provedor vive em fiscal_settings.api_key (campo protegido) e NUNCA
// volta em resposta de API nem vai para logs.

// =============================================================================
// helpers básicos (JSVM sem topo compartilhado: tudo dentro de globalThis.*)
// =============================================================================

/**
 * Monta a URL base do provedor a partir do ambiente.
 * Retorna '' quando o ambiente é desconhecido.
 */
globalThis.__fiscalBaseUrl = function (ambiente) {
  const amb = String(ambiente || 'HOMOLOGATION').toUpperCase()
  if (amb === 'PRODUCTION') return 'https://api.focusnfe.com.br'
  return 'https://homologacao.focusnfe.com.br'
}

/**
 * Autenticação Basic da Focus NFe (token como usuário, senha vazia).
 */
globalThis.__fiscalAuthHeader = function (token) {
  return 'Basic ' + btoa(String(token) + ':')
}

/**
 * Carrega o registro do provedor e valida a configuração mínima.
 * Retorna { ok, error, settings } — ok=false => error é mensagem em português.
 */
globalThis.__fiscalLoadSettings = function (escritorioId) {
  let settings = null
  try {
    const list = $app.findRecordsByFilter(
      'fiscal_settings',
      'escritorio_id = {:esc}',
      '-created',
      1,
      0,
      { esc: String(escritorioId || '') },
    )
    if (list && list.length > 0) settings = list[0]
  } catch (_) {
    settings = null
  }

  if (!settings) {
    return {
      ok: false,
      error:
        'Configuração fiscal do escritório não encontrada. Configure o provedor de NFS-e em Configurações Fiscais antes de emitir.',
    }
  }

  const provider = String(settings.getString('provider') || '')
  const apiKey = String(settings.getString('api_key') || '').trim()
  const ambiente = String(settings.getString('ambiente') || 'HOMOLOGATION').toUpperCase()

  if (!provider || provider === 'none') {
    return {
      ok: false,
      error:
        'Provedor de NFS-e não configurado. Selecione o provedor (ex.: Focus NFe) em Configurações Fiscais.',
    }
  }
  if (!apiKey) {
    return {
      ok: false,
      error:
        'A chave de API (api_key) do provedor de NFS-e não está configurada em Configurações Fiscais. Em HOMOLOGATION a Focus NFe também exige o token de homologação.',
    }
  }
  if (!ambiente || (ambiente !== 'HOMOLOGATION' && ambiente !== 'PRODUCTION')) {
    return {
      ok: false,
      error: 'Ambiente fiscal inválido nas Configurações Fiscais (use HOMOLOGATION ou PRODUCTION).',
    }
  }

  return { ok: true, error: '', settings: settings }
}

/**
 * Mapeia o status retornado pela Focus NFe para os valores do select `status`
 * de fiscal_documents (pendente_envio | processando | autorizada | cancelada | rejeitada).
 */
globalThis.__fiscalMapStatus = function (focusStatus) {
  const s = String(focusStatus || '').toLowerCase()
  if (s === 'autorizada') return 'autorizada'
  if (s === 'cancelada') return 'cancelada'
  if (s === 'erro_autorizacao' || s === 'erro de autorizacao' || s === 'rejeitada') {
    return 'rejeitada'
  }
  if (s === 'processando' || s === 'processando_autorizacao') return 'processando'
  return 'processando'
}

/**
 * Extrai a mensagem de erro legível de uma resposta JSON da Focus NFe.
 */
globalThis.__fiscalExtractError = function (payload) {
  if (!payload) return ''
  if (typeof payload === 'string') return payload
  if (payload.error) {
    if (typeof payload.error === 'string') return payload.error
    if (payload.error.message) return String(payload.error.message)
  }
  if (payload.message) return String(payload.message)
  if (payload.errors) {
    try {
      return JSON.stringify(payload.errors)
    } catch (_) {}
  }
  return ''
}

// =============================================================================
// EMISSÃO
// =============================================================================

/**
 * Emite a NFS-e de uma fatura no provedor e grava o documento em fiscal_documents.
 * Idempotente: se já existir documento AUTHORIZED ou PROCESSING para a fatura,
 * retorna o existente sem reemitir.
 *
 * ctx = { invoice, settings, userId }
 * invoice/settings já são Records do PocketBase.
 * Retorno: { ok, statusHttp, doc?, error?, details? }
 */
globalThis.__fiscalEmitNfse = function (ctx) {
  const invoice = ctx.invoice
  const settings = ctx.settings
  const userId = ctx.userId

  const invoiceId = String(invoice.id)
  const escritorioId = String(invoice.getString('escritorio_id') || '')

  // ---- IDEMPOTÊNCIA: documento já em AUTHORIZED ou PROCESSING? não reemite ----
  let existente = null
  try {
    const lista = $app.findRecordsByFilter(
      'fiscal_documents',
      'invoice_id = {:inv} && provedor = {:prov} && (status = {:st1} || status = {:st2})',
      '-created',
      1,
      0,
      { inv: invoiceId, prov: 'focus_nfe', st1: 'autorizada', st2: 'processando' },
    )
    if (lista && lista.length > 0) existente = lista[0]
  } catch (_) {
    existente = null
  }

  if (existente) {
    return {
      ok: true,
      statusHttp: 200,
      doc: existente,
      error: '',
      details: 'Nota fiscal já existe para esta fatura (documento reutilizado, nada foi emitido).',
    }
  }

  // ---- dados do tomador (cliente) -------------------------------------------
  const clientId = String(invoice.getString('client_id') || '')
  let client = null
  try {
    client = $app.findRecordById('users', clientId)
  } catch (_) {
    client = null
  }

  if (!client) {
    return {
      ok: false,
      statusHttp: 400,
      error: 'Fatura sem cliente vinculado — não é possível emitir NFS-e.',
    }
  }

  // ---- dados do prestador (escritório) ---------------------------------------
  let escritorio = null
  try {
    escritorio = $app.findRecordById('escritorios', escritorioId)
  } catch (_) {
    escritorio = null
  }
  if (!escritorio) {
    return { ok: false, statusHttp: 400, error: 'Escritório da fatura não encontrado.' }
  }

  const prestadorCnpj = String(escritorio.getString('cnpj') || '').trim()
  if (!prestadorCnpj) {
    return {
      ok: false,
      statusHttp: 400,
      error: 'CNPJ do prestador (escritório) não cadastrado — não é possível emitir NFS-e.',
    }
  }

  const ambiente = String(settings.getString('ambiente') || 'HOMOLOGATION').toUpperCase()
  const baseUrl = globalThis.__fiscalBaseUrl(ambiente)
  const apiKey = String(settings.getString('api_key') || '').trim()

  // ---- itens de serviço -------------------------------------------------------
  const valorFatura = Number(invoice.getFloat('amount')) || 0
  if (valorFatura <= 0) {
    return {
      ok: false,
      statusHttp: 400,
      error: 'Valor da fatura inválido (menor ou igual a zero).',
    }
  }

  const itemsJson = invoice.getString('items') || '[]'
  let itens = []
  try {
    itens = JSON.parse(itemsJson) || []
  } catch (_) {
    itens = []
  }
  if (!Array.isArray(itens) || itens.length === 0) {
    itens = [{ description: 'Serviços contábeis', amount: valorFatura }]
  }

  // descrição da discriminação: junta as descrições dos itens da fatura,
  // ou cai para descricao_padrao das configurações fiscais.
  const descricaoPadrao = String(settings.getString('descricao_padrao') || '').trim()
  const partes = []
  for (const it of itens) {
    const d = String(it && it.description ? it.description : '').trim()
    if (d) partes.push(d)
  }
  const discriminacao =
    partes.join('; ').slice(0, 2000) ||
    descricaoPadrao ||
    'Prestação de serviços contábeis e de assessoria.'

  // ---- monta payload Focus NFe -----------------------------------------------
  const aliquota = Number(settings.getFloat('aliquota')) || 0
  const itemListaServico = String(settings.getString('item_lista_servico') || '').trim()
  const codigoTribMunicipio = String(settings.getString('codigo_tributario_municipio') || '').trim()
  const municipioIbge = String(settings.getString('municipio_ibge') || '').trim()
  const issRetido = Boolean(settings.getBool('iss_retido'))

  const servico = {
    aliquota: aliquota,
    discriminacao: discriminacao,
    iss_retido: issRetido,
    valor_servicos: valorFatura,
  }
  if (itemListaServico) servico.item_lista_servico = itemListaServico
  if (codigoTribMunicipio) servico.codigo_tributario_municipio = codigoTribMunicipio

  const tomador = {
    cpf_cnpj: String(client.getString('tax_id') || '').replace(/\D/g, ''),
    razao_social: String(client.getString('name') || '').trim(),
    email: String(client.getString('email') || '').trim(),
  }
  if (!tomador.razao_social) tomador.razao_social = 'Tomador de Serviço'
  if (!tomador.cpf_cnpj) {
    return {
      ok: false,
      statusHttp: 400,
      error: 'Cliente sem CPF/CNPJ cadastrado — não é possível emitir NFS-e.',
    }
  }

  // Endereço do tomador é opcional em boa parte das prefeituras, mas quando
  // informado, precisa ser coerente. Envia apenas o que existe.
  const enderecoTomador = {}
  const endLog = String(client.getString('address_street') || '').trim()
  const endNum = String(client.getString('address_number') || '').trim()
  const endCompl = String(client.getString('address_complement') || '').trim()
  const endBairro = String(client.getString('address_neighborhood') || '').trim()
  const endCep = String(client.getString('address_zip') || '').trim()
  const endUf = String(client.getString('address_uf') || '').trim()
  const endCidade = String(client.getString('address_city') || '').trim()
  if (endLog) enderecoTomador.logradouro = endLog
  if (endNum) enderecoTomador.numero = endNum
  if (endCompl) enderecoTomador.complemento = endCompl
  if (endBairro) enderecoTomador.bairro = endBairro
  if (endCep) enderecoTomador.cep = endCep
  if (endUf) enderecoTomador.uf = endUf
  if (endCidade) enderecoTomador.municipio = endCidade
  if (Object.keys(enderecoTomador).length > 0) tomador.endereco = enderecoTomador

  const payload = {
    data_emissao: new Date().toISOString().slice(0, 10),
    natureza_operacao: 'Prestação de serviços',
    optante_simples_nacional: false,
    status: 'Processando',
    prestador: {
      cnpj: prestadorCnpj,
      razao_social: String(escritorio.getString('nome') || '').trim(),
      // campos opcionais do prestador
      inscricao_municipal: '',
      codigo_municipio: municipioIbge,
    },
    tomador: tomador,
    servico: servico,
  }

  // ref determinística = id da fatura (garante idempotência também no provedor)
  const ref = 'gv_' + invoiceId

  // ---- chamada HTTP -----------------------------------------------------------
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
    }
  }

  const respBody = resposta.json || {}
  const rawJson = resposta.json || resposta.body || {}
  const provedorStatus = String(respBody.status || '')
  const mappedStatus = globalThis.__fiscalMapStatus(provedorStatus)

  // ---- persistência em fiscal_documents ---------------------------------------
  let doc = null
  try {
    const fiscalCol = $app.findCollectionByNameOrId('fiscal_documents')

    // reusa um documento pendente_envio pré-existente para a mesma fatura, se houver
    let reuse = null
    try {
      const pendentes = $app.findRecordsByFilter(
        'fiscal_documents',
        'invoice_id = {:inv} && provedor = {:prov} && status = {:st1}',
        '-created',
        1,
        0,
        { inv: invoiceId, prov: 'focus_nfe', st1: 'pendente_envio' },
      )
      if (pendentes && pendentes.length > 0) reuse = pendentes[0]
    } catch (_) {
      reuse = null
    }

    doc = reuse || new Record(fiscalCol)

    doc.set('type', 'NFS-e')
    doc.set('provedor', 'focus_nfe')
    doc.set('ambiente', ambiente)
    doc.set('status', mappedStatus)
    doc.set('invoice_id', invoiceId)
    doc.set('client_id', String(client.id))
    doc.set('escritorio_id', escritorioId)
    doc.set('created_by', String(userId || ''))
    doc.set('external_id', String(respBody.ref || ref))
    doc.set('numero', String(respBody.numero || respBody.numero_nfse || ''))
    doc.set('serie', String(respBody.serie || ''))
    doc.set('verification_code', String(respBody.codigo_verificacao || ''))
    doc.set('pdf_url', String(respBody.pdf || respBody.pdf_url || ''))
    doc.set('xml_url', String(respBody.xml || respBody.xml_url || ''))
    doc.set('valor', valorFatura)
    doc.set('value', valorFatura)
    doc.set('number', String(respBody.numero || respBody.numero_nfse || ''))
    doc.set('issue_date', new Date().toISOString().slice(0, 10))
    doc.set('data_emissao', new Date().toISOString())
    doc.set(
      'error_message',
      mappedStatus === 'rejeitada' ? globalThis.__fiscalExtractError(respBody) : '',
    )
    doc.set('raw_response', JSON.stringify(rawJson))
    $app.save(doc)
  } catch (saveErr) {
    console.error('[fiscal] falha ao gravar fiscal_documents:', saveErr)
    return {
      ok: false,
      statusHttp: 500,
      error: 'Nota aceita pelo provedor, mas houve falha ao gravar o documento fiscal no sistema.',
      details: respBody,
    }
  }

  return {
    ok: mappedStatus !== 'rejeitada',
    statusHttp: mappedStatus === 'rejeitada' ? 422 : 201,
    doc: doc,
    error: mappedStatus === 'rejeitada' ? globalThis.__fiscalExtractError(respBody) : '',
    details: respBody,
  }
}

// =============================================================================
// CONSULTA DE STATUS
// =============================================================================

/**
 * Consulta o status da nota no provedor e atualiza o registro em fiscal_documents.
 * doc = Record de fiscal_documents (precisa ter external_id).
 * Retorno: { ok, statusHttp, doc?, error?, details? }
 */
globalThis.__fiscalQueryStatus = function (doc) {
  const provedor = String(doc.getString('provedor') || '')
  const externalId = String(doc.getString('external_id') || '')
  if (provedor !== 'focus_nfe') {
    return {
      ok: false,
      statusHttp: 400,
      error: 'Provedor do documento não suportado nesta operação.',
    }
  }
  if (!externalId) {
    return {
      ok: false,
      statusHttp: 400,
      error:
        'Documento fiscal sem referência externa (external_id) — não é possível consultar o provedor.',
    }
  }

  const invoiceId = String(doc.getString('invoice_id') || '')
  let escritorioId = String(doc.getString('escritorio_id') || '')
  if (!escritorioId && invoiceId) {
    try {
      const inv = $app.findRecordById('invoices', invoiceId)
      escritorioId = String(inv.getString('escritorio_id') || '')
    } catch (_) {
      escritorioId = ''
    }
  }
  if (!escritorioId) {
    return { ok: false, statusHttp: 400, error: 'Documento fiscal sem escritório vinculado.' }
  }

  const cfg = globalThis.__fiscalLoadSettings(escritorioId)
  if (!cfg.ok) {
    return { ok: false, statusHttp: 400, error: cfg.error }
  }
  const ambiente = String(cfg.settings.getString('ambiente') || 'HOMOLOGATION').toUpperCase()
  const baseUrl = globalThis.__fiscalBaseUrl(ambiente)
  const apiKey = String(cfg.settings.getString('api_key') || '').trim()

  // ref determinística gv_ + id da fatura
  const refParam = externalId.indexOf('gv_') === 0 ? externalId : 'gv_' + invoiceId
  const url = baseUrl + '/v2/nfse/' + encodeURIComponent(refParam)

  let resposta = null
  try {
    resposta = $http.send({
      url: url,
      method: 'GET',
      headers: { Authorization: globalThis.__fiscalAuthHeader(apiKey) },
      timeout: 25,
    })
  } catch (httpErr) {
    return {
      ok: false,
      statusHttp: 502,
      error: 'Falha de conexão com o provedor Focus NFe: ' + String(httpErr && httpErr.message),
    }
  }

  if (resposta.statusCode === 401) {
    return {
      ok: false,
      statusHttp: 401,
      error:
        'Chave de API do provedor fiscal inválida (401). Revise a api_key em Configurações Fiscais.',
    }
  }

  if (resposta.statusCode < 200 || resposta.statusCode >= 300) {
    return {
      ok: false,
      statusHttp: 502,
      error:
        'O provedor Focus NFe retornou HTTP ' +
        resposta.statusCode +
        ' na consulta da nota. Tente novamente; se persistir, revise a configuração do município/prestador.',
      details: resposta.json || null,
    }
  }

  const body = resposta.json || {}
  const mappedStatus = globalThis.__fiscalMapStatus(body.status || '')
  const cCode = String(body.codigo_verificacao || body.codigo_verificacao_ || '')
  const numero = String(body.numero || body.numero_nfse || '')

  doc.set('status', mappedStatus)
  doc.set('numero', numero)
  doc.set('number', numero)
  doc.set('serie', String(body.serie || ''))
  if (cCode) doc.set('verification_code', cCode)
  if (body.pdf) doc.set('pdf_url', String(body.pdf))
  if (body.xml) doc.set('xml_url', String(body.xml))
  if (body.data_emissao) {
    try {
      doc.set('data_emissao', new Date(String(body.data_emissao)).toISOString())
    } catch (_) {
      // formato de data não reconhecido: mantém o valor anterior
    }
  }
  doc.set(
    'error_message',
    mappedStatus === 'rejeitada' ? globalThis.__fiscalExtractError(body) : '',
  )
  doc.set('raw_response', JSON.stringify(body))
  try {
    $app.save(doc)
  } catch (saveErr) {
    console.error('[fiscal] falha ao atualizar fiscal_documents na consulta:', saveErr)
    return {
      ok: false,
      statusHttp: 500,
      error: 'Provedor respondeu, mas houve falha ao atualizar o documento fiscal no sistema.',
      details: body,
    }
  }

  return { ok: true, statusHttp: 200, doc: doc, error: '', details: body }
}

// =============================================================================
// CANCELAMENTO
// =============================================================================

/**
 * Cancela a nota autorizada no provedor (DELETE síncrono, justificativa 15-255
 * caracteres) e grava status cancelada em fiscal_documents.
 * Retorno: { ok, statusHttp, doc?, error?, details? }
 */
globalThis.__fiscalCancel = function (doc, motivo) {
  const provedor = String(doc.getString('provedor') || '')
  const externalId = String(doc.getString('external_id') || '')
  const justificativa = String(motivo || '').trim()

  if (provedor !== 'focus_nfe') {
    return {
      ok: false,
      statusHttp: 400,
      error: 'Provedor do documento não suportado nesta operação.',
    }
  }
  if (!externalId) {
    return {
      ok: false,
      statusHttp: 400,
      error: 'Documento fiscal sem referência externa (external_id) — não é possível cancelar.',
    }
  }
  if (justificativa.length < 15 || justificativa.length > 255) {
    return {
      ok: false,
      statusHttp: 400,
      error:
        'A justificativa de cancelamento deve ter entre 15 e 255 caracteres (exigência do provedor fiscal).',
    }
  }
  if (String(doc.getString('status') || '') !== 'autorizada') {
    return {
      ok: false,
      statusHttp: 400,
      error:
        'Somente notas com status AUTORIZADA podem ser canceladas. Consulte o status atual antes de tentar novamente.',
    }
  }

  const invoiceId = String(doc.getString('invoice_id') || '')
  let escritorioId = String(doc.getString('escritorio_id') || '')
  if (!escritorioId && invoiceId) {
    try {
      const inv = $app.findRecordById('invoices', invoiceId)
      escritorioId = String(inv.getString('escritorio_id') || '')
    } catch (_) {
      escritorioId = ''
    }
  }
  if (!escritorioId) {
    return { ok: false, statusHttp: 400, error: 'Documento fiscal sem escritório vinculado.' }
  }

  const cfg = globalThis.__fiscalLoadSettings(escritorioId)
  if (!cfg.ok) return { ok: false, statusHttp: 400, error: cfg.error }

  const ambiente = String(cfg.settings.getString('ambiente') || 'HOMOLOGATION').toUpperCase()
  const baseUrl = globalThis.__fiscalBaseUrl(ambiente)
  const apiKey = String(cfg.settings.getString('api_key') || '').trim()

  const refParam = externalId.indexOf('gv_') === 0 ? externalId : 'gv_' + invoiceId
  const url = baseUrl + '/v2/nfse/' + encodeURIComponent(refParam)

  let resposta = null
  try {
    resposta = $http.send({
      url: url,
      method: 'DELETE',
      headers: {
        Authorization: globalThis.__fiscalAuthHeader(apiKey),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ justificativa: justificativa }),
      timeout: 30,
    })
  } catch (httpErr) {
    return {
      ok: false,
      statusHttp: 502,
      error: 'Falha de conexão com o provedor Focus NFe: ' + String(httpErr && httpErr.message),
    }
  }

  if (resposta.statusCode === 401) {
    return {
      ok: false,
      statusHttp: 401,
      error:
        'Chave de API do provedor fiscal inválida (401). Revise a api_key em Configurações Fiscais.',
    }
  }

  const body = resposta.json || {}
  if (resposta.statusCode < 200 || resposta.statusCode >= 300) {
    // falha síncrona: não marca cancelada, mas grava a resposta para auditoria
    doc.set('raw_response', JSON.stringify(body))
    try {
      $app.save(doc)
    } catch (_) {}
    return {
      ok: false,
      statusHttp: 502,
      error:
        'O provedor Focus NFe recusou o cancelamento (HTTP ' +
        resposta.statusCode +
        '). A nota continua AUTORIZADA. Detalhes foram gravados em raw_response.',
      details: body,
    }
  }

  doc.set('status', 'cancelada')
  doc.set('error_message', '')
  doc.set('raw_response', JSON.stringify(body))
  try {
    $app.save(doc)
  } catch (saveErr) {
    console.error('[fiscal] falha ao gravar cancelamento em fiscal_documents:', saveErr)
    return {
      ok: false,
      statusHttp: 500,
      error: 'Provedor confirmou o cancelamento, mas houve falha ao gravar o documento no sistema.',
      details: body,
    }
  }

  return { ok: true, statusHttp: 200, doc: doc, error: '', details: body }
}
