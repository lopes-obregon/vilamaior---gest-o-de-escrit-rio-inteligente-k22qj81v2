/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // Sync phone to username for login
    const usersRecords = app.findRecordsByFilter('_pb_users_auth_', "phone != ''", '', 0, 0)
    for (const u of usersRecords) {
      const phoneNum = u.getString('phone').replace(/\D/g, '')
      if (phoneNum) {
        u.set('username', phoneNum)
        app.save(u)
      }
    }

    // Update RLS to ensure clients only see their own records
    const tasks = app.findCollectionByNameOrId('tasks')
    tasks.listRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || assignee_id = @request.auth.id)"
    tasks.viewRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || assignee_id = @request.auth.id)"
    app.save(tasks)

    const appts = app.findCollectionByNameOrId('appointments')
    appts.listRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    appts.viewRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    appts.createRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    app.save(appts)

    const docs = app.findCollectionByNameOrId('documents')
    docs.listRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    docs.viewRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    docs.createRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    app.save(docs)

    // Indexes for performance
    tasks.addIndex('idx_tasks_assignee', false, 'assignee_id', '')
    app.save(tasks)

    appts.addIndex('idx_appointments_client', false, 'client_id', '')
    app.save(appts)

    docs.addIndex('idx_documents_client', false, 'client_id', '')
    app.save(docs)

    // Seed test client
    try {
      app.findAuthRecordByEmail('_pb_users_auth_', 'cliente.teste@example.com')
    } catch (_) {
      const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
      const r = new Record(usersCol)
      r.setEmail('cliente.teste@example.com')
      r.setPassword('Skip@Pass')
      r.setVerified(true)
      r.set('name', 'Cliente Teste')
      r.set('phone', '5511999999999')
      r.set('username', '5511999999999')
      r.set('role', 'client')
      app.save(r)
    }

    // Define the support agent
    $ai.agents.define(app, {
      slug: 'cliente-suporte',
      name: 'Assistente Gestor Office',
      description:
        'Assistente para clientes tirarem dúvidas sobre tarefas, documentos e agendamentos.',
      systemPrompt:
        'Você é o Assistente Virtual do Gestor Office. Seu objetivo é ajudar o cliente a entender suas tarefas pendentes, confirmar horários de agendamentos e orientar sobre o envio de documentos. Use as tools para consultar as informações do cliente. Seja educado, conciso e use português do Brasil.',
      tier: 'fast',
      tools: [
        { collection: 'tasks', perms: { list: true, read: true } },
        { collection: 'appointments', perms: { list: true, read: true } },
        { collection: 'documents', perms: { list: true, read: true } },
      ],
    })
  },
  (app) => {
    $ai.agents.delete(app, 'cliente-suporte')
  },
)
