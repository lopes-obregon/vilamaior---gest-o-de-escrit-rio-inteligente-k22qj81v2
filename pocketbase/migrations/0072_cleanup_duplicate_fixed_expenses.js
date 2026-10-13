migrate(
  (app) => {
    // 1. Desativar registros duplicados de fixed_expense gerados indevidamente
    // Mantemos apenas a transação mais recente para cada (parent_transaction_id, date)
    app
      .db()
      .newQuery(`
      UPDATE transactions
      SET is_active = 0
      WHERE category_group = 'fixed_expense'
        AND parent_transaction_id != ''
        AND parent_transaction_id IS NOT NULL
        AND id NOT IN (
          SELECT MAX(id)
          FROM transactions
          WHERE category_group = 'fixed_expense'
            AND parent_transaction_id != ''
            AND parent_transaction_id IS NOT NULL
          GROUP BY parent_transaction_id, SUBSTR(date, 1, 10)
        )
    `)
      .execute()
  },
  (app) => {
    // No-op rollback
  },
)
