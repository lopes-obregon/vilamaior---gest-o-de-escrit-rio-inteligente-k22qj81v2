migrate(
  (app) => {
    try {
      const invoicesCol = app.findCollectionByNameOrId('invoices')

      // 1. nfse_numero (texto) - Número oficial da nota fiscal de serviço
      if (!invoicesCol.fields.getByName('nfse_numero')) {
        invoicesCol.fields.add(new TextField({ name: 'nfse_numero', required: false }))
      }

      // 2. nfse_serie (texto opcional) - Série da nota fiscal
      if (!invoicesCol.fields.getByName('nfse_serie')) {
        invoicesCol.fields.add(new TextField({ name: 'nfse_serie', required: false }))
      }

      // 3. nfse_data_emissao (data) - Data oficial em que a nota foi emitida na prefeitura
      if (!invoicesCol.fields.getByName('nfse_data_emissao')) {
        invoicesCol.fields.add(new DateField({ name: 'nfse_data_emissao', required: false }))
      }

      // 4. nfse_status (select: emitida | cancelada) - Estado da nota registrada
      if (!invoicesCol.fields.getByName('nfse_status')) {
        invoicesCol.fields.add(
          new SelectField({
            name: 'nfse_status',
            values: ['emitida', 'cancelada'],
            maxSelect: 1,
            required: false,
          }),
        )
      }

      // 5. nfse_valor (número decimal opcional) - Valor tributável da nota
      if (!invoicesCol.fields.getByName('nfse_valor')) {
        invoicesCol.fields.add(new NumberField({ name: 'nfse_valor', required: false }))
      }

      // 6. nfse_observacoes (texto opcional) - Informações complementares ou link/chave
      if (!invoicesCol.fields.getByName('nfse_observacoes')) {
        invoicesCol.fields.add(new TextField({ name: 'nfse_observacoes', required: false }))
      }

      // 7. nfse_registrado_em (data) - Data/hora do registro no sistema
      if (!invoicesCol.fields.getByName('nfse_registrado_em')) {
        invoicesCol.fields.add(new DateField({ name: 'nfse_registrado_em', required: false }))
      }

      // 8. nfse_registrado_por (texto opcional) - Nome ou ID do operador que realizou o registro
      if (!invoicesCol.fields.getByName('nfse_registrado_por')) {
        invoicesCol.fields.add(new TextField({ name: 'nfse_registrado_por', required: false }))
      }

      // Índice para buscas eficientes por número de nota fiscal e status
      try {
        invoicesCol.addIndex('idx_invoices_nfse_numero', false, 'nfse_numero', '')
      } catch (_) {}

      try {
        invoicesCol.addIndex('idx_invoices_nfse_status', false, 'nfse_status', '')
      } catch (_) {}

      app.save(invoicesCol)
      console.log('[0095_migration] Campos de NFS-e adicionados com sucesso à coleção invoices.')
    } catch (err) {
      console.log('[0095_migration] Erro ao adicionar campos de NFS-e:', err)
      throw err
    }
  },
  (app) => {
    try {
      const invoicesCol = app.findCollectionByNameOrId('invoices')
      const fieldsToRemove = [
        'nfse_numero',
        'nfse_serie',
        'nfse_data_emissao',
        'nfse_status',
        'nfse_valor',
        'nfse_observacoes',
        'nfse_registrado_em',
        'nfse_registrado_por',
      ]
      fieldsToRemove.forEach((f) => {
        if (invoicesCol.fields.getByName(f)) {
          invoicesCol.fields.removeByName(f)
        }
      })
      try {
        invoicesCol.removeIndex('idx_invoices_nfse_numero')
      } catch (_) {}
      try {
        invoicesCol.removeIndex('idx_invoices_nfse_status')
      } catch (_) {}
      app.save(invoicesCol)
    } catch (_) {}
  },
)
