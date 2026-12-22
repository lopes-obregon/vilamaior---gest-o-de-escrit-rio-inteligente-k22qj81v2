/// <reference path="../pb_data/types.d.ts" />
// ITEM 8 (doc 16/12) — motivo obrigatório no cancelamento de fatura.
// Adiciona o campo cancel_reason (texto, não obrigatório na coleção: a
// obrigatoriedade é validada na UI e no hook de sync, que rejeita cancelar
// sem motivo).
migrate(
  (app) => {
    const invoices = app.findCollectionByNameOrId('invoices')
    if (invoices.fields.getByName('cancel_reason')) return
    invoices.fields.add(
      new TextField({
        name: 'cancel_reason',
        max: 500,
      }),
    )
    app.save(invoices)
  },
  (app) => {
    const invoices = app.findCollectionByNameOrId('invoices')
    const f = invoices.fields.getByName('cancel_reason')
    if (f) {
      invoices.fields.removeByName('cancel_reason')
      app.save(invoices)
    }
  },
)
