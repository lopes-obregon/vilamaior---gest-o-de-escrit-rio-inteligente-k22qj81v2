migrate(
  (app) => {
    // Transações de receita de contrato (invoice_pay.js e billing_generate.js)
    // eram criadas sem definir is_active = true, então o frontend as filtrava
    // e elas nunca apareciam no Resumo Geral, cards ou gráficos. Esta migration
    // corrige os dados existentes para que as faturas já pagas apareçam.
    app
      .db()
      .newQuery(
        "UPDATE transactions SET is_active = true WHERE category_group = 'contract_revenue' AND (is_active = false OR is_active IS NULL)",
      )
      .execute()
  },
  (app) => {
    // no-op: não há como reverter com segurança (não sabemos o valor original)
  },
)
