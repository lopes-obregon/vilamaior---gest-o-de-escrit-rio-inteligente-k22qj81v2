migrate(
  (app) => {
    var collectionsToClean = ['transactions', 'documents', 'tasks', 'appointments', 'notifications']
    for (var i = 0; i < collectionsToClean.length; i++) {
      try {
        var col = app.findCollectionByNameOrId(collectionsToClean[i])
        app.truncateCollection(col)
      } catch (_) {}
    }

    var txCol = app.findCollectionByNameOrId('transactions')
    if (!txCol.fields.getByName('source_hash')) {
      txCol.fields.add(new TextField({ name: 'source_hash' }))
    }
    if (!txCol.fields.getByName('category_group')) {
      txCol.fields.add(
        new SelectField({
          name: 'category_group',
          values: ['banking', 'fixed_expense', 'contract_revenue'],
          maxSelect: 1,
        }),
      )
    }
    if (!txCol.fields.getByName('account_type')) {
      txCol.fields.add(
        new SelectField({
          name: 'account_type',
          values: ['pessoal', 'pj'],
          maxSelect: 1,
        }),
      )
    }
    if (!txCol.fields.getByName('frequency')) {
      txCol.fields.add(
        new SelectField({
          name: 'frequency',
          values: ['mensal', 'trimestral', 'semestral', 'anual'],
          maxSelect: 1,
        }),
      )
    }
    app.save(txCol)
    txCol.addIndex('idx_transactions_source_hash', true, 'source_hash', "source_hash != ''")
    app.save(txCol)

    var usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
    if (!usersCol.fields.getByName('contract_value')) {
      usersCol.fields.add(new NumberField({ name: 'contract_value' }))
    }
    if (!usersCol.fields.getByName('contract_billing_day')) {
      usersCol.fields.add(new NumberField({ name: 'contract_billing_day', min: 1, max: 31 }))
    }
    if (!usersCol.fields.getByName('contract_status')) {
      usersCol.fields.add(
        new SelectField({
          name: 'contract_status',
          values: ['ativo', 'inativo', 'suspenso'],
          maxSelect: 1,
        }),
      )
    }
    if (!usersCol.fields.getByName('is_active')) {
      usersCol.fields.add(new BoolField({ name: 'is_active' }))
    }
    app.save(usersCol)
  },
  (app) => {
    var txCol = app.findCollectionByNameOrId('transactions')
    try {
      txCol.removeIndex('idx_transactions_source_hash')
    } catch (_) {}
    ;['source_hash', 'category_group', 'account_type', 'frequency'].forEach(function (f) {
      try {
        txCol.fields.removeByName(f)
      } catch (_) {}
    })
    app.save(txCol)

    var usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
    ;['contract_value', 'contract_billing_day', 'contract_status', 'is_active'].forEach(
      function (f) {
        try {
          usersCol.fields.removeByName(f)
        } catch (_) {}
      },
    )
    app.save(usersCol)
  },
)
