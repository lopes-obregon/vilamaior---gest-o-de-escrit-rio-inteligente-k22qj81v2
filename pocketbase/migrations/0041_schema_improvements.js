migrate(
  (app) => {
    // 1. Campo 'tags' (text) na coleção 'tasks'
    const tasksCol = app.findCollectionByNameOrId('tasks')
    if (!tasksCol.fields.getByName('tags')) {
      tasksCol.fields.add(
        new TextField({
          name: 'tags',
          type: 'text',
          required: false,
        }),
      )
      app.save(tasksCol)
    }

    // 2. Campo 'responsavel' (relation -> users) na coleção 'contracts'
    const contractsCol = app.findCollectionByNameOrId('contracts')
    if (!contractsCol.fields.getByName('responsavel')) {
      contractsCol.fields.add(
        new RelationField({
          name: 'responsavel',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        }),
      )
    }

    // Revisar regras de API de contracts para acesso sensível restrito a gestores/admin
    contractsCol.listRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee' || client_id = @request.auth.id || responsavel = @request.auth.id)"
    contractsCol.viewRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee' || client_id = @request.auth.id || responsavel = @request.auth.id)"
    contractsCol.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')"
    contractsCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || responsavel = @request.auth.id)"
    contractsCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    app.save(contractsCol)

    // 3. Revisar regras de API de 'teams' e 'team_members' (gestão interna sensível restrita a gestores/admin)
    const teamsCol = app.findCollectionByNameOrId('teams')
    teamsCol.listRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    teamsCol.viewRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    teamsCol.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')"
    teamsCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')"
    teamsCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    app.save(teamsCol)

    // 4. Campo 'last_reviewed_at' (date) na coleção 'knowledge_base'
    const kbCol = app.findCollectionByNameOrId('knowledge_base')
    if (!kbCol.fields.getByName('last_reviewed_at')) {
      kbCol.fields.add(
        new DateField({
          name: 'last_reviewed_at',
          type: 'date',
          required: false,
        }),
      )
      app.save(kbCol)
    }
  },
  (app) => {
    try {
      const tasksCol = app.findCollectionByNameOrId('tasks')
      tasksCol.fields.removeByName('tags')
      app.save(tasksCol)
    } catch (_) {}

    try {
      const contractsCol = app.findCollectionByNameOrId('contracts')
      contractsCol.fields.removeByName('responsavel')
      app.save(contractsCol)
    } catch (_) {}

    try {
      const kbCol = app.findCollectionByNameOrId('knowledge_base')
      kbCol.fields.removeByName('last_reviewed_at')
      app.save(kbCol)
    } catch (_) {}
  },
)
