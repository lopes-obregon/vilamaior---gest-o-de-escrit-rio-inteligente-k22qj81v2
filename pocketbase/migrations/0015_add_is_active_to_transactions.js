migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('transactions')
    if (!col.fields.getByName('is_active')) {
      col.fields.add(new BoolField({ name: 'is_active' }))
    }
    app.save(col)

    app.db().newQuery('UPDATE transactions SET is_active = 1 WHERE is_active IS NULL').execute()
  },
  (app) => {
    const col = app.findCollectionByNameOrId('transactions')
    try {
      col.fields.removeByName('is_active')
      app.save(col)
    } catch (_) {}
  },
)
