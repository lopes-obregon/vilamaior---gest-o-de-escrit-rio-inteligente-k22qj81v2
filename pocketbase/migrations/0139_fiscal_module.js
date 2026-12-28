migrate(
  (app) => {
    // 1. Coleção fiscal_settings
    let fiscalSettingsCol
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
          { name: 'provider', type: 'text', required: true },
          { name: 'issuer_uf', type: 'text', required: true },
          { name: 'ibge_code', type: 'text', required: true },
          {
            name: 'environment',
            type: 'select',
            values: ['homologation', 'production'],
            maxSelect: 1,
            required: true,
          },
          { name: 'api_key', type: 'text' },
          { name: 'enabled', type: 'bool' },
          { name: 'cnae_code', type: 'text' },
          { name: 'tax_rate', type: 'number' },
          { name: 'item_lista_servico', type: 'text' },
          { name: 'codigo_tributario_municipio', type: 'text' },
          { name: 'aliquota', type: 'number' },
          { name: 'iss_retido', type: 'bool' },
          { name: 'descricao_padrao', type: 'text' },
          { name: 'config', type: 'json' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
      })
      app.save(fiscalSettingsCol)
    }

    // 2. Extensão da coleção fiscal_documents com campos para ciclo e rastreio de emissão
    try {
      const fiscalDocsCol = app.findCollectionByNameOrId('fiscal_documents')

      const newFields = [
        { name: 'invoice_id', type: 'text' },
        { name: 'external_id', type: 'text' },
        { name: 'provider', type: 'text' },
        { name: 'pdf_url', type: 'text' },
        { name: 'error_message', type: 'text' },
        { name: 'series', type: 'text' },
        { name: 'verification_code', type: 'text' },
        { name: 'environment', type: 'text' },
        { name: 'raw_response', type: 'json' },
      ]

      newFields.forEach((f) => {
        if (!fiscalDocsCol.fields.getByName(f.name)) {
          if (f.type === 'text') {
            fiscalDocsCol.fields.add(new TextField({ name: f.name, required: false }))
          } else if (f.type === 'json') {
            fiscalDocsCol.fields.add(new JsonField({ name: f.name, required: false }))
          }
        }
      })

      // Adiciona índice por invoice_id e external_id
      try {
        fiscalDocsCol.addIndex('idx_fiscal_invoice_id', false, 'invoice_id', '')
      } catch (_) {}
      try {
        fiscalDocsCol.addIndex('idx_fiscal_external_id', false, 'external_id', '')
      } catch (_) {}

      app.save(fiscalDocsCol)
    } catch (docErr) {
      console.log('[0139_migration] Erro ao atualizar fiscal_documents:', docErr)
    }
  },
  (app) => {
    try {
      const fiscalSettings = app.findCollectionByNameOrId('fiscal_settings')
      if (fiscalSettings) app.delete(fiscalSettings)
    } catch (_) {}
  },
)
