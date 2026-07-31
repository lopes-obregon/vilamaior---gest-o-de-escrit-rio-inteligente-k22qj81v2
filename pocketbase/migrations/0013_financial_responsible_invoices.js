migrate(
  (app) => {
    var gmCol = app.findCollectionByNameOrId('group_members')
    if (!gmCol.fields.getByName('is_responsavel_financeiro')) {
      gmCol.fields.add(new BoolField({ name: 'is_responsavel_financeiro' }))
    }
    app.save(gmCol)

    var clientGroupsId = app.findCollectionByNameOrId('client_groups').id
    var transactionsId = app.findCollectionByNameOrId('transactions').id

    var invoices = new Collection({
      name: 'invoices',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != '' && @request.auth.role != 'client'",
      updateRule: "@request.auth.id != '' && @request.auth.role != 'client'",
      deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
      fields: [
        { name: 'invoice_number', type: 'text' },
        {
          name: 'client_id',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
          required: true,
        },
        {
          name: 'group_id',
          type: 'relation',
          collectionId: clientGroupsId,
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'amount', type: 'number', required: true },
        { name: 'due_date', type: 'date', required: true },
        { name: 'status', type: 'select', values: ['pendente', 'pago', 'cancelado'] },
        { name: 'items', type: 'json', maxSize: 5242880 },
        { name: 'paid_date', type: 'date' },
        {
          name: 'transaction_id',
          type: 'relation',
          collectionId: transactionsId,
          cascadeDelete: false,
          maxSelect: 1,
        },
        {
          name: 'created_by',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_invoices_client ON invoices (client_id)',
        'CREATE INDEX idx_invoices_status ON invoices (status)',
        'CREATE INDEX idx_invoices_group ON invoices (group_id)',
      ],
    })
    app.save(invoices)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('invoices'))
    } catch (_) {}
    var gmCol = app.findCollectionByNameOrId('group_members')
    try {
      gmCol.fields.removeByName('is_responsavel_financeiro')
    } catch (_) {}
    app.save(gmCol)
  },
)
