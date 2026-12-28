// 0140 — Tabelas tributárias da Reforma Tributária (CBS/IBS/IS).
// Dados extraídos do HTML de consulta "reforma-tributaria-consulta" (base da
// Receita Federal, LC 214/2025 e Lei 15.588/2026) — fundação de consulta.
//
// Coleções de apoio (criadas aqui, idempotente):
//   tax_codes  — códigos CST / cClassTrib / NCM / NBS com vigência
//   tax_rates  — alíquotas gerais por ano (2026/2027/2028) + origem/norma
// E a coleção legal_parameters (0106, já existente e vazia) recebe os
// parâmetros de alíquota correspondentes (exigência da rodada).
//
// NOTA DE COBERTURA: a fundação local entrega o conjunto essencial
// (cClassTrib/CST do regime regular e alíquotas por ano). As tabelas completas
// de NCM (~10 mil) e NBS (~1,2 mil) virão de importação da base oficial —
// a coleção já tem estrutura e índices para recebê-las.

migrate(
  (app) => {
    // ---------- 1. tax_codes ----------
    let taxCodesCol = null
    try {
      taxCodesCol = app.findCollectionByNameOrId('tax_codes')
    } catch (_) {
      taxCodesCol = null
    }

    if (!taxCodesCol) {
      taxCodesCol = new Collection({
        name: 'tax_codes',
        type: 'base',
        listRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
        viewRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
        createRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')",
        updateRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')",
        deleteRule: "@request.auth.role = 'admin'",
        fields: [
          {
            name: 'kind',
            type: 'select',
            values: ['cclasstrib', 'cst', 'ncm', 'nbs'],
            maxSelect: 1,
            required: true,
          },
          { name: 'code', type: 'text', required: true },
          { name: 'description', type: 'text', required: true },
          // true = código do Imposto Seletivo (mesmo número pode existir para IBS/CBS)
          { name: 'is_is', type: 'bool' },
          // dados extras do código (CST vinculado, nomenclatura, origem do dado)
          { name: 'extra', type: 'json' },
          { name: 'inicio_vigencia', type: 'text', required: true },
          { name: 'fim_vigencia', type: 'text' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_tax_codes_kind_code_vig ON tax_codes (kind, code, inicio_vigencia)',
          'CREATE INDEX idx_tax_codes_kind ON tax_codes (kind)',
        ],
      })
      app.save(taxCodesCol)
    }

    // ---------- 2. tax_rates ----------
    let taxRatesCol = null
    try {
      taxRatesCol = app.findCollectionByNameOrId('tax_rates')
    } catch (_) {
      taxRatesCol = null
    }

    if (!taxRatesCol) {
      taxRatesCol = new Collection({
        name: 'tax_rates',
        type: 'base',
        listRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
        viewRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
        createRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')",
        updateRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')",
        deleteRule: "@request.auth.role = 'admin'",
        fields: [
          {
            name: 'tributo',
            type: 'select',
            values: ['CBS', 'IBS_ESTADUAL', 'IBS_MUNICIPAL', 'IS'],
            maxSelect: 1,
            required: true,
          },
          { name: 'ano', type: 'text', required: true },
          { name: 'valor', type: 'number', required: true },
          { name: 'origem', type: 'text' },
          { name: 'norma', type: 'text' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_tax_rates_tributo_ano ON tax_rates (tributo, ano)'],
      })
      app.save(taxRatesCol)
    }

    // ---------- 3. Seed: alíquotas gerais por ano (LC 214/2025 + TCU) ----------
    const taxRatesReady = app.findCollectionByNameOrId('tax_rates')
    const aliquotas = [
      {
        tributo: 'CBS',
        ano: '2026',
        valor: 0.9,
        origem: 'Base da Receita',
        norma: 'LC 214/2025, art. 346 — 2026 é ano de teste (art. 348, § 1º)',
      },
      {
        tributo: 'IBS_ESTADUAL',
        ano: '2026',
        valor: 0.1,
        origem: 'Base da Receita',
        norma: 'LC 214/2025, art. 343',
      },
      {
        tributo: 'IBS_MUNICIPAL',
        ano: '2026',
        valor: 0.1,
        origem: 'Base da Receita',
        norma: 'LC 214/2025, art. 344',
      },
      {
        tributo: 'CBS',
        ano: '2027',
        valor: 11.3,
        origem: 'Base da Receita',
        norma:
          'Alíquota de referência 2027 (TCU AC 2933/2026); LC 214/2025, art. 347 reduz 0,1 pp, exceto combustíveis',
      },
    ]

    aliquotas.forEach((row) => {
      let rec = null
      try {
        rec = app.findFirstRecordByFilter(taxRatesReady, 'tributo = {:t} && ano = {:a}', {
          t: row.tributo,
          a: row.ano,
        })
      } catch (_) {
        rec = null
      }
      if (!rec) rec = new Record(taxRatesReady)
      rec.set('tributo', row.tributo)
      rec.set('ano', row.ano)
      rec.set('valor', row.valor)
      rec.set('origem', row.origem)
      rec.set('norma', row.norma)
      app.save(rec)
    })

    // ---------- 4. Seed: códigos essenciais do regime regular ----------
    const taxCodesReady = app.findCollectionByNameOrId('tax_codes')
    const codigos = [
      {
        kind: 'cclasstrib',
        code: '000001',
        description: 'Tributação integral',
        is_is: false,
        extra: { cst: '000', origem: 'LC 214/2025 — subconjunto fundação local' },
        inicio_vigencia: '2026-01-01',
      },
      {
        kind: 'cst',
        code: '000',
        description: 'Tributação integral',
        is_is: false,
        extra: { origem: 'LC 214/2025 — subconjunto fundação local' },
        inicio_vigencia: '2026-01-01',
      },
    ]

    codigos.forEach((row) => {
      let rec = null
      try {
        rec = app.findFirstRecordByFilter(
          taxCodesReady,
          'kind = {:k} && code = {:c} && inicio_vigencia = {:i}',
          { k: row.kind, c: row.code, i: row.inicio_vigencia },
        )
      } catch (_) {
        rec = null
      }
      if (!rec) rec = new Record(taxCodesReady)
      rec.set('kind', row.kind)
      rec.set('code', row.code)
      rec.set('description', row.description)
      rec.set('is_is', row.is_is)
      rec.set('extra', row.extra)
      rec.set('inicio_vigencia', row.inicio_vigencia)
      rec.set('fim_vigencia', row.fim_vigencia || '')
      app.save(rec)
    })

    // ---------- 5. legal_parameters: mesmos parâmetros de alíquota ----------
    const legalParamsCol = app.findCollectionByNameOrId('legal_parameters')

    // 5a. Defeito corrigido aqui (a migration quebrava com
    // 'valid_from: Invalid value format.'): em 0106 os campos valid_from/
    // valid_to nasceram como TEXT com maxSize 7 e pattern ^\d{4}-\d{2}$ —
    // o PocketBase trata o pattern como formato de valor e REJEITA inclusive
    // o valor canônico 'YYYY-MM' em Record.set. Sem registros na coleção
    // (confirmado em consulta direta), os campos são trocados por TEXT
    // simples — o valor 'YYYY-MM' é texto válido para o PocketBase.
    ;['valid_from', 'valid_to'].forEach((fieldName) => {
      const field = legalParamsCol.fields.getByName(fieldName)
      if (field && field.pattern) {
        legalParamsCol.fields.removeByName(fieldName)
        legalParamsCol.fields.add(
          new TextField({ name: fieldName, max: 7, required: fieldName === 'valid_from' }),
        )
      }
    })
    app.save(legalParamsCol)

    const params = [
      {
        name: 'CBS — alíquota geral',
        valid_from: '2026-01',
        valid_to: '2026-12',
        param_value: 0.9,
        param_unit: '%',
        notes:
          'LC 214/2025, art. 346 — 2026 é ano de teste; recolhimento dispensado a quem cumpre as obrigações acessórias (art. 348, § 1º)',
      },
      {
        name: 'IBS estadual — alíquota geral',
        valid_from: '2026-01',
        valid_to: '2026-12',
        param_value: 0.1,
        param_unit: '%',
        notes: 'LC 214/2025, art. 343',
      },
      {
        name: 'IBS municipal — alíquota geral',
        valid_from: '2026-01',
        valid_to: '2026-12',
        param_value: 0.1,
        param_unit: '%',
        notes: 'LC 214/2025, art. 344',
      },
      {
        name: 'CBS — alíquota de referência',
        valid_from: '2027-01',
        valid_to: '2027-12',
        param_value: 11.3,
        param_unit: '%',
        notes:
          'Referência 2027 (TCU AC 2933/2026); LC 214/2025, art. 347 reduz 0,1 pp, exceto combustíveis',
      },
    ]

    // valid_from/valid_to são TEXT simples (YYYY-MM, sem pattern) após o
    // ajuste 5a — 'YYYY-MM' grava e busca com igualdade exata.
    params.forEach((row) => {
      let rec = null
      try {
        rec = app.findFirstRecordByFilter(
          legalParamsCol,
          "name = {:n} && param_type = 'aliquota' && valid_from = {:v}",
          {
            n: row.name,
            v: row.valid_from,
          },
        )
      } catch (_) {
        rec = null
      }
      if (!rec) rec = new Record(legalParamsCol)
      rec.set('name', row.name)
      rec.set('param_type', 'aliquota')
      rec.set('param_value', row.param_value)
      rec.set('param_unit', row.param_unit)
      rec.set('valid_from', row.valid_from)
      rec.set('valid_to', row.valid_to || '')
      rec.set('notes', row.notes)
      rec.set('is_active', true)
      app.save(rec)
    })
  },
  (app) => {
    // down: remove as coleções de apoio e os parâmetros semeados
    try {
      const taxCodesCol = app.findCollectionByNameOrId('tax_codes')
      if (taxCodesCol) app.delete(taxCodesCol)
    } catch (_) {}
    try {
      const taxRatesCol = app.findCollectionByNameOrId('tax_rates')
      if (taxRatesCol) app.delete(taxRatesCol)
    } catch (_) {}
    try {
      const legalParamsCol = app.findCollectionByNameOrId('legal_parameters')
      const seeded = app.findRecordsByFilter(
        legalParamsCol,
        "param_type = 'aliquota' && (name ~ 'alíquota geral' || name ~ 'alíquota de referência')",
        '',
        500,
        0,
      )
      seeded.forEach((rec) => app.delete(rec))
    } catch (_) {}
  },
)
