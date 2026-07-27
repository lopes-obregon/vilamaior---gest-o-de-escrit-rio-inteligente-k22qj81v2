migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    if (!users.fields.getByName('grupo_id')) {
      users.fields.add(
        new RelationField({
          name: 'grupo_id',
          collectionId: app.findCollectionByNameOrId('client_groups').id,
          cascadeDelete: false,
          maxSelect: 1,
        }),
      )
    }

    users.addIndex('idx_users_grupo_id', false, 'grupo_id', '')
    app.save(users)
  },
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    try {
      users.fields.removeByName('grupo_id')
    } catch (_) {}
    try {
      users.removeIndex('idx_users_grupo_id')
    } catch (_) {}
    app.save(users)
  },
)
