routerAdd(
  'POST',
  '/backend/v1/transactions/bulk-account-type',
  (e) => {
    const body = e.requestInfo().body || {}
    const ids = body.ids
    const accountType = body.account_type

    if (!Array.isArray(ids) || ids.length === 0) {
      return e.badRequestError('ids must be a non-empty array')
    }
    if (accountType !== 'pessoal' && accountType !== 'pj') {
      return e.badRequestError("account_type must be 'pessoal' or 'pj'")
    }

    const updated = []
    const errors = []

    $app.runInTransaction((txApp) => {
      for (const id of ids) {
        try {
          const record = txApp.findRecordById('transactions', id)
          record.set('account_type', accountType)
          txApp.save(record)
          updated.push(id)
        } catch (err) {
          errors.push({ id: id, error: String(err) })
        }
      }
    })

    return e.json(200, { updated: updated.length, errors: errors })
  },
  $apis.requireAuth(),
)
