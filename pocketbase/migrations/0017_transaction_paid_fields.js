migrate(
  (app) => {
    var txCol = app.findCollectionByNameOrId('transactions')
    var txId = txCol.id

    if (!txCol.fields.getByName('paid_date')) {
      txCol.fields.add(new DateField({ name: 'paid_date' }))
    }
    if (!txCol.fields.getByName('parent_transaction_id')) {
      txCol.fields.add(
        new RelationField({
          name: 'parent_transaction_id',
          collectionId: txId,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      )
    }
    app.save(txCol)

    txCol.addIndex('idx_transactions_paid_date', false, 'paid_date', '')
    app.save(txCol)
    txCol.addIndex('idx_transactions_parent', false, 'parent_transaction_id', '')
    app.save(txCol)
  },
  (app) => {
    var txCol = app.findCollectionByNameOrId('transactions')
    try {
      txCol.fields.removeByName('paid_date')
    } catch (_) {}
    try {
      txCol.fields.removeByName('parent_transaction_id')
    } catch (_) {}
    try {
      txCol.removeIndex('idx_transactions_paid_date')
    } catch (_) {}
    try {
      txCol.removeIndex('idx_transactions_parent')
    } catch (_) {}
    app.save(txCol)
  },
)
