migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    let admin
    try {
      admin = app.findAuthRecordByEmail('_pb_users_auth_', 'felipe.vilamaior@gmail.com')
      admin.set('role', 'admin')
      app.save(admin)
    } catch (_) {
      admin = new Record(users)
      admin.setEmail('felipe.vilamaior@gmail.com')
      admin.setPassword('Skip@Pass')
      admin.setVerified(true)
      admin.set('name', 'Felipe Vilamaior')
      admin.set('role', 'admin')
      app.save(admin)
    }

    let client
    try {
      client = app.findAuthRecordByEmail('_pb_users_auth_', 'cliente@exemplo.com')
    } catch (_) {
      client = new Record(users)
      client.setEmail('cliente@exemplo.com')
      client.setPassword('Skip@Pass')
      client.setVerified(true)
      client.set('name', 'João Cliente')
      client.set('role', 'client')
      app.save(client)
    }

    if (app.countRecords('tasks') === 0) {
      const tasks = app.findCollectionByNameOrId('tasks')
      const t1 = new Record(tasks)
      t1.set('title', 'Revisar folha de pagamento')
      t1.set('assignee_id', admin.id)
      t1.set('status', 'pendente')
      t1.set('recurrence', 'mensal')
      app.save(t1)

      const t2 = new Record(tasks)
      t2.set('title', 'Contatar João sobre documentos')
      t2.set('assignee_id', admin.id)
      t2.set('status', 'em_progresso')
      t2.set('recurrence', 'nenhuma')
      app.save(t2)
    }

    if (app.countRecords('documents') === 0) {
      const docs = app.findCollectionByNameOrId('documents')
      const d1 = new Record(docs)
      d1.set('name', 'Contrato de Prestação de Serviços')
      d1.set('type', 'Contrato')
      d1.set('client_id', client.id)
      d1.set('status', 'ativo')
      const nextWeek = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)
        .toISOString()
        .replace('T', ' ')
      d1.set('expiry_date', nextWeek)
      app.save(d1)
    }

    if (app.countRecords('knowledge_base') === 0) {
      const kb = app.findCollectionByNameOrId('knowledge_base')
      const k1 = new Record(kb)
      k1.set('title', 'Política de Férias')
      k1.set(
        'content',
        'Funcionários têm direito a 30 dias de férias após 12 meses de trabalho consecutivo.',
      )
      app.save(k1)

      const k2 = new Record(kb)
      k2.set('title', 'Procedimento de Folha')
      k2.set(
        'content',
        'A folha de pagamento fecha dia 25 e o pagamento ocorre todo dia 5 do mês subsequente.',
      )
      app.save(k2)
    }
  },
  (app) => {
    try {
      const client = app.findAuthRecordByEmail('_pb_users_auth_', 'cliente@exemplo.com')
      app.delete(client)
    } catch (_) {}
  },
)
