migrate(
  (app) => {
    var usersId = '_pb_users_auth_'
    var clientGroupsId = app.findCollectionByNameOrId('client_groups').id

    var contracts = new Collection({
      name: 'contracts',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != '' && @request.auth.role != 'client'",
      updateRule: "@request.auth.id != '' && @request.auth.role != 'client'",
      deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
      fields: [
        { name: 'client_id', type: 'relation', collectionId: usersId, maxSelect: 1 },
        { name: 'group_id', type: 'relation', collectionId: clientGroupsId, maxSelect: 1 },
        { name: 'start_date', type: 'date' },
        { name: 'end_date', type: 'date' },
        { name: 'value', type: 'number' },
        { name: 'is_global', type: 'bool' },
        { name: 'status', type: 'select', values: ['ativo', 'inativo', 'suspenso'], maxSelect: 1 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_contracts_client ON contracts (client_id)',
        'CREATE INDEX idx_contracts_group ON contracts (group_id)',
      ],
    })
    app.save(contracts)

    var contractsCol = app.findCollectionByNameOrId('contracts')
    if (!contractsCol.fields.getByName('parent_contract_id')) {
      contractsCol.fields.add(
        new RelationField({
          name: 'parent_contract_id',
          collectionId: contractsCol.id,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      )
    }
    app.save(contractsCol)

    var categories = new Collection({
      name: 'categories',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'type', type: 'select', values: ['entrada', 'saida'], maxSelect: 1 },
        {
          name: 'category_group',
          type: 'select',
          values: ['banking', 'fixed_expense', 'contract_revenue'],
          maxSelect: 1,
        },
        { name: 'is_active', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_categories_name ON categories (name)'],
    })
    app.save(categories)

    var catCol = app.findCollectionByNameOrId('categories')
    var defaultCats = [
      { name: 'Servicos', type: 'entrada', category_group: 'contract_revenue' },
      { name: 'Honorarios', type: 'entrada', category_group: 'contract_revenue' },
      { name: 'Aluguel', type: 'saida', category_group: 'fixed_expense' },
      { name: 'Energia Eletrica', type: 'saida', category_group: 'fixed_expense' },
      { name: 'Agua', type: 'saida', category_group: 'fixed_expense' },
      { name: 'Internet', type: 'saida', category_group: 'fixed_expense' },
      { name: 'Telefone', type: 'saida', category_group: 'fixed_expense' },
      { name: 'Material de Escritorio', type: 'saida', category_group: 'banking' },
      { name: 'Software', type: 'saida', category_group: 'fixed_expense' },
      { name: 'Salarios', type: 'saida', category_group: 'fixed_expense' },
      { name: 'Impostos', type: 'saida', category_group: 'fixed_expense' },
      { name: 'Consultoria', type: 'entrada', category_group: 'banking' },
      { name: 'Outros', type: 'saida', category_group: 'banking' },
      { name: 'Tecnologia', type: 'saida', category_group: 'banking' },
      { name: 'Operacional', type: 'saida', category_group: 'banking' },
      { name: 'Despesas Fixas', type: 'saida', category_group: 'banking' },
      { name: 'Contrato', type: 'entrada', category_group: 'contract_revenue' },
    ]
    for (var i = 0; i < defaultCats.length; i++) {
      var c = defaultCats[i]
      try {
        app.findFirstRecordByData('categories', 'name', c.name)
      } catch (_) {
        var r = new Record(catCol)
        r.set('name', c.name)
        r.set('type', c.type)
        r.set('category_group', c.category_group)
        r.set('is_active', true)
        app.save(r)
      }
    }
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('contracts'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('categories'))
    } catch (_) {}
  },
)
