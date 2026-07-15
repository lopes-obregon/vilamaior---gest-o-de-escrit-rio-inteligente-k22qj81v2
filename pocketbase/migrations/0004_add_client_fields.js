migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    if (!users.fields.getByName('tax_id')) {
      users.fields.add(new TextField({ name: 'tax_id' }))
    }
    if (!users.fields.getByName('description')) {
      users.fields.add(new TextField({ name: 'description' }))
    }

    users.listRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee' || id = @request.auth.id)"
    users.viewRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee' || id = @request.auth.id)"
    users.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'employee' || id = @request.auth.id)"
    users.deleteRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || id = @request.auth.id)"

    app.save(users)
  },
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    users.fields.removeByName('tax_id')
    users.fields.removeByName('description')
    users.listRule = 'id = @request.auth.id'
    users.viewRule = 'id = @request.auth.id'
    users.updateRule = 'id = @request.auth.id'
    users.deleteRule = 'id = @request.auth.id'
    app.save(users)
  },
)
