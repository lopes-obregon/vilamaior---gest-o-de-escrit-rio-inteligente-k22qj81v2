migrate(
  (app) => {
    app
      .db()
      .newQuery(`
    UPDATE transactions
    SET account_type = 'pj'
    WHERE account_type IS NULL OR account_type = ''
  `)
      .execute()
  },
  (app) => {
    app
      .db()
      .newQuery(`
    UPDATE transactions
    SET account_type = NULL
    WHERE category_group != 'banking'
  `)
      .execute()
  },
)
