migrate(
  (app) => {
    // 1. Create task_columns collection
    const taskColumns = new Collection({
      name: 'task_columns',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'slug', type: 'text', required: true },
        { name: 'order', type: 'number', required: false, min: 0 },
        { name: 'is_default', type: 'bool' },
        { name: 'color', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_task_columns_slug ON task_columns (slug)',
        'CREATE INDEX idx_task_columns_order ON task_columns (order)',
      ],
    })
    app.save(taskColumns)

    // 2. Add default columns: pendente, em_progresso, concluido
    const defaultCols = [
      { title: 'Pendente', slug: 'pendente', order: 0, is_default: true, color: 'slate' },
      { title: 'Em Progresso', slug: 'em_progresso', order: 1, is_default: true, color: 'blue' },
      { title: 'Concluído', slug: 'concluido', order: 2, is_default: true, color: 'emerald' },
    ]

    for (let i = 0; i < defaultCols.length; i++) {
      const c = defaultCols[i]
      const rec = new Record(taskColumns)
      rec.set('title', c.title)
      rec.set('slug', c.slug)
      rec.set('order', c.order)
      rec.set('is_default', c.is_default)
      rec.set('color', c.color)
      app.save(rec)
    }

    // 3. Extend tasks collection with client_id, column_id, order, type
    const tasks = app.findCollectionByNameOrId('tasks')
    const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')

    if (!tasks.fields.getByName('client_id')) {
      tasks.fields.add(
        new RelationField({
          name: 'client_id',
          collectionId: usersCol.id,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      )
    }

    if (!tasks.fields.getByName('column_id')) {
      tasks.fields.add(
        new RelationField({
          name: 'column_id',
          collectionId: taskColumns.id,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      )
    }

    if (!tasks.fields.getByName('order')) {
      tasks.fields.add(
        new NumberField({
          name: 'order',
          min: 0,
        }),
      )
    }

    if (!tasks.fields.getByName('task_type')) {
      tasks.fields.add(
        new TextField({
          name: 'task_type',
        }),
      )
    }

    app.save(tasks)

    // 4. Backfill column_id and client_id for existing tasks
    try {
      const pendenteRec = app.findFirstRecordByData('task_columns', 'slug', 'pendente')
      const progressoRec = app.findFirstRecordByData('task_columns', 'slug', 'em_progresso')
      const concluidoRec = app.findFirstRecordByData('task_columns', 'slug', 'concluido')

      const colMap = {
        pendente: pendenteRec ? pendenteRec.id : '',
        em_progresso: progressoRec ? progressoRec.id : '',
        concluido: concluidoRec ? concluidoRec.id : '',
      }

      const allTasks = app.findRecordsByFilter('tasks', '', 'created', 2000, 0)
      const clients = app.findRecordsByFilter('users', "role = 'client'", '', 2000, 0)

      for (let k = 0; k < allTasks.length; k++) {
        const t = allTasks[k]
        const st = t.getString('status') || 'pendente'
        const colId = colMap[st] || colMap['pendente']
        if (colId) {
          t.set('column_id', colId)
        }
        t.set('order', k)

        const title = t.getString('title') || ''
        if (title.toLowerCase().startsWith('faturamento')) {
          t.set('task_type', 'faturamento')

          // Try to match client by title name
          for (let c = 0; c < clients.length; c++) {
            const client = clients[c]
            const clientName = client.getString('name')
            if (clientName && title.includes(clientName)) {
              t.set('client_id', client.id)
              break
            }
          }
        }

        app.save(t)
      }
    } catch (err) {
      console.log('Backfill tasks error:', err)
    }
  },
  (app) => {
    try {
      const tasks = app.findCollectionByNameOrId('tasks')
      tasks.fields.removeByName('client_id')
      tasks.fields.removeByName('column_id')
      tasks.fields.removeByName('order')
      tasks.fields.removeByName('task_type')
      app.save(tasks)
    } catch (_) {}

    try {
      const taskColumns = app.findCollectionByNameOrId('task_columns')
      app.delete(taskColumns)
    } catch (_) {}
  },
)
