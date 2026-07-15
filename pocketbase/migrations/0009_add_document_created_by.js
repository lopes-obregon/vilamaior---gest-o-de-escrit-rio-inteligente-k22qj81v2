migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('documents')
    if (!col.fields.getByName('created_by')) {
      col.fields.add(
        new RelationField({
          name: 'created_by',
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
        }),
      )
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('documents')
    const field = col.fields.getByName('created_by')
    if (field) {
      col.fields.removeByName('created_by')
      app.save(col)
    }
  },
)
