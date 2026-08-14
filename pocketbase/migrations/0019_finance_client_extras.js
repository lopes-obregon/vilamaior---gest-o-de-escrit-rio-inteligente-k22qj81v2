migrate(
  (app) => {
    // -------------------------------------------------------------------
    // 1. transactions: add "comprovante" (payment receipt file) field
    // -------------------------------------------------------------------
    const txCol = app.findCollectionByNameOrId('transactions')
    if (!txCol.fields.getByName('comprovante')) {
      txCol.fields.add(
        new FileField({
          name: 'comprovante',
          maxSelect: 1,
          maxSize: 10485760, // 10MB
          mimeTypes: [
            'image/jpeg',
            'image/png',
            'image/webp',
            'application/pdf',
            'application/xml',
            'text/csv',
          ],
        }),
      )
    }
    app.save(txCol)

    // -------------------------------------------------------------------
    // 2. users: contract_start_date + auto_renew (annual auto renewal flag)
    // -------------------------------------------------------------------
    const usersCol = app.findCollectionByNameOrId('users')
    if (!usersCol.fields.getByName('contract_start_date')) {
      usersCol.fields.add(new DateField({ name: 'contract_start_date' }))
    }
    if (!usersCol.fields.getByName('auto_renew')) {
      // bool flag — never required (false treated as default)
      usersCol.fields.add(new BoolField({ name: 'auto_renew' }))
    }
    app.save(usersCol)
  },
  (app) => {
    const txCol = app.findCollectionByNameOrId('transactions')
    const tf = txCol.fields.getByName('comprovante')
    if (tf) txCol.fields.remove(tf)
    app.save(txCol)

    const usersCol = app.findCollectionByNameOrId('users')
    const csd = usersCol.fields.getByName('contract_start_date')
    if (csd) usersCol.fields.remove(csd)
    const ar = usersCol.fields.getByName('auto_renew')
    if (ar) usersCol.fields.remove(ar)
    app.save(usersCol)
  },
)
