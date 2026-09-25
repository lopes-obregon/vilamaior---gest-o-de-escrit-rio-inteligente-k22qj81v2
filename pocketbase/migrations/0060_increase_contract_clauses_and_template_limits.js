/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Ampliar o campo 'clauses' da coleção 'contracts' para 100.000 caracteres
    try {
      const contractsCol = app.findCollectionByNameOrId('contracts')
      const clausesField = contractsCol.fields.getByName('clauses')
      if (clausesField) {
        clausesField.max = 100000
      }
      app.save(contractsCol)
    } catch (err) {
      console.log('Erro ao atualizar clauses em contracts:', err)
      throw err
    }

    // 2. Ampliar o campo 'extracted_content' da coleção 'contract_templates' para 100.000 caracteres
    try {
      const templatesCol = app.findCollectionByNameOrId('contract_templates')
      const extractedContentField = templatesCol.fields.getByName('extracted_content')
      if (extractedContentField) {
        extractedContentField.max = 100000
      }
      app.save(templatesCol)
    } catch (err) {
      console.log('Erro ao atualizar extracted_content em contract_templates:', err)
      throw err
    }
  },
  (app) => {
    try {
      const contractsCol = app.findCollectionByNameOrId('contracts')
      const clausesField = contractsCol.fields.getByName('clauses')
      if (clausesField) {
        clausesField.max = 5000
      }
      app.save(contractsCol)
    } catch (_) {}

    try {
      const templatesCol = app.findCollectionByNameOrId('contract_templates')
      const extractedContentField = templatesCol.fields.getByName('extracted_content')
      if (extractedContentField) {
        extractedContentField.max = 50000
      }
      app.save(templatesCol)
    } catch (_) {}
  },
)
