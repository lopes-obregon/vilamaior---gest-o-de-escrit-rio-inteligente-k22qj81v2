migrate(
  (app) => {
    try {
      const invoicesCol = app.findCollectionByNameOrId('invoices')

      // Histórico de envios de cobrança (JSON array de envios: data, canal, status, destinatário, etc.)
      if (!invoicesCol.fields.getByName('asaas_send_history')) {
        invoicesCol.fields.add(new JSONField({ name: 'asaas_send_history', maxSize: 2000000 }))
      }

      // Último canal de envio (whatsapp | email | manual)
      if (!invoicesCol.fields.getByName('asaas_last_sent_channel')) {
        invoicesCol.fields.add(new TextField({ name: 'asaas_last_sent_channel' }))
      }

      // Data do último envio
      if (!invoicesCol.fields.getByName('asaas_last_sent_at')) {
        invoicesCol.fields.add(new TextField({ name: 'asaas_last_sent_at' }))
      }

      app.save(invoicesCol)
    } catch (err) {
      console.log('Erro na migracao 0066_add_asaas_send_history_to_invoices:', err)
      throw err
    }
  },
  (app) => {
    try {
      const invoicesCol = app.findCollectionByNameOrId('invoices')
      const fields = ['asaas_send_history', 'asaas_last_sent_channel', 'asaas_last_sent_at']
      fields.forEach((f) => {
        if (invoicesCol.fields.getByName(f)) {
          invoicesCol.fields.removeByName(f)
        }
      })
      app.save(invoicesCol)
    } catch (_) {}
  },
)
