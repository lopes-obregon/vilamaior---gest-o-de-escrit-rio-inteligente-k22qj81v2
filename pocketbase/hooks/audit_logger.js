// Audit logger hook for clients (users), contracts, documents, tasks
// Populates audit_logs collection with collection_name, record_id, action, actor_id, changes

// 1. Users (clients)
onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'users')
    entry.set('record_id', rec.id)
    entry.set('action', 'create')
    entry.set('actor_id', 'system')
    entry.set('actor_name', 'Sistema')
    entry.set('changes', {
      name: rec.getString('name'),
      role: rec.getString('role'),
      tax_id: rec.getString('tax_id'),
      email: rec.getString('email'),
    })
    entry.set(
      'details',
      'Cliente/Usuário: ' + (rec.getString('name') || rec.getString('email') || rec.id),
    )
    $app.save(entry)
  } catch (err) {
    console.log('Error creating audit log users create:', err)
  }
  return e.next()
}, 'users')

onRecordAfterUpdateSuccess((e) => {
  try {
    const rec = e.record
    const orig = rec.original()
    const changes = {}
    const fields = [
      'name',
      'email',
      'phone',
      'role',
      'tax_id',
      'contract_value',
      'contract_status',
      'billing_period',
      'classification',
      'is_active',
    ]
    let hasChange = false

    for (let i = 0; i < fields.length; i++) {
      const f = fields[i]
      if (rec.get(f) !== orig.get(f)) {
        changes[f] = { old: orig.get(f), new: rec.get(f) }
        hasChange = true
      }
    }

    if (hasChange) {
      const auditCol = $app.findCollectionByNameOrId('audit_logs')
      const entry = new Record(auditCol)
      entry.set('collection_name', 'users')
      entry.set('record_id', rec.id)
      entry.set('action', 'update')
      entry.set('actor_id', 'system')
      entry.set('actor_name', 'Sistema')
      entry.set('changes', changes)
      entry.set(
        'details',
        'Cliente/Usuário: ' + (rec.getString('name') || rec.getString('email') || rec.id),
      )
      $app.save(entry)
    }
  } catch (err) {
    console.log('Error creating audit log users update:', err)
  }
  return e.next()
}, 'users')

onRecordAfterDeleteSuccess((e) => {
  try {
    const rec = e.record
    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'users')
    entry.set('record_id', rec.id)
    entry.set('action', 'delete')
    entry.set('actor_id', 'system')
    entry.set('actor_name', 'Sistema')
    entry.set('changes', { name: rec.getString('name') })
    entry.set('details', 'Cliente/Usuário excluído: ' + (rec.getString('name') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.log('Error creating audit log users delete:', err)
  }
  return e.next()
}, 'users')

// 2. Contracts
onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'contracts')
    entry.set('record_id', rec.id)
    entry.set('action', 'create')
    entry.set('actor_id', 'system')
    entry.set('actor_name', 'Sistema')
    entry.set('changes', {
      title: rec.getString('title'),
      client_id: rec.getString('client_id'),
      status: rec.getString('status'),
      value: rec.getInt('value'),
      monthly_fee: rec.getInt('monthly_fee'),
      start_date: rec.getString('start_date'),
      end_date: rec.getString('end_date'),
    })
    entry.set('details', 'Contrato criado: ' + (rec.getString('title') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.log('Error creating audit log contracts create:', err)
  }
  return e.next()
}, 'contracts')

onRecordAfterUpdateSuccess((e) => {
  try {
    const rec = e.record
    const orig = rec.original()
    const changes = {}
    const fields = [
      'title',
      'status',
      'value',
      'monthly_fee',
      'start_date',
      'end_date',
      'billing_period',
    ]
    let hasChange = false

    for (let i = 0; i < fields.length; i++) {
      const f = fields[i]
      if (rec.get(f) !== orig.get(f)) {
        changes[f] = { old: orig.get(f), new: rec.get(f) }
        hasChange = true
      }
    }

    if (hasChange) {
      const auditCol = $app.findCollectionByNameOrId('audit_logs')
      const entry = new Record(auditCol)
      entry.set('collection_name', 'contracts')
      entry.set('record_id', rec.id)
      entry.set('action', 'update')
      entry.set('actor_id', 'system')
      entry.set('actor_name', 'Sistema')
      entry.set('changes', changes)
      entry.set('details', 'Contrato atualizado: ' + (rec.getString('title') || rec.id))
      $app.save(entry)
    }
  } catch (err) {
    console.log('Error creating audit log contracts update:', err)
  }
  return e.next()
}, 'contracts')

onRecordAfterDeleteSuccess((e) => {
  try {
    const rec = e.record
    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'contracts')
    entry.set('record_id', rec.id)
    entry.set('action', 'delete')
    entry.set('actor_id', 'system')
    entry.set('actor_name', 'Sistema')
    entry.set('changes', { title: rec.getString('title') })
    entry.set('details', 'Contrato excluído: ' + (rec.getString('title') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.log('Error creating audit log contracts delete:', err)
  }
  return e.next()
}, 'contracts')

// 3. Documents
onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'documents')
    entry.set('record_id', rec.id)
    entry.set('action', 'create')
    entry.set('actor_id', 'system')
    entry.set('actor_name', 'Sistema')
    entry.set('changes', {
      name: rec.getString('name'),
      type: rec.getString('type'),
      client_id: rec.getString('client_id'),
      expiry_date: rec.getString('expiry_date'),
      status: rec.getString('status'),
    })
    entry.set('details', 'Documento criado: ' + (rec.getString('name') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.log('Error creating audit log documents create:', err)
  }
  return e.next()
}, 'documents')

onRecordAfterUpdateSuccess((e) => {
  try {
    const rec = e.record
    const orig = rec.original()
    const changes = {}
    const fields = ['name', 'type', 'expiry_date', 'status']
    let hasChange = false

    for (let i = 0; i < fields.length; i++) {
      const f = fields[i]
      if (rec.get(f) !== orig.get(f)) {
        changes[f] = { old: orig.get(f), new: rec.get(f) }
        hasChange = true
      }
    }

    if (hasChange) {
      const auditCol = $app.findCollectionByNameOrId('audit_logs')
      const entry = new Record(auditCol)
      entry.set('collection_name', 'documents')
      entry.set('record_id', rec.id)
      entry.set('action', 'update')
      entry.set('actor_id', 'system')
      entry.set('actor_name', 'Sistema')
      entry.set('changes', changes)
      entry.set('details', 'Documento atualizado: ' + (rec.getString('name') || rec.id))
      $app.save(entry)
    }
  } catch (err) {
    console.log('Error creating audit log documents update:', err)
  }
  return e.next()
}, 'documents')

onRecordAfterDeleteSuccess((e) => {
  try {
    const rec = e.record
    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'documents')
    entry.set('record_id', rec.id)
    entry.set('action', 'delete')
    entry.set('actor_id', 'system')
    entry.set('actor_name', 'Sistema')
    entry.set('changes', { name: rec.getString('name') })
    entry.set('details', 'Documento excluído: ' + (rec.getString('name') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.log('Error creating audit log documents delete:', err)
  }
  return e.next()
}, 'documents')

// 4. Tasks
onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'tasks')
    entry.set('record_id', rec.id)
    entry.set('action', 'create')
    entry.set('actor_id', 'system')
    entry.set('actor_name', 'Sistema')
    entry.set('changes', {
      title: rec.getString('title'),
      assignee_id: rec.getString('assignee_id'),
      client_id: rec.getString('client_id'),
      status: rec.getString('status'),
      column_id: rec.getString('column_id'),
      due_date: rec.getString('due_date'),
    })
    entry.set('details', 'Tarefa criada: ' + (rec.getString('title') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.log('Error creating audit log tasks create:', err)
  }
  return e.next()
}, 'tasks')

onRecordAfterUpdateSuccess((e) => {
  try {
    const rec = e.record
    const orig = rec.original()
    const changes = {}
    const fields = ['title', 'status', 'column_id', 'assignee_id', 'due_date']
    let hasChange = false

    for (let i = 0; i < fields.length; i++) {
      const f = fields[i]
      if (rec.get(f) !== orig.get(f)) {
        changes[f] = { old: orig.get(f), new: rec.get(f) }
        hasChange = true
      }
    }

    if (hasChange) {
      const auditCol = $app.findCollectionByNameOrId('audit_logs')
      const entry = new Record(auditCol)
      entry.set('collection_name', 'tasks')
      entry.set('record_id', rec.id)
      entry.set('action', 'update')
      entry.set('actor_id', 'system')
      entry.set('actor_name', 'Sistema')
      entry.set('changes', changes)
      entry.set('details', 'Tarefa atualizada: ' + (rec.getString('title') || rec.id))
      $app.save(entry)
    }
  } catch (err) {
    console.log('Error creating audit log tasks update:', err)
  }
  return e.next()
}, 'tasks')

onRecordAfterDeleteSuccess((e) => {
  try {
    const rec = e.record
    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'tasks')
    entry.set('record_id', rec.id)
    entry.set('action', 'delete')
    entry.set('actor_id', 'system')
    entry.set('actor_name', 'Sistema')
    entry.set('changes', { title: rec.getString('title') })
    entry.set('details', 'Tarefa excluída: ' + (rec.getString('title') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.log('Error creating audit log tasks delete:', err)
  }
  return e.next()
}, 'tasks')
