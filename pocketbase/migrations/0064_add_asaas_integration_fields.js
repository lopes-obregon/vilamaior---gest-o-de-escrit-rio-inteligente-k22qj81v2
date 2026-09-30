migrate(
  (app) => {
    // 1. Adicionar campos do Asaas em office_settings
    try {
      const officeCol = app.findCollectionByNameOrId('office_settings')
      if (!officeCol.fields.getByName('asaas_base_url')) {
        officeCol.fields.add(new TextField({ name: 'asaas_base_url' }))
      }
      if (!officeCol.fields.getByName('asaas_api_key')) {
        officeCol.fields.add(new TextField({ name: 'asaas_api_key' }))
      }
      if (!officeCol.fields.getByName('asaas_environment')) {
        officeCol.fields.add(new TextField({ name: 'asaas_environment' }))
      }
      if (!officeCol.fields.getByName('asaas_last_sync')) {
        officeCol.fields.add(new TextField({ name: 'asaas_last_sync' }))
      }
      if (!officeCol.fields.getByName('asaas_last_sync_result')) {
        officeCol.fields.add(new JSONField({ name: 'asaas_last_sync_result' }))
      }
      app.save(officeCol)
    } catch (err) {
      console.log('Erro ao atualizar office_settings com campos Asaas:', err)
    }

    // 2. Adicionar campos do Asaas na coleção users
    try {
      const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
      if (!usersCol.fields.getByName('asaas_customer_id')) {
        usersCol.fields.add(new TextField({ name: 'asaas_customer_id' }))
      }
      if (!usersCol.fields.getByName('asaas_synced_at')) {
        usersCol.fields.add(new TextField({ name: 'asaas_synced_at' }))
      }
      if (!usersCol.fields.getByName('foreign_customer')) {
        usersCol.fields.add(new BoolField({ name: 'foreign_customer' }))
      }
      app.save(usersCol)
    } catch (err) {
      console.log('Erro ao atualizar users com campos Asaas:', err)
    }
  },
  (app) => {
    try {
      const officeCol = app.findCollectionByNameOrId('office_settings')
      const fieldsToRemove = [
        'asaas_base_url',
        'asaas_api_key',
        'asaas_environment',
        'asaas_last_sync',
        'asaas_last_sync_result',
      ]
      fieldsToRemove.forEach((f) => {
        const field = officeCol.fields.getByName(f)
        if (field) officeCol.fields.removeByName(f)
      })
      app.save(officeCol)
    } catch (_) {}

    try {
      const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
      const userFields = ['asaas_customer_id', 'asaas_synced_at', 'foreign_customer']
      userFields.forEach((f) => {
        const field = usersCol.fields.getByName(f)
        if (field) usersCol.fields.removeByName(f)
      })
      app.save(usersCol)
    } catch (_) {}
  },
)
