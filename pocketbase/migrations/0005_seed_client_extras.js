migrate(
  (app) => {
    try {
      const client = app.findAuthRecordByEmail('_pb_users_auth_', 'cliente@exemplo.com')
      client.set('phone', '5511987654321')
      client.set('tax_id', '123.456.789-00')
      client.set(
        'description',
        'Cliente desde 2023. Empresa de comercio varejista com necessidade de contabilidade mensal.',
      )
      app.save(client)
    } catch (_) {}

    try {
      app.findAuthRecordByEmail('_pb_users_auth_', 'maria@exemplo.com')
    } catch (_) {
      const users = app.findCollectionByNameOrId('_pb_users_auth_')
      const maria = new Record(users)
      maria.setEmail('maria@exemplo.com')
      maria.setPassword('Skip@Pass')
      maria.setVerified(true)
      maria.set('name', 'Maria Silva')
      maria.set('role', 'client')
      maria.set('phone', '5511977778888')
      maria.set('tax_id', '987.654.321-00')
      maria.set(
        'description',
        'Empresaria, socia da Silva Comercio Ltda. Necessita de assessoria mensal e declaracao de impostos.',
      )
      app.save(maria)
    }

    try {
      const admin = app.findAuthRecordByEmail('_pb_users_auth_', 'felipe.vilamaior@gmail.com')
      if (!admin.getString('phone')) {
        admin.set('phone', '5511988887777')
        app.save(admin)
      }
    } catch (_) {}
  },
  (app) => {
    try {
      const maria = app.findAuthRecordByEmail('_pb_users_auth_', 'maria@exemplo.com')
      app.delete(maria)
    } catch (_) {}
  },
)
