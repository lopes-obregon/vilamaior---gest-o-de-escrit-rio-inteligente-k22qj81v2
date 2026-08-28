/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Create office_settings collection if not exists
    try {
      app.findCollectionByNameOrId('office_settings')
    } catch (_) {
      const officeSettings = new Collection({
        name: 'office_settings',
        type: 'base',
        listRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
        viewRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
        createRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
        updateRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
        deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        fields: [
          { name: 'office_name', type: 'text', required: false },
          {
            name: 'doc_type',
            type: 'select',
            values: ['CNPJ', 'CPF'],
            maxSelect: 1,
            required: false,
          },
          { name: 'tax_id', type: 'text', required: false },
          { name: 'email', type: 'text', required: false },
          { name: 'phone', type: 'text', required: false },
          { name: 'address', type: 'text', required: false },
          { name: 'city_state', type: 'text', required: false },
          { name: 'representative_name', type: 'text', required: false },
          { name: 'representative_role', type: 'text', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
      })
      app.save(officeSettings)

      // Seed default record if none exists
      const record = new Record(officeSettings)
      record.set('office_name', 'Escritório Contábil & Financeiro')
      record.set('doc_type', 'CNPJ')
      record.set('tax_id', '')
      record.set('email', '')
      record.set('phone', '')
      record.set('address', '')
      record.set('city_state', '')
      record.set('representative_name', '')
      record.set('representative_role', 'Contador Responsável')
      app.save(record)
    }

    // 2. Add identification fields to contracts collection
    const contractsCol = app.findCollectionByNameOrId('contracts')
    let contractsModified = false

    if (!contractsCol.fields.getByName('contractor_type')) {
      contractsCol.fields.add(
        new SelectField({
          name: 'contractor_type',
          values: ['office', 'user', 'custom'],
          maxSelect: 1,
          required: false,
        }),
      )
      contractsModified = true
    }

    if (!contractsCol.fields.getByName('contractor_name')) {
      contractsCol.fields.add(
        new TextField({
          name: 'contractor_name',
          required: false,
        }),
      )
      contractsModified = true
    }

    if (!contractsCol.fields.getByName('contractor_doc_type')) {
      contractsCol.fields.add(
        new SelectField({
          name: 'contractor_doc_type',
          values: ['CNPJ', 'CPF'],
          maxSelect: 1,
          required: false,
        }),
      )
      contractsModified = true
    }

    if (!contractsCol.fields.getByName('contractor_tax_id')) {
      contractsCol.fields.add(
        new TextField({
          name: 'contractor_tax_id',
          required: false,
        }),
      )
      contractsModified = true
    }

    if (contractsModified) {
      app.save(contractsCol)
    }
  },
  (app) => {
    try {
      const contractsCol = app.findCollectionByNameOrId('contracts')
      contractsCol.fields.removeByName('contractor_type')
      contractsCol.fields.removeByName('contractor_name')
      contractsCol.fields.removeByName('contractor_doc_type')
      contractsCol.fields.removeByName('contractor_tax_id')
      app.save(contractsCol)
    } catch (_) {}

    try {
      const officeSettings = app.findCollectionByNameOrId('office_settings')
      app.delete(officeSettings)
    } catch (_) {}
  },
)
