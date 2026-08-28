/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Add billing_period select field to contracts collection
    const contractsCol = app.findCollectionByNameOrId('contracts')
    if (!contractsCol.fields.getByName('billing_period')) {
      contractsCol.fields.add(
        new SelectField({
          name: 'billing_period',
          values: ['mensal', 'trimestral', 'anual'],
          maxSelect: 1,
          required: false,
        }),
      )
      app.save(contractsCol)
    }

    // 2. Add billing_period select field to users collection (for client contract profile)
    const usersCol = app.findCollectionByNameOrId('users')
    if (!usersCol.fields.getByName('billing_period')) {
      usersCol.fields.add(
        new SelectField({
          name: 'billing_period',
          values: ['mensal', 'trimestral', 'anual'],
          maxSelect: 1,
          required: false,
        }),
      )
      app.save(usersCol)
    }

    // Backfill default 'mensal' for existing records with empty billing_period
    try {
      app
        .db()
        .newQuery(
          "UPDATE contracts SET billing_period = 'mensal' WHERE billing_period IS NULL OR billing_period = ''",
        )
        .execute()
    } catch (_) {}
    try {
      app
        .db()
        .newQuery(
          "UPDATE users SET billing_period = 'mensal' WHERE role = 'client' AND (billing_period IS NULL OR billing_period = '')",
        )
        .execute()
    } catch (_) {}
  },
  (app) => {
    try {
      const contractsCol = app.findCollectionByNameOrId('contracts')
      contractsCol.fields.removeByName('billing_period')
      app.save(contractsCol)
    } catch (_) {}

    try {
      const usersCol = app.findCollectionByNameOrId('users')
      usersCol.fields.removeByName('billing_period')
      app.save(usersCol)
    } catch (_) {}
  },
)
