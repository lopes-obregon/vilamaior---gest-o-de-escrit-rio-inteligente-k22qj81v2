migrate(
  (app) => {
    const transactions = new Collection({
      name: 'transactions',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'description', type: 'text', required: true },
        { name: 'amount', type: 'number', required: true },
        { name: 'type', type: 'select', required: true, values: ['entrada', 'saida'] },
        { name: 'date', type: 'date', required: true },
        { name: 'category', type: 'text' },
        {
          name: 'created_by',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          required: true,
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_transactions_date ON transactions (date)',
        'CREATE INDEX idx_transactions_type ON transactions (type)',
      ],
    })
    app.save(transactions)

    try {
      app.findFirstRecordByData('transactions', 'description', 'Salário Inicial')
    } catch (_) {
      const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
      let adminId = ''
      try {
        const admin = app.findAuthRecordByEmail('_pb_users_auth_', 'felipe.vilamaior@gmail.com')
        adminId = admin.id
      } catch (_) {
        const records = app.findRecordsByFilter('_pb_users_auth_', "role = 'admin'", '', 1, 0)
        if (records.length > 0) adminId = records[0].id
      }

      const col = app.findCollectionByNameOrId('transactions')
      const now = new Date()
      const seeds = [
        {
          description: 'Consultoria Mensal - Cliente A',
          amount: 5000,
          type: 'entrada',
          date: new Date(now.getFullYear(), now.getMonth() - 2, 5).toISOString().slice(0, 10),
          category: 'Serviços',
          created_by: adminId,
        },
        {
          description: 'Aluguel do Escritório',
          amount: 2500,
          type: 'saida',
          date: new Date(now.getFullYear(), now.getMonth() - 2, 10).toISOString().slice(0, 10),
          category: 'Despesas Fixas',
          created_by: adminId,
        },
        {
          description: 'Processamento de Documentos',
          amount: 3200,
          type: 'entrada',
          date: new Date(now.getFullYear(), now.getMonth() - 1, 8).toISOString().slice(0, 10),
          category: 'Serviços',
          created_by: adminId,
        },
        {
          description: 'Material de Escritório',
          amount: 800,
          type: 'saida',
          date: new Date(now.getFullYear(), now.getMonth() - 1, 15).toISOString().slice(0, 10),
          category: 'Operacional',
          created_by: adminId,
        },
        {
          description: 'Assinatura de Software',
          amount: 450,
          type: 'saida',
          date: new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10),
          category: 'Tecnologia',
          created_by: adminId,
        },
        {
          description: 'Honorários - Cliente B',
          amount: 4200,
          type: 'entrada',
          date: new Date(now.getFullYear(), now.getMonth(), 12).toISOString().slice(0, 10),
          category: 'Serviços',
          created_by: adminId,
        },
      ]
      for (const s of seeds) {
        const r = new Record(col)
        r.set('description', s.description)
        r.set('amount', s.amount)
        r.set('type', s.type)
        r.set('date', s.date)
        r.set('category', s.category)
        r.set('created_by', s.created_by)
        app.save(r)
      }
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('transactions')
    app.delete(col)
  },
)
