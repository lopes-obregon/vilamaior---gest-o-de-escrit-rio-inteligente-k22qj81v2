migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    // Campos de endereço da empresa / cliente
    if (!users.fields.getByName('address_street')) {
      users.fields.add(new TextField({ name: 'address_street' }))
    }
    if (!users.fields.getByName('address_number')) {
      users.fields.add(new TextField({ name: 'address_number' }))
    }
    if (!users.fields.getByName('address_complement')) {
      users.fields.add(new TextField({ name: 'address_complement' }))
    }
    if (!users.fields.getByName('address_neighborhood')) {
      users.fields.add(new TextField({ name: 'address_neighborhood' }))
    }
    if (!users.fields.getByName('address_city')) {
      users.fields.add(new TextField({ name: 'address_city' }))
    }
    if (!users.fields.getByName('address_uf')) {
      users.fields.add(new TextField({ name: 'address_uf' }))
    }
    if (!users.fields.getByName('address_zip')) {
      users.fields.add(new TextField({ name: 'address_zip' }))
    }

    // Campos do Representante Legal da empresa (opcional)
    if (!users.fields.getByName('has_representative')) {
      users.fields.add(new BoolField({ name: 'has_representative' }))
    }
    if (!users.fields.getByName('representative_name')) {
      users.fields.add(new TextField({ name: 'representative_name' }))
    }
    if (!users.fields.getByName('representative_cpf')) {
      users.fields.add(new TextField({ name: 'representative_cpf' }))
    }
    if (!users.fields.getByName('representative_position')) {
      users.fields.add(new TextField({ name: 'representative_position' }))
    }
    if (!users.fields.getByName('representative_same_address')) {
      users.fields.add(new BoolField({ name: 'representative_same_address' }))
    }
    if (!users.fields.getByName('representative_address_street')) {
      users.fields.add(new TextField({ name: 'representative_address_street' }))
    }
    if (!users.fields.getByName('representative_address_number')) {
      users.fields.add(new TextField({ name: 'representative_address_number' }))
    }
    if (!users.fields.getByName('representative_address_complement')) {
      users.fields.add(new TextField({ name: 'representative_address_complement' }))
    }
    if (!users.fields.getByName('representative_address_neighborhood')) {
      users.fields.add(new TextField({ name: 'representative_address_neighborhood' }))
    }
    if (!users.fields.getByName('representative_address_city')) {
      users.fields.add(new TextField({ name: 'representative_address_city' }))
    }
    if (!users.fields.getByName('representative_address_uf')) {
      users.fields.add(new TextField({ name: 'representative_address_uf' }))
    }
    if (!users.fields.getByName('representative_address_zip')) {
      users.fields.add(new TextField({ name: 'representative_address_zip' }))
    }

    app.save(users)
  },
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    const fieldsToRemove = [
      'address_street',
      'address_number',
      'address_complement',
      'address_neighborhood',
      'address_city',
      'address_uf',
      'address_zip',
      'has_representative',
      'representative_name',
      'representative_cpf',
      'representative_position',
      'representative_same_address',
      'representative_address_street',
      'representative_address_number',
      'representative_address_complement',
      'representative_address_neighborhood',
      'representative_address_city',
      'representative_address_uf',
      'representative_address_zip',
    ]

    for (const f of fieldsToRemove) {
      if (users.fields.getByName(f)) {
        users.fields.removeByName(f)
      }
    }

    app.save(users)
  },
)
