migrate(
  (app) => {
    const escritoriosId = app.findCollectionByNameOrId('escritorios').id
    const invoicesId = app.findCollectionByNameOrId('invoices').id
    const usersId = '_pb_users_auth_'

    // 1. Coleção fiscal_settings — configurações fiscais por escritório (cria se não existir)
    let fiscalSettingsCol = null
    try {
      fiscalSettingsCol = app.findCollectionByNameOrId('fiscal_settings')
    } catch (_) {
      fiscalSettingsCol = null
    }

    if (!fiscalSettingsCol) {
      fiscalSettingsCol = new Collection({
        name: 'fiscal_settings',
        type: 'base',
        listRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')",
        viewRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')",
        createRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        updateRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        fields: [
          // Escritório dono das configurações (1:1 — índice único abaixo)
          {
            name: 'escritorio_id',
            type: 'relation',
            required: true,
            collectionId: escritoriosId,
            maxSelect: 1,
          },
          {
            name: 'provider',
            type: 'select',
            values: ['focus_nfe', 'none'],
            maxSelect: 1,
            required: true,
          },
          { name: 'issuer_uf', type: 'text', required: true, max: 2 },
          { name: 'municipio_ibge', type: 'text' },
          {
            name: 'ambiente',
            type: 'select',
            values: ['HOMOLOGATION', 'PRODUCTION'],
            maxSelect: 1,
            required: true,
          },
          { name: 'api_key', type: 'text', hidden: true },
          { name: 'enabled', type: 'bool' },
          { name: 'cnae_code', type: 'text' },
          { name: 'item_lista_servico', type: 'text' },
          { name: 'codigo_tributario_municipio', type: 'text' },
          { name: 'tax_rate', type: 'number' },
          { name: 'aliquota', type: 'number' },
          { name: 'iss_retido', type: 'bool' },
          { name: 'descricao_padrao', type: 'text' },
          // Configurações extras (propósito original do antigo JsonField)
          { name: 'config', type: 'json' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_fiscal_settings_escritorio ON fiscal_settings (escritorio_id)',
        ],
      })
      app.save(fiscalSettingsCol)
    }

    // 2. fiscal_documents já existe (migration 0033) — apenas estender com os campos
    // do ciclo de emissão NFS-e (rastreio no provedor). Não recriar: já tem regras,
    // índice e campos legados usados pelo serviço de integrações.
    let fiscalDocsCol = null
    try {
      fiscalDocsCol = app.findCollectionByNameOrId('fiscal_documents')
    } catch (docErr) {
      console.log('[0139] fiscal_documents não encontrada:', docErr)
    }

    if (fiscalDocsCol) {
      const newFields = [
        { name: 'escritorio_id', type: 'relation', collectionId: escritoriosId, maxSelect: 1 },
        { name: 'invoice_id', type: 'relation', collectionId: invoicesId, maxSelect: 1 },
        { name: 'created_by', type: 'relation', collectionId: usersId, maxSelect: 1 },
        { name: 'external_id', type: 'text' },
        { name: 'provedor', type: 'text' },
        { name: 'pdf_url', type: 'url' },
        { name: 'error_message', type: 'text' },
        { name: 'serie', type: 'text' },
        { name: 'verification_code', type: 'text' },
        { name: 'ambiente', type: 'select', values: ['HOMOLOGATION', 'PRODUCTION'], maxSelect: 1 },
        { name: 'raw_response', type: 'json' },
        { name: 'data_emissao', type: 'date' },
        { name: 'numero', type: 'text' },
        { name: 'valor', type: 'number' },
      ]

      newFields.forEach((f) => {
        if (!fiscalDocsCol.fields.getByName(f.name)) {
          if (f.type === 'text') {
            fiscalDocsCol.fields.add(new TextField({ name: f.name, required: false }))
          } else if (f.type === 'json') {
            fiscalDocsCol.fields.add(new JSONField({ name: f.name, required: false }))
          } else if (f.type === 'date') {
            fiscalDocsCol.fields.add(new DateField({ name: f.name }))
          } else if (f.type === 'number') {
            fiscalDocsCol.fields.add(new NumberField({ name: f.name }))
          } else if (f.type === 'url') {
            fiscalDocsCol.fields.add(new URLField({ name: f.name }))
          } else if (f.type === 'select') {
            fiscalDocsCol.fields.add(
              new SelectField({
                name: f.name,
                values: f.values,
                maxSelect: 1,
                required: false,
              }),
            )
          } else if (f.type === 'relation') {
            fiscalDocsCol.fields.add(
              new RelationField({
                name: f.name,
                collectionId: f.collectionId,
                maxSelect: 1,
                required: false,
              }),
            )
          }
        }
      })

      // Índices: idempotentes
      try {
        fiscalDocsCol.addIndex('idx_fiscal_invoice_id', false, 'invoice_id', '')
      } catch (_) {}
      try {
        fiscalDocsCol.addIndex('idx_fiscal_external_id', false, 'external_id', '')
      } catch (_) {}
      try {
        fiscalDocsCol.addIndex('idx_fiscal_provedor_external', false, 'provedor, external_id', '')
      } catch (_) {}
      try {
        fiscalDocsCol.addIndex('idx_fiscal_docs_escritorio', false, 'escritorio_id', '')
      } catch (_) {}

      app.save(fiscalDocsCol)
    }
  },
  (app) => {
    // down: remove os campos adicionados e a fiscal_settings criada aqui
    try {
      const fiscalSettings = app.findCollectionByNameOrId('fiscal_settings')
      if (fiscalSettings) app.delete(fiscalSettings)
    } catch (_) {}

    try {
      const fiscalDocsCol = app.findCollectionByNameOrId('fiscal_documents')
      const addedFieldNames = [
        'escritorio_id',
        'invoice_id',
        'created_by',
        'external_id',
        'provedor',
        'pdf_url',
        'error_message',
        'serie',
        'verification_code',
        'ambiente',
        'raw_response',
        'data_emissao',
        'numero',
        'valor',
      ]
      addedFieldNames.forEach((name) => {
        const f = fiscalDocsCol.fields.getByName(name)
        if (f) {
          fiscalDocsCol.fields.removeByName(name)
        }
      })
      try {
        fiscalDocsCol.removeIndex('idx_fiscal_invoice_id')
      } catch (_) {}
      try {
        fiscalDocsCol.removeIndex('idx_fiscal_external_id')
      } catch (_) {}
      try {
        fiscalDocsCol.removeIndex('idx_fiscal_provedor_external')
      } catch (_) {}
      try {
        fiscalDocsCol.removeIndex('idx_fiscal_docs_escritorio')
      } catch (_) {}
      app.save(fiscalDocsCol)
    } catch (_) {}
  },
)
