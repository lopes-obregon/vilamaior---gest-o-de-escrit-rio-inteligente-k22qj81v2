// Audit logger hook para operações sensíveis: users, contracts, documents, tasks, invoices, whatsapp_messages, ai_action_queue
// Princípio de Governança: best-effort (nunca bloqueia a operação original)
// REGRA SKIP CLOUD: Toda lógica e funções auxiliares ficam INLINE dentro de cada callback (escopo isolado de VM)

// 1. Users (clientes / equipe)
onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'users')
    entry.set('record_id', rec.id)
    entry.set('action', 'create')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)
    entry.set('changes', {
      name: rec.getString('name'),
      role: rec.getString('role'),
      tax_id: rec.getString('tax_id'),
      email: rec.getString('email'),
    })
    entry.set(
      'details',
      'Usuário/Cliente criado: ' + (rec.getString('name') || rec.getString('email') || rec.id),
    )
    $app.save(entry)
  } catch (err) {
    console.warn('[audit_logger] Erro users create:', err)
  }
  return e.next()
}, 'users')

onRecordAfterUpdateSuccess((e) => {
  try {
    const rec = e.record
    const orig = rec.original()
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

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
    const norm = (v) => (v === null || v === undefined ? '' : String(v))
    let hasChange = false

    for (let i = 0; i < fields.length; i++) {
      const f = fields[i]
      if (norm(rec.get(f)) !== norm(orig.get(f))) {
        changes[f] = { old: norm(orig.get(f)), new: norm(rec.get(f)) }
        hasChange = true
      }
    }

    if (hasChange) {
      const auditCol = $app.findCollectionByNameOrId('audit_logs')
      const entry = new Record(auditCol)
      entry.set('collection_name', 'users')
      entry.set('record_id', rec.id)
      entry.set('action', 'update')
      entry.set('actor_id', actorId)
      entry.set('actor_name', actorName)
      entry.set('origin', origin)
      entry.set('changes', changes)
      entry.set(
        'details',
        'Usuário/Cliente atualizado: ' +
          (rec.getString('name') || rec.getString('email') || rec.id),
      )
      $app.save(entry)
    }
  } catch (err) {
    console.warn('[audit_logger] Erro users update:', err)
  }
  return e.next()
}, 'users')

onRecordAfterDeleteSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'users')
    entry.set('record_id', rec.id)
    entry.set('action', 'delete')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)
    entry.set('changes', { name: rec.getString('name') })
    entry.set('details', 'Usuário/Cliente excluído: ' + (rec.getString('name') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.warn('[audit_logger] Erro users delete:', err)
  }
  return e.next()
}, 'users')

// 2. Contracts
onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'contracts')
    entry.set('record_id', rec.id)
    entry.set('action', 'create')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)
    entry.set('changes', {
      title: rec.getString('title'),
      client_id: rec.getString('client_id'),
      status: rec.getString('status'),
      value: rec.getInt('value'),
      monthly_fee: rec.getInt('monthly_fee'),
    })
    entry.set('details', 'Contrato criado: ' + (rec.getString('title') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.warn('[audit_logger] Erro contracts create:', err)
  }
  return e.next()
}, 'contracts')

onRecordAfterUpdateSuccess((e) => {
  try {
    const rec = e.record
    const orig = rec.original()
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

    // Comparação normalizada (String) — campos de data/relação chegam como
    // objetos no JSVM e "!== direto" via toda gravação como mudança.
    const norm = (v) => (v === null || v === undefined ? '' : String(v))
    const changes = {}
    const fields = [
      'title',
      'status',
      'value',
      'monthly_fee',
      'start_date',
      'end_date',
      'billing_period',
      'late_fee_percent',
    ]
    let hasChange = false

    for (let i = 0; i < fields.length; i++) {
      const f = fields[i]
      if (norm(rec.get(f)) !== norm(orig.get(f))) {
        changes[f] = { old: norm(orig.get(f)), new: norm(rec.get(f)) }
        hasChange = true
      }
    }

    if (hasChange) {
      const auditCol = $app.findCollectionByNameOrId('audit_logs')
      const entry = new Record(auditCol)
      entry.set('collection_name', 'contracts')
      entry.set('record_id', rec.id)
      entry.set('action', 'update')
      entry.set('actor_id', actorId)
      entry.set('actor_name', actorName)
      entry.set('origin', origin)
      entry.set('changes', changes)
      entry.set('details', 'Contrato atualizado: ' + (rec.getString('title') || rec.id))
      $app.save(entry)
    }
  } catch (err) {
    console.warn('[audit_logger] Erro contracts update:', err)
  }
  return e.next()
}, 'contracts')

onRecordAfterDeleteSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'contracts')
    entry.set('record_id', rec.id)
    entry.set('action', 'delete')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)
    entry.set('changes', { title: rec.getString('title') })
    entry.set('details', 'Contrato excluído: ' + (rec.getString('title') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.warn('[audit_logger] Erro contracts delete:', err)
  }
  return e.next()
}, 'contracts')

// 3. Documents
onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'documents')
    entry.set('record_id', rec.id)
    entry.set('action', 'create')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)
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
    console.warn('[audit_logger] Erro documents create:', err)
  }
  return e.next()
}, 'documents')

onRecordAfterUpdateSuccess((e) => {
  try {
    const rec = e.record
    const orig = rec.original()
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

    // Comparação normalizada (String) — evita registro de alteração nula.
    const norm = (v) => (v === null || v === undefined ? '' : String(v))
    const changes = {}
    const fields = ['name', 'type', 'expiry_date', 'status']
    let hasChange = false

    for (let i = 0; i < fields.length; i++) {
      const f = fields[i]
      if (norm(rec.get(f)) !== norm(orig.get(f))) {
        changes[f] = { old: norm(orig.get(f)), new: norm(rec.get(f)) }
        hasChange = true
      }
    }

    if (hasChange) {
      const auditCol = $app.findCollectionByNameOrId('audit_logs')
      const entry = new Record(auditCol)
      entry.set('collection_name', 'documents')
      entry.set('record_id', rec.id)
      entry.set('action', 'update')
      entry.set('actor_id', actorId)
      entry.set('actor_name', actorName)
      entry.set('origin', origin)
      entry.set('changes', changes)
      entry.set('details', 'Documento atualizado: ' + (rec.getString('name') || rec.id))
      $app.save(entry)
    }
  } catch (err) {
    console.warn('[audit_logger] Erro documents update:', err)
  }
  return e.next()
}, 'documents')

onRecordAfterDeleteSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'documents')
    entry.set('record_id', rec.id)
    entry.set('action', 'delete')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)
    entry.set('changes', { name: rec.getString('name') })
    entry.set('details', 'Documento excluído: ' + (rec.getString('name') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.warn('[audit_logger] Erro documents delete:', err)
  }
  return e.next()
}, 'documents')

// 4. Invoices (faturas financeiras)
onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    } else {
      // D44/D45: creates vindos de hooks do servidor ($app.save) chegam sem
      // e.auth. Fallback: created_by da fatura, que os hooks setam com o
      // usuário da sessão HTTP.
      try {
        const cbId = rec.getString('created_by')
        if (cbId) {
          const cb = $app.findRecordById('users', cbId)
          actorId = cb.id
          actorName = cb.getString('name') || cb.getString('email') || 'Usuário'
          origin = 'web'
        }
      } catch (_) {}
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'invoices')
    entry.set('record_id', rec.id)
    entry.set('action', 'create')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)
    entry.set('changes', {
      invoice_number: rec.getString('invoice_number'),
      client_id: rec.getString('client_id'),
      amount: rec.getInt('amount'),
      status: rec.getString('status'),
      due_date: rec.getString('due_date'),
    })
    entry.set(
      'details',
      'Fatura criada: ' +
        (rec.getString('invoice_number') || rec.id) +
        ' (R$ ' +
        rec.getInt('amount') +
        ')',
    )
    $app.save(entry)
  } catch (err) {
    console.warn('[audit_logger] Erro invoices create:', err)
  }
  return e.next()
}, 'invoices')

onRecordAfterUpdateSuccess((e) => {
  try {
    const rec = e.record
    const orig = rec.original()
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    } else {
      // D44/D45: updates vindos de hooks do servidor ($app.save — ex. baixa
      // de fatura em /billing/invoices/{id}/pay) chegam sem e.auth. Fallback:
      // created_by da fatura.
      try {
        const cbId = rec.getString('created_by')
        if (cbId) {
          const cb = $app.findRecordById('users', cbId)
          actorId = cb.id
          actorName = cb.getString('name') || cb.getString('email') || 'Usuário'
          origin = 'web'
        }
      } catch (_) {}
    }

    // Comparação normalizada (String) — evita registro de alteração nula.
    const norm = (v) => (v === null || v === undefined ? '' : String(v))
    const changes = {}
    const fields = [
      'status',
      'amount',
      'due_date',
      'paid_date',
      'payment_provider',
      'asaas_payment_status',
    ]
    let hasChange = false

    for (let i = 0; i < fields.length; i++) {
      const f = fields[i]
      if (norm(rec.get(f)) !== norm(orig.get(f))) {
        changes[f] = { old: norm(orig.get(f)), new: norm(rec.get(f)) }
        hasChange = true
      }
    }

    if (hasChange) {
      const auditCol = $app.findCollectionByNameOrId('audit_logs')
      const entry = new Record(auditCol)
      entry.set('collection_name', 'invoices')
      entry.set('record_id', rec.id)
      entry.set('action', 'update')
      entry.set('actor_id', actorId)
      entry.set('actor_name', actorName)
      entry.set('origin', origin)
      entry.set('changes', changes)
      entry.set(
        'details',
        'Fatura alterada: ' +
          (rec.getString('invoice_number') || rec.id) +
          ' (Status: ' +
          rec.getString('status') +
          ')',
      )
      $app.save(entry)
    }
  } catch (err) {
    console.warn('[audit_logger] Erro invoices update:', err)
  }
  return e.next()
}, 'invoices')

onRecordAfterDeleteSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    } else {
      // D44/D45: deletes vindos de hooks do servidor chegam sem e.auth.
      // Fallback: created_by da fatura.
      try {
        const cbId = rec.getString('created_by')
        if (cbId) {
          const cb = $app.findRecordById('users', cbId)
          actorId = cb.id
          actorName = cb.getString('name') || cb.getString('email') || 'Usuário'
          origin = 'web'
        }
      } catch (_) {}
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'invoices')
    entry.set('record_id', rec.id)
    entry.set('action', 'delete')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)
    entry.set('changes', { invoice_number: rec.getString('invoice_number') })
    entry.set('details', 'Fatura excluída: ' + (rec.getString('invoice_number') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.warn('[audit_logger] Erro invoices delete:', err)
  }
  return e.next()
}, 'invoices')

// 5. WhatsApp Messages
onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    } else {
      origin = 'webhook'
      actorName = 'Webhook / Gateway'
      actorId = 'webhook'
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'whatsapp_messages')
    entry.set('record_id', rec.id)
    entry.set('action', 'create')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)
    entry.set('changes', {
      direction: rec.getString('direction'),
      phone: rec.getString('phone'),
      contact_name: rec.getString('contact_name'),
      status: rec.getString('status'),
      priority: rec.getString('priority'),
      classification: rec.getString('classification'),
    })
    entry.set(
      'details',
      'Mensagem WhatsApp ' +
        rec.getString('direction') +
        ': ' +
        (rec.getString('contact_name') || rec.getString('phone')),
    )
    $app.save(entry)
  } catch (err) {
    console.warn('[audit_logger] Erro whatsapp_messages create:', err)
  }
  return e.next()
}, 'whatsapp_messages')

// 6. AI Action Queue (Fila de Validação Humana)
onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'ai_agent'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'ai_action_queue')
    entry.set('record_id', rec.id)
    entry.set('action', 'create')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)
    entry.set('changes', {
      action_type: rec.getString('action_type'),
      title: rec.getString('title'),
      status: rec.getString('status'),
      client_id: rec.getString('client_id'),
    })
    entry.set('details', 'Ação proposta pela IA para validação humana: ' + rec.getString('title'))
    $app.save(entry)
  } catch (err) {
    console.warn('[audit_logger] Erro ai_action_queue create:', err)
  }
  return e.next()
}, 'ai_action_queue')

onRecordAfterUpdateSuccess((e) => {
  try {
    const rec = e.record
    const orig = rec.original()
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

    // Comparação normalizada (String) — evita registro de alteração nula.
    const norm = (v) => (v === null || v === undefined ? '' : String(v))
    const changes = {}
    const fields = ['status', 'reviewed_by', 'reviewed_at', 'review_notes']
    let hasChange = false

    for (let i = 0; i < fields.length; i++) {
      const f = fields[i]
      if (norm(rec.get(f)) !== norm(orig.get(f))) {
        changes[f] = { old: norm(orig.get(f)), new: norm(rec.get(f)) }
        hasChange = true
      }
    }

    if (hasChange) {
      const auditCol = $app.findCollectionByNameOrId('audit_logs')
      const entry = new Record(auditCol)
      entry.set('collection_name', 'ai_action_queue')
      entry.set('record_id', rec.id)
      entry.set('action', 'update')
      entry.set('actor_id', actorId)
      entry.set('actor_name', actorName)
      entry.set('origin', origin)
      entry.set('changes', changes)
      entry.set(
        'details',
        'Validação humana da ação IA [' + rec.getString('status') + ']: ' + rec.getString('title'),
      )
      $app.save(entry)
    }
  } catch (err) {
    console.warn('[audit_logger] Erro ai_action_queue update:', err)
  }
  return e.next()
}, 'ai_action_queue')

// 8. Tasks (tarefas, pendências e obrigações)
onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'tasks')
    entry.set('record_id', rec.id)
    entry.set('action', 'create')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)
    entry.set('changes', {
      title: rec.getString('title'),
      status: rec.getString('status'),
      client_id: rec.getString('client_id'),
      due_date: rec.getString('due_date'),
      assignee_id: rec.getString('assignee_id'),
    })
    entry.set('details', 'Tarefa/Obrigação criada: ' + (rec.getString('title') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.warn('[audit_logger] Erro tasks create:', err)
  }
  return e.next()
}, 'tasks')

onRecordAfterUpdateSuccess((e) => {
  try {
    const rec = e.record
    const orig = rec.original()
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

    // Comparação normalizada: campos de data/relação chegam como objetos no JSVM,
    // então "!== direto" considerava toda gravação como mudança (ruído na auditoria,
    // ex.: scheduler de 6h regravando tarefas sem alteração real).
    const norm = (v) => (v === null || v === undefined ? '' : String(v))
    const changes = {}
    const fields = ['title', 'status', 'due_date', 'assignee_id', 'column_id', 'priority']
    let hasChange = false

    for (let i = 0; i < fields.length; i++) {
      const f = fields[i]
      if (norm(rec.get(f)) !== norm(orig.get(f))) {
        changes[f] = { old: norm(orig.get(f)), new: norm(rec.get(f)) }
        hasChange = true
      }
    }

    if (hasChange) {
      const auditCol = $app.findCollectionByNameOrId('audit_logs')
      const entry = new Record(auditCol)
      entry.set('collection_name', 'tasks')
      entry.set('record_id', rec.id)
      entry.set('action', 'update')
      entry.set('actor_id', actorId)
      entry.set('actor_name', actorName)
      entry.set('origin', origin)
      entry.set('changes', changes)
      let detailsMsg = 'Tarefa/Obrigação alterada: ' + (rec.getString('title') || rec.id)
      if (changes.status) {
        detailsMsg += ' | Status: de "' + changes.status.old + '" para "' + changes.status.new + '"'
      }
      entry.set('details', detailsMsg)
      $app.save(entry)
    }
  } catch (err) {
    console.warn('[audit_logger] Erro tasks update:', err)
  }
  return e.next()
}, 'tasks')

onRecordAfterDeleteSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'tasks')
    entry.set('record_id', rec.id)
    entry.set('action', 'delete')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)
    entry.set('changes', { title: rec.getString('title') })
    entry.set('details', 'Tarefa/Obrigação excluída: ' + (rec.getString('title') || rec.id))
    $app.save(entry)
  } catch (err) {
    console.warn('[audit_logger] Erro tasks delete:', err)
  }
  return e.next()
}, 'tasks')

// 7. Transactions (criação, edição, exclusão, baixas de pagamento e conciliação em lote)
onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    } else {
      // D44/D45: creates vindos de hooks do servidor ($app.save em rotas como
      // /billing/invoices/{id}/pay) chegam SEM e.auth e viravam 'Sistema
      // (rotina)' mesmo com usuário logado. Fallback: o created_by do
      // lançamento — que os hooks setam com o usuário da sessão HTTP.
      try {
        const cbId = rec.getString('created_by')
        if (cbId) {
          const cb = $app.findRecordById('users', cbId)
          actorId = cb.id
          actorName = cb.getString('name') || cb.getString('email') || 'Usuário'
          origin = 'web'
        }
      } catch (_) {}
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'transactions')
    entry.set('record_id', rec.id)
    entry.set('action', 'create')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)

    const isPaid = !!rec.getString('paid_date')
    const amountVal = rec.getInt('amount')
    const typeVal = rec.getString('type')
    const catGroup = rec.getString('category_group')
    const desc = rec.getString('description')

    entry.set('changes', {
      description: desc,
      amount: amountVal,
      type: typeVal,
      category_group: catGroup,
      date: rec.getString('date'),
      paid_date: rec.getString('paid_date'),
      account_type: rec.getString('account_type'),
    })

    let detailsMsg = 'Transação criada: ' + desc + ' (R$ ' + amountVal + ', ' + typeVal + ')'
    if (isPaid) {
      detailsMsg += ' [Baixa realizada em: ' + rec.getString('paid_date') + ']'
    }
    entry.set('details', detailsMsg)
    $app.save(entry)
  } catch (err) {
    console.warn('[audit_logger] Erro transactions create:', err)
  }
  return e.next()
}, 'transactions')

// 9. Bloqueio absoluto de edição em audit_logs (imutabilidade garantida em backend)
onRecordBeforeUpdate((e) => {
  throw new BadRequestError('Registros de auditoria são imutáveis e não podem ser editados.')
}, 'audit_logs')

onRecordAfterUpdateSuccess((e) => {
  try {
    const rec = e.record
    const orig = rec.original()
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    } else {
      // D44/D45: updates vindos de hooks do servidor ($app.save) chegam sem
      // e.auth — baixa de fatura gravava 'Sistema (rotina)' mesmo com o
      // usuário logado. Fallback: created_by do lançamento (os hooks setam
      // com o usuário da sessão HTTP).
      try {
        const cbId = rec.getString('created_by')
        if (cbId) {
          const cb = $app.findRecordById('users', cbId)
          actorId = cb.id
          actorName = cb.getString('name') || cb.getString('email') || 'Usuário'
          origin = 'web'
        }
      } catch (_) {}
    }

    // Comparação normalizada (String) — evita registro de alteração nula.
    const norm = (v) => (v === null || v === undefined ? '' : String(v))
    const changes = {}
    const fields = [
      'description',
      'amount',
      'type',
      'category_id',
      'category_group',
      'account_type',
      'date',
      'due_date',
      'paid_date',
      'payment_method',
      'is_active',
      'invoice_id',
      'notes',
    ]
    let hasChange = false

    for (let i = 0; i < fields.length; i++) {
      const f = fields[i]
      if (norm(rec.get(f)) !== norm(orig.get(f))) {
        changes[f] = { old: norm(orig.get(f)), new: norm(rec.get(f)) }
        hasChange = true
      }
    }

    if (hasChange) {
      const auditCol = $app.findCollectionByNameOrId('audit_logs')
      const entry = new Record(auditCol)
      entry.set('collection_name', 'transactions')
      entry.set('record_id', rec.id)
      entry.set('actor_id', actorId)
      entry.set('actor_name', actorName)
      entry.set('origin', origin)
      entry.set('changes', changes)

      // Detectar se a alteração foi uma baixa de pagamento (liquidação)
      const oldPaid = orig.getString('paid_date')
      const newPaid = rec.getString('paid_date')
      const wasPaidNow = !oldPaid && !!newPaid
      const wasUnpaidNow = !!oldPaid && !newPaid

      if (wasPaidNow) {
        entry.set('action', 'liquidate')
        entry.set(
          'details',
          'Baixa efetuada: ' +
            rec.getString('description') +
            ' | Valor: R$ ' +
            rec.getInt('amount') +
            ' | Data baixa: ' +
            newPaid,
        )
      } else if (wasUnpaidNow) {
        entry.set('action', 'unliquidate')
        entry.set(
          'details',
          'Estorno de baixa: ' +
            rec.getString('description') +
            ' | Valor: R$ ' +
            rec.getInt('amount'),
        )
      } else {
        entry.set('action', 'update')
        let detailParts = ['Transação alterada: ' + (rec.getString('description') || rec.id)]
        if (changes.amount) {
          detailParts.push('Valor: de R$ ' + changes.amount.old + ' para R$ ' + changes.amount.new)
        }
        if (changes.paid_date) {
          detailParts.push(
            'Data baixa: de ' + changes.paid_date.old + ' para ' + changes.paid_date.new,
          )
        }
        entry.set('details', detailParts.join(' | '))
      }

      $app.save(entry)
    }
  } catch (err) {
    console.warn('[audit_logger] Erro transactions update:', err)
  }
  return e.next()
}, 'transactions')

onRecordAfterDeleteSuccess((e) => {
  try {
    const rec = e.record
    let actorId = 'system'
    let actorName = 'Sistema (rotina)'
    let origin = 'app'

    if (e.auth) {
      actorId = e.auth.id || 'system'
      actorName = e.auth.getString('email') || e.auth.getString('name') || 'Usuário'
      origin = 'web'
    } else {
      // D44/D45: deletes vindos de hooks do servidor ($app.save/$app.delete)
      // chegam sem e.auth. Fallback: created_by do lançamento.
      try {
        const cbId = rec.getString('created_by')
        if (cbId) {
          const cb = $app.findRecordById('users', cbId)
          actorId = cb.id
          actorName = cb.getString('name') || cb.getString('email') || 'Usuário'
          origin = 'web'
        }
      } catch (_) {}
    }

    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const entry = new Record(auditCol)
    entry.set('collection_name', 'transactions')
    entry.set('record_id', rec.id)
    entry.set('action', 'delete')
    entry.set('actor_id', actorId)
    entry.set('actor_name', actorName)
    entry.set('origin', origin)
    entry.set('changes', {
      description: rec.getString('description'),
      amount: rec.getInt('amount'),
      type: rec.getString('type'),
      date: rec.getString('date'),
      paid_date: rec.getString('paid_date'),
    })
    entry.set(
      'details',
      'Transação excluída: ' +
        (rec.getString('description') || rec.id) +
        ' | R$ ' +
        rec.getInt('amount'),
    )
    $app.save(entry)
  } catch (err) {
    console.warn('[audit_logger] Erro transactions delete:', err)
  }
  return e.next()
}, 'transactions')
