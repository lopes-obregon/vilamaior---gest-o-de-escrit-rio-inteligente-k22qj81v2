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
// JSVM (regras do projeto):
//  - aspas DUPLAS falham silenciosamente nos filtros — usar aspas simples no
//    filtro e {:param} para valores dinâmicos.
//  - declarações top-level e publicações em globalThis NÃO são visíveis dentro
//    dos callbacks de rota (pool de VM separada — causa raiz do TypeError
//    "__nfseCargoOk" na rota emitentes): TODA a lógica fica INLINE dentro de
//    cada handler, sem funções auxiliares externas.

routerAdd('GET', '/backend/v1/fiscal/emitentes', function (e) {
  var auth = e.auth
  if (!auth || !auth.id) {
    return e.unauthorizedError('Faça login para buscar as empresas emitentes.')
  }

  var cargo = ''
  try {
    cargo = String(auth.getString('role') || '')
  } catch (_) {
    cargo = ''
  }
  if (['admin', 'contador', 'desenvolvedor', 'assistente', 'staff'].indexOf(cargo) === -1) {
    return e.json(403, {
      success: false,
      message: 'Seu perfil não tem acesso à emissão de notas fiscais.',
    })
  }

  var escritorioId = ''
  try {
    escritorioId = String(auth.getString('escritorio_id') || '').trim()
  } catch (_) {
    escritorioId = ''
  }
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
    var u = lista[i]
    var validade = ''
    try {
      validade = String(u.getString('cert_a1_validade') || '').trim()
    } catch (_) {
      validade = ''
    }
    var dataValidade = null
    if (validade) {
      var s = validade
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
        var d = new Date(s.slice(0, 10) + 'T12:00:00Z')
        if (!isNaN(d.getTime())) dataValidade = d
      } else {
        var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
        if (m) {
          var d2 = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 12, 0, 0)
          if (!isNaN(d2.getTime())) dataValidade = d2
        }
      }
    }
    function campo(nome) {
      try {
        return String(u.getString(nome) || '')
      } catch (_) {
        return ''
      }
    }
    out.push({
      id: String(u.id || ''),
      name: campo('name'),
      tax_id: campo('tax_id'),
      email: campo('email'),
      phone: campo('phone'),
      role: campo('role'),
      classification: campo('classification'),
      fiscal_uf: campo('fiscal_uf'),
      fiscal_municipio_ibge: campo('fiscal_municipio_ibge'),
      fiscal_ie: campo('fiscal_ie'),
      fiscal_im: campo('fiscal_im'),
      fiscal_crt: campo('fiscal_crt'),
      cert_a1_validade: validade,
      certificado_valido: dataValidade ? dataValidade.getTime() > Date.now() : false,
    })
  }
  return e.json(200, { success: true, emitentes: out })
})

routerAdd('GET', '/backend/v1/fiscal/emitentes/{id}', function (e) {
  var auth = e.auth
  if (!auth || !auth.id) {
    return e.unauthorizedError('Faça login para carregar os dados da empresa emitente.')
  }

  var cargo = ''
  try {
    cargo = String(auth.getString('role') || '')
  } catch (_) {
    cargo = ''
  }
  if (['admin', 'contador', 'desenvolvedor', 'assistente', 'staff'].indexOf(cargo) === -1) {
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

  var validade = ''
  try {
    validade = String(u.getString('cert_a1_validade') || '').trim()
  } catch (_) {
    validade = ''
  }
  var dataValidade = null
  if (validade) {
    var s = validade
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      var d = new Date(s.slice(0, 10) + 'T12:00:00Z')
      if (!isNaN(d.getTime())) dataValidade = d
    } else {
      var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
      if (m) {
        var d2 = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 12, 0, 0)
        if (!isNaN(d2.getTime())) dataValidade = d2
      }
    }
  }
  function campo(nome) {
    try {
      return String(u.getString(nome) || '')
    } catch (_) {
      return ''
    }
  }

  return e.json(200, {
    success: true,
    emitente: {
      id: String(u.id || ''),
      name: campo('name'),
      tax_id: campo('tax_id'),
      email: campo('email'),
      phone: campo('phone'),
      role: campo('role'),
      classification: campo('classification'),
      fiscal_uf: campo('fiscal_uf'),
      fiscal_municipio_ibge: campo('fiscal_municipio_ibge'),
      fiscal_ie: campo('fiscal_ie'),
      fiscal_im: campo('fiscal_im'),
      fiscal_crt: campo('fiscal_crt'),
      cert_a1_validade: validade,
      certificado_valido: dataValidade ? dataValidade.getTime() > Date.now() : false,
    },
  })
})

routerAdd('GET', '/backend/v1/fiscal/last-numero', function (e) {
  var auth = e.auth
  if (!auth || !auth.id) {
    return e.unauthorizedError('Faça login para consultar a numeração.')
  }

  var cargo = ''
  try {
    cargo = String(auth.getString('role') || '')
  } catch (_) {
    cargo = ''
  }
  if (['admin', 'contador', 'desenvolvedor', 'assistente', 'staff'].indexOf(cargo) === -1) {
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
