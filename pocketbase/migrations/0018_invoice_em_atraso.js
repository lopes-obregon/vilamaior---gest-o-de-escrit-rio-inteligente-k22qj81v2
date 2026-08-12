migrate(
  (app) => {
    var invCol = app.findCollectionByNameOrId('invoices')
    try {
      invCol.fields.removeByName('status')
    } catch (_) {}
    invCol.fields.add(
      new SelectField({
        name: 'status',
        values: ['pendente', 'pago', 'cancelado', 'em_atraso'],
        maxSelect: 1,
      }),
    )
    app.save(invCol)
  },
  (app) => {
    var invCol = app.findCollectionByNameOrId('invoices')
    try {
      invCol.fields.removeByName('status')
    } catch (_) {}
    invCol.fields.add(
      new SelectField({
        name: 'status',
        values: ['pendente', 'pago', 'cancelado'],
        maxSelect: 1,
      }),
    )
    app.save(invCol)
  },
)
