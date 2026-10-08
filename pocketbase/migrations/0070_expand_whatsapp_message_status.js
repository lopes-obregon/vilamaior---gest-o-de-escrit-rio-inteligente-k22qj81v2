migrate(
  (app) => {
    const msgCol = app.findCollectionByNameOrId('whatsapp_messages')
    const statusField = msgCol.fields.getByName('status')
    if (statusField) {
      statusField.values = [
        'pending',
        'sent',
        'failed',
        'recebida',
        'triada',
        'encaminhada',
        'respondida',
        'erro',
      ]
      statusField.maxSelect = 1
    }
    app.save(msgCol)
  },
  (app) => {
    // Reverter mantém valores mínimos
  },
)
