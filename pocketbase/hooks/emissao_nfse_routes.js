// emissao_nfse_routes.js — backend do formulário de emissão de NFS-e (multi-empresa).
//
// GET /backend/v1/fiscal/emitentes?q=...
//   Busca empresas emitentes (coleção users, clientes do escritório do usuário):
//   por CNPJ/CPF (numérico ou com pontuação) ou por razão social/nome (~contém).
//   Devolve também os dados fiscais 1:1 já existentes na própria linha do
//   cliente em users (fiscal_*, cert_a1_validade) e o indicador
//   certificado_valido (data > hoje) para o alerta "Válido até DD/MM/AAAA".
//
// GET /backend/v1/fiscal/emitentes/{id} → mesma resposta para um cliente.
//
// GET /backend/v1/fiscal/last-numero?ambiente=..&serie=..
//   Último número usado pelo escritório+ambiente+serie em fiscal_documents
//   (para sugerir numeração automática).
//
// Segue fiscal_routes.js (0.0.297): rota autenticada; leitura restrita a
// clientes do escritório do usuário (users.escritorio_id = auth.escritorio_id),
// roles admin/contador/desenvolvedor/assistente/staff — nunca expõe api_key nem
// dados de outro escritório. Mensagens em português.
//
// JSVM: filtros com aspas SIMPLES + {:param} (aspas duplas falham em silêncio).

globalThis.__nfseValidCertDate = function (raw) {
  if (!raw) return null
  var s = String(raw).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    var d = new Date(s.slice(0, 10) + 'T12:00:00Z')
    return isNaN(d.getTime()) ? null : d
  }
  var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (m) {
    var d2 = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 12, 0, 0)
    return isNaN(d2.getTime()) ? null : d2
  }
  return null
}

globalThis.__nfseEmitenteJson = function (u) {
  var validade = String(u.getString('cert_a1_validade') || '').trim()
  var dataValidade = globalThis.__nfseValidCertDate(validade)
  var valido = dataValidade ? dataValidade.getTime() > Date.now() : false
  return {
    id: String(u.id || ''),
    name: String(u.getString('name') || ''),
    tax_id: String(u.getString('tax_id') || ''),
    email: String(u.getString('email') || ''),
    phone: String(u.getString('phone') || ''),
    role: String(u.getString('role') || ''),
    classification: String(u.getString('classification') || ''),
    fiscal_uf: String(u.getString('fiscal_uf') || ''),
    fiscal_municipio_ibge: String(u.getString('fiscal_municipio_ibge') || ''),
    fiscal_ie: String(u.getString('fiscal_ie') || ''),
    fiscal_im: String(u.getString('fiscal_im') || ''),
    fiscal_crt: String(u.getString('fiscal_crt') || ''),
    cert_a1_validade: validade,
    certificado_valido: valido,
  }
}

globalThis.__nfseCargoOk = function (auth) {
  if (!auth) return false
  var cargo = String(auth.getString('role') || '')
  return ['admin', 'contador', 'desenvolvedor', 'assistente', 'staff'].indexOf(cargo) !== -1
}

routerAdd('GET', '/backend/v1/fiscal/emitentes', function (e) {
  var auth = e.auth
  if (!auth || !auth.id) {
    return e.unauthorizedError('Faça login para buscar as empresas emitentes.')
  }
  if (!globalThis.__nfseCargoOk(auth)) {
    return e.json(403, {
      success: false,
      message: 'Seu perfil não tem acesso à emissão de notas fiscais.',
    })
  }

  var escritorioId = String(auth.getString('escritorio_id') || '').trim()
  if (!escritorioId) {
    return e.json(400, {
      success: false,
      message:
        'Seu usuário não está vinculado a um escritório. Configurações Fiscais → Dados do Escritório.',
    })
  }

  var q = ''
  var limite = 25
  try {
    var qp = e.requestInfo().query || {}
    q = String(qp.q || '').trim()
    var ql = Number(qp.limit)
    if (ql && ql > 0 && ql <= 100) limite = ql
  } catch (_) {}

  var filtro = 'escritorio_id = {:esc}'
  var params = { esc: escritorioId }

  if (q) {
    var digitos = q.replace(/[^0-9]/g, '')
    if (digitos.length >= 11) {
      filtro = 'escritorio_id = {:esc} && (tax_id ~ {:qd} || tax_id = {:raw})'
      params.qd = digitos
      params.raw = q
    } else {
      filtro = 'escritorio_id = {:esc} && name ~ {:q}'
      params.q = q
    }
  }

  var lista = []
  try {
    lista = $app.findRecordsByFilter('users', filtro, 'name', limite, 0, params)
  } catch (findErr) {
    return e.json(500, {
      success: false,
      message: 'Falha ao buscar as empresas emitentes: ' + String(findErr),
    })
  }

  var out = []
  for (var i = 0; i < lista.length; i++) {
    out.push(globalThis.__nfseEmitenteJson(lista[i]))
  }
  return e.json(200, { success: true, emitentes: out })
})

routerAdd('GET', '/backend/v1/fiscal/emitentes/{id}', function (e) {
  var auth = e.auth
  if (!auth || !auth.id) {
    return e.unauthorizedError('Faça login para carregar os dados da empresa emitente.')
  }
  if (!globalThis.__nfseCargoOk(auth)) {
    return e.json(403, {
      success: false,
      message: 'Seu perfil não tem acesso à emissão de notas fiscais.',
    })
  }

  var id = ''
  try {
    id = String(e.request.pathValue('id') || '').trim()
  } catch (_) {
    id = ''
  }
  if (!id) {
    return e.json(400, { success: false, message: 'Informe o id da empresa emitente.' })
  }

  var u = null
  try {
    u = $app.findRecordById('users', id)
  } catch (_) {
    u = null
  }
  if (
    !u ||
    String(u.getString('escritorio_id') || '') !== String(auth.getString('escritorio_id') || '')
  ) {
    return e.json(404, {
      success: false,
      message: 'Empresa emitente não encontrada no seu escritório.',
    })
  }

  return e.json(200, { success: true, emitente: globalThis.__nfseEmitenteJson(u) })
})

routerAdd('GET', '/backend/v1/fiscal/last-numero', function (e) {
  var auth = e.auth
  if (!auth || !auth.id) {
    return e.unauthorizedError('Faça login para consultar a numeração.')
  }
  if (!globalThis.__nfseCargoOk(auth)) {
    return e.json(403, {
      success: false,
      message: 'Seu perfil não tem acesso à emissão de notas fiscais.',
    })
  }

  var qp = e.requestInfo().query || {}
  var ambiente = String(qp.ambiente || 'PRODUCTION').toUpperCase()
  var serie = String(qp.serie || '1').trim()

  var ultima = ''
  try {
    var lista = $app.findRecordsByFilter(
      'fiscal_documents',
      'escritorio_id = {:esc} && ambiente = {:amb} && serie = {:serie}',
      '-numero',
      1,
      0,
      { esc: String(auth.getString('escritorio_id') || ''), amb: ambiente, serie: serie },
    )
    if (lista && lista.length > 0) {
      ultima = String(lista[0].getString('numero') || '')
    }
  } catch (_) {
    ultima = ''
  }
  return e.json(200, { success: true, ultima: ultima })
})
