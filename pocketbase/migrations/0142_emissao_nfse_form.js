// 0142 — Fundação do Formulário de Emissão de Nota Fiscal (multi-empresa)
//
//   1. users (clientes = empresas emitentes): campos fiscais + validade do
//      certificado A1 — TODOS TEXT sem pattern (regra do projeto: pattern de
//      data bloqueou o deploy em 0140; vigências ficam como TEXT 'YYYY-MM-DD').
//   2. fiscal_documents: extensão para o formulário (company_id emitente,
//      tomador, tipo de documento, competência, snapshot do formulário e
//      histórico de retornos) — idempotente, mesmo padrão da 0139.
//   3. Coleções novas de cadastro técnico (5 regras deliberadas em cada uma,
//      padrão de cargo do fiscal_settings/0139 — NUNCA alargar regra):
//        - client_service_models: modelos de serviço padrão do cliente (LC 116)
//        - client_products: catálogo de produtos + chaves fiscais por item
//        - fiscal_drafts: rascunhos do formulário de emissão
//
// Idempotente: todo add é precedido de verificação; coleções só são criadas
// se não existirem. Em base vazia (replay) é no-op seguro.

migrate(
  (app) => {
    const usersId = '_pb_users_auth_'
    const escritoriosId = app.findCollectionByNameOrId('escritorios').id

    // ------------------------------------------------------------------
    // 1. users: campos fiscais da empresa emitente (TEXT, sem pattern)
    // ------------------------------------------------------------------
    const usersCol = app.findCollectionByNameOrId('users')
    const userTextFields = [
      'fiscal_uf',
      'fiscal_municipio_ibge',
      'fiscal_ie',
      'fiscal_im',
      'fiscal_crt',
      'cert_a1_validade',
    ]
    userTextFields.forEach((name) => {
      if (!usersCol.fields.getByName(name)) {
        usersCol.fields.add(new TextField({ name: name, required: false }))
      }
    })
    app.save(usersCol)

    // ------------------------------------------------------------------
    // 2. fiscal_documents: campos do formulário de emissão
    // ------------------------------------------------------------------
    let fiscalDocsCol = null
    try {
      fiscalDocsCol = app.findCollectionByNameOrId('fiscal_documents')
    } catch (e) {
      console.log('[0142] fiscal_documents não encontrada:', e)
    }
    if (fiscalDocsCol) {
      const added = [
        { name: 'company_id', type: 'relation', collectionId: usersId },
        { name: 'tomador_id', type: 'relation', collectionId: usersId },
        { name: 'tipo_documento', type: 'text' },
        { name: 'competencia', type: 'text' },
        { name: 'reference_id', type: 'text' },
        { name: 'form_data', type: 'json' },
        { name: 'return_history', type: 'json' },
      ]
      added.forEach((f) => {
        if (!fiscalDocsCol.fields.getByName(f.name)) {
          if (f.type === 'relation') {
            fiscalDocsCol.fields.add(
              new RelationField({
                name: f.name,
                collectionId: f.collectionId,
                maxSelect: 1,
                required: false,
              }),
            )
          } else if (f.type === 'json') {
            fiscalDocsCol.fields.add(new JSONField({ name: f.name, required: false }))
          } else {
            fiscalDocsCol.fields.add(new TextField({ name: f.name, required: false }))
          }
        }
      })
      try {
        fiscalDocsCol.addIndex('idx_fiscal_docs_company', false, 'company_id', '')
      } catch (e2) {}
      try {
        fiscalDocsCol.addIndex('idx_fiscal_docs_competencia', false, 'competencia', '')
      } catch (e3) {}
      app.save(fiscalDocsCol)
    }

    // ------------------------------------------------------------------
    // 3. client_service_models — modelos de serviço padrão do cliente
    // ------------------------------------------------------------------
    let svcModelsCol = null
    try {
      svcModelsCol = app.findCollectionByNameOrId('client_service_models')
    } catch (e4) {
      svcModelsCol = null
    }
    if (!svcModelsCol) {
      svcModelsCol = new Collection({
        name: 'client_service_models',
        type: 'base',
        listRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
        viewRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
        createRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')",
        updateRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')",
        deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        fields: [
          {
            name: 'escritorio_id',
            type: 'relation',
            collectionId: escritoriosId,
            maxSelect: 1,
            required: true,
          },
          {
            name: 'company_id',
            type: 'relation',
            collectionId: usersId,
            maxSelect: 1,
            required: true,
          },
          { name: 'nome', type: 'text', required: true },
          { name: 'codigo_lc116', type: 'text' },
          { name: 'codigo_municipal', type: 'text' },
          { name: 'cnae', type: 'text' },
          { name: 'descricao_padrao', type: 'text' },
          { name: 'aliquota_iss', type: 'number' },
          { name: 'iss_retido', type: 'bool' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_svc_models_company ON client_service_models (company_id)'],
      })
      app.save(svcModelsCol)
    }

    // ------------------------------------------------------------------
    // 4. client_products — catálogo de produtos + chaves fiscais por item
    // ------------------------------------------------------------------
    let productsCol = null
    try {
      productsCol = app.findCollectionByNameOrId('client_products')
    } catch (e5) {
      productsCol = null
    }
    if (!productsCol) {
      productsCol = new Collection({
        name: 'client_products',
        type: 'base',
        listRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
        viewRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
        createRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')",
        updateRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')",
        deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        fields: [
          {
            name: 'escritorio_id',
            type: 'relation',
            collectionId: escritoriosId,
            maxSelect: 1,
            required: true,
          },
          {
            name: 'company_id',
            type: 'relation',
            collectionId: usersId,
            maxSelect: 1,
            required: true,
          },
          { name: 'nome', type: 'text', required: true },
          { name: 'codigo', type: 'text' },
          { name: 'unidade', type: 'text' },
          { name: 'preco_unit', type: 'number' },
          { name: 'ncm', type: 'text' },
          { name: 'cest', type: 'text' },
          { name: 'cfop', type: 'text' },
          { name: 'origem', type: 'text' },
          { name: 'cst_icms', type: 'text' },
          { name: 'csosn', type: 'text' },
          { name: 'cst_pis', type: 'text' },
          { name: 'cst_cofins', type: 'text' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_client_products_company ON client_products (company_id)'],
      })
      app.save(productsCol)
    }

    // ------------------------------------------------------------------
    // 5. fiscal_drafts — rascunhos do formulário de emissão
    // ------------------------------------------------------------------
    let draftsCol = null
    try {
      draftsCol = app.findCollectionByNameOrId('fiscal_drafts')
    } catch (e6) {
      draftsCol = null
    }
    if (!draftsCol) {
      draftsCol = new Collection({
        name: 'fiscal_drafts',
        type: 'base',
        listRule:
          "@request.auth.id != '' && ((@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee') || created_by = @request.auth.id)",
        viewRule:
          "@request.auth.id != '' && ((@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee') || created_by = @request.auth.id)",
        createRule: "@request.auth.id != '' && @request.body.created_by = @request.auth.id",
        updateRule:
          "@request.auth.id != '' && (created_by = @request.auth.id || @request.auth.role = 'admin' || @request.auth.role = 'contador')",
        deleteRule:
          "@request.auth.id != '' && (created_by = @request.auth.id || @request.auth.role = 'admin')",
        fields: [
          {
            name: 'escritorio_id',
            type: 'relation',
            collectionId: escritoriosId,
            maxSelect: 1,
            required: true,
          },
          {
            name: 'company_id',
            type: 'relation',
            collectionId: usersId,
            maxSelect: 1,
            required: true,
          },
          { name: 'tomador_id', type: 'relation', collectionId: usersId, maxSelect: 1 },
          {
            name: 'created_by',
            type: 'relation',
            collectionId: usersId,
            maxSelect: 1,
            required: true,
          },
          { name: 'titulo', type: 'text' },
          { name: 'tipo_documento', type: 'select', values: ['nfse', 'nfe', 'nfce'], maxSelect: 1 },
          {
            name: 'ambiente',
            type: 'select',
            values: ['HOMOLOGACAO', 'PRODUCAO'],
            maxSelect: 1,
          },
          { name: 'competencia', type: 'text' },
          { name: 'serie', type: 'text' },
          { name: 'numero', type: 'text' },
          { name: 'valor_total', type: 'number' },
          { name: 'form_data', type: 'json', required: true },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_fiscal_drafts_company ON fiscal_drafts (company_id)',
          'CREATE INDEX idx_fiscal_drafts_created_by ON fiscal_drafts (created_by)',
        ],
      })
      app.save(draftsCol)
    }
  },
  (app) => {
    // down: remove o que foi criado aqui (idempotente)
    try {
      const usersCol = app.findCollectionByNameOrId('users')
      ;[
        'fiscal_uf',
        'fiscal_municipio_ibge',
        'fiscal_ie',
        'fiscal_im',
        'fiscal_crt',
        'cert_a1_validade',
      ].forEach((name) => {
        if (usersCol.fields.getByName(name)) usersCol.fields.removeByName(name)
      })
      app.save(usersCol)
    } catch (e) {}

    try {
      const fiscalDocsCol = app.findCollectionByNameOrId('fiscal_documents')
      ;[
        'company_id',
        'tomador_id',
        'tipo_documento',
        'competencia',
        'reference_id',
        'form_data',
        'return_history',
      ].forEach((name) => {
        if (fiscalDocsCol.fields.getByName(name)) fiscalDocsCol.fields.removeByName(name)
      })
      try {
        fiscalDocsCol.removeIndex('idx_fiscal_docs_company')
      } catch (e2) {}
      try {
        fiscalDocsCol.removeIndex('idx_fiscal_docs_competencia')
      } catch (e3) {}
      app.save(fiscalDocsCol)
    } catch (e4) {}

    ;['client_service_models', 'client_products', 'fiscal_drafts'].forEach((name) => {
      try {
        const col = app.findCollectionByNameOrId(name)
        if (col) app.delete(col)
      } catch (e5) {}
    })
  },
)
