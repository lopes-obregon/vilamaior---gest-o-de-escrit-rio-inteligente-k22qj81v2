migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    if (!users.fields.getByName('classification')) {
      users.fields.add(
        new SelectField({
          name: 'classification',
          values: [
            'MEI',
            'Produtor Rural',
            'Simples Nacional',
            'Lucro Presumido',
            'Lucro Real',
            'Outros',
          ],
          maxSelect: 1,
        }),
      )
    }
    app.save(users)

    const clientGroups = new Collection({
      name: 'client_groups',
      type: 'base',
      listRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      viewRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      createRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      updateRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      deleteRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'description', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(clientGroups)

    const groupMembers = new Collection({
      name: 'group_members',
      type: 'base',
      listRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      viewRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      createRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      updateRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      deleteRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      fields: [
        {
          name: 'group_id',
          type: 'relation',
          collectionId: app.findCollectionByNameOrId('client_groups').id,
          cascadeDelete: true,
          maxSelect: 1,
          required: true,
        },
        {
          name: 'client_id',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
          required: true,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_group_members_group ON group_members (group_id)',
        'CREATE INDEX idx_group_members_client ON group_members (client_id)',
      ],
    })
    app.save(groupMembers)

    const teamsCol = new Collection({
      name: 'teams',
      type: 'base',
      listRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      viewRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      createRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      updateRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      deleteRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'description', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(teamsCol)

    const teamMembers = new Collection({
      name: 'team_members',
      type: 'base',
      listRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      viewRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      createRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      updateRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      deleteRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee')",
      fields: [
        {
          name: 'team_id',
          type: 'relation',
          collectionId: app.findCollectionByNameOrId('teams').id,
          cascadeDelete: true,
          maxSelect: 1,
          required: true,
        },
        {
          name: 'user_id',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
          required: true,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_team_members_team ON team_members (team_id)',
        'CREATE INDEX idx_team_members_user ON team_members (user_id)',
      ],
    })
    app.save(teamMembers)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('team_members'))
    app.delete(app.findCollectionByNameOrId('teams'))
    app.delete(app.findCollectionByNameOrId('group_members'))
    app.delete(app.findCollectionByNameOrId('client_groups'))
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    try {
      users.fields.removeByName('classification')
    } catch (_) {}
    app.save(users)
  },
)
