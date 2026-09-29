migrate(
  (app) => {
    var contractsCol = app.findCollectionByNameOrId('contracts')
    if (!contractsCol.fields.getByName('late_fee_percent')) {
      contractsCol.fields.add(
        new NumberField({
          name: 'late_fee_percent',
          required: false,
          min: 0,
          max: 100,
        }),
      )
      app.save(contractsCol)
    }

    try {
      app
        .db()
        .newQuery('UPDATE contracts SET late_fee_percent = 10 WHERE late_fee_percent IS NULL')
        .execute()
    } catch (e) {
      console.log('[0063_add_contract_late_fee_percent] backfill error:', e)
    }
  },
  (app) => {
    try {
      var contractsCol = app.findCollectionByNameOrId('contracts')
      contractsCol.fields.removeByName('late_fee_percent')
      app.save(contractsCol)
    } catch (_) {}
  },
)
