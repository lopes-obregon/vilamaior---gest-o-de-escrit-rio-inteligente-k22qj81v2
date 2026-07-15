cronAdd('daily_document_check', '0 8 * * *', () => {
  const now = new Date()
  const limitDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
  const limitStr = limitDate.toISOString().replace('T', ' ').substring(0, 19)

  const documents = $app.findRecordsByFilter(
    'documents',
    `expiry_date != '' && expiry_date <= {:limitStr} && status = 'ativo'`,
    '-created',
    1000,
    0,
    { limitStr },
  )

  for (const doc of documents) {
    const notif = new Record($app.findCollectionByNameOrId('notifications'))
    const userId = doc.getString('client_id') || doc.getString('created_by')
    if (userId) {
      notif.set('user_id', userId)
      notif.set(
        'message',
        `Atenção: O documento '${doc.getString('name')}' expira nos próximos dias.`,
      )
      notif.set('type', 'expiry')
      notif.set('read', false)
      $app.save(notif)
    }
  }
})
