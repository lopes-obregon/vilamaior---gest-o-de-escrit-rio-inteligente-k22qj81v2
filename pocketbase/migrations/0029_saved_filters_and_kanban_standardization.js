migrate(
  (app) => {
    // 1. Create saved_filters collection
    // user_id, page, name, filters (JSON)
    const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')

    const savedFilters = new Collection({
      name: 'saved_filters',
      type: 'base',
      listRule: "@request.auth.id != '' && user_id = @request.auth.id",
      viewRule: "@request.auth.id != '' && user_id = @request.auth.id",
      createRule: "@request.auth.id != '' && @request.body.user_id = @request.auth.id",
      updateRule: "@request.auth.id != '' && user_id = @request.auth.id",
      deleteRule: "@request.auth.id != '' && user_id = @request.auth.id",
      fields: [
        {
          name: 'user_id',
          type: 'relation',
          required: true,
          collectionId: usersCol.id,
          cascadeDelete: true,
          maxSelect: 1,
        },
        { name: 'page', type: 'text', required: true },
        { name: 'name', type: 'text', required: true },
        { name: 'filters', type: 'json', required: true },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_saved_filters_user_page ON saved_filters (user_id, page)'],
    })
    app.save(savedFilters)

    // 2. Padronização do Kanban (idempotente):
    // Garantir colunas padrão: "A-fazer" (slug: pendente ou a_fazer), "Em-andamento" (slug: em_progresso ou em_andamento),
    // "Aguardando cliente" (slug: aguardando_cliente), "Concluída" (slug: concluido ou concluida)
    // Sem apagar colunas personalizadas existentes.
    const taskColumns = app.findCollectionByNameOrId('task_columns')

    // Find existing columns
    let pendenteCol = null
    let emProgressoCol = null
    let aguardandoCol = null
    let concluidoCol = null

    try {
      pendenteCol = app.findFirstRecordByData('task_columns', 'slug', 'pendente')
    } catch (_) {
      try {
        pendenteCol = app.findFirstRecordByData('task_columns', 'slug', 'a_fazer')
      } catch (_) {}
    }

    try {
      emProgressoCol = app.findFirstRecordByData('task_columns', 'slug', 'em_progresso')
    } catch (_) {
      try {
        emProgressoCol = app.findFirstRecordByData('task_columns', 'slug', 'em_andamento')
      } catch (_) {}
    }

    try {
      aguardandoCol = app.findFirstRecordByData('task_columns', 'slug', 'aguardando_cliente')
    } catch (_) {}

    try {
      concluidoCol = app.findFirstRecordByData('task_columns', 'slug', 'concluido')
    } catch (_) {
      try {
        concluidoCol = app.findFirstRecordByData('task_columns', 'slug', 'concluida')
      } catch (_) {}
    }

    // 1. A-fazer / Pendente
    if (pendenteCol) {
      pendenteCol.set('title', 'A-fazer')
      pendenteCol.set('order', 0)
      pendenteCol.set('is_default', true)
      if (!pendenteCol.getString('color')) pendenteCol.set('color', 'slate')
      app.save(pendenteCol)
    } else {
      const rec = new Record(taskColumns)
      rec.set('title', 'A-fazer')
      rec.set('slug', 'pendente')
      rec.set('order', 0)
      rec.set('is_default', true)
      rec.set('color', 'slate')
      app.save(rec)
    }

    // 2. Em-andamento / Em Progresso
    if (emProgressoCol) {
      emProgressoCol.set('title', 'Em-andamento')
      emProgressoCol.set('order', 1)
      emProgressoCol.set('is_default', true)
      if (!emProgressoCol.getString('color')) emProgressoCol.set('color', 'blue')
      app.save(emProgressoCol)
    } else {
      const rec = new Record(taskColumns)
      rec.set('title', 'Em-andamento')
      rec.set('slug', 'em_progresso')
      rec.set('order', 1)
      rec.set('is_default', true)
      rec.set('color', 'blue')
      app.save(rec)
    }

    // 3. Aguardando cliente
    if (aguardandoCol) {
      aguardandoCol.set('title', 'Aguardando cliente')
      aguardandoCol.set('order', 2)
      aguardandoCol.set('is_default', true)
      if (!aguardandoCol.getString('color')) aguardandoCol.set('color', 'amber')
      app.save(aguardandoCol)
    } else {
      const rec = new Record(taskColumns)
      rec.set('title', 'Aguardando cliente')
      rec.set('slug', 'aguardando_cliente')
      rec.set('order', 2)
      rec.set('is_default', true)
      rec.set('color', 'amber')
      app.save(rec)
    }

    // 4. Concluída
    if (concluidoCol) {
      concluidoCol.set('title', 'Concluída')
      concluidoCol.set('order', 3)
      concluidoCol.set('is_default', true)
      if (!concluidoCol.getString('color')) concluidoCol.set('color', 'emerald')
      app.save(concluidoCol)
    } else {
      const rec = new Record(taskColumns)
      rec.set('title', 'Concluída')
      rec.set('slug', 'concluido')
      rec.set('order', 3)
      rec.set('is_default', true)
      rec.set('color', 'emerald')
      app.save(rec)
    }
  },
  (app) => {
    try {
      const savedFilters = app.findCollectionByNameOrId('saved_filters')
      app.delete(savedFilters)
    } catch (_) {}

    try {
      const aguardando = app.findFirstRecordByData('task_columns', 'slug', 'aguardando_cliente')
      if (aguardando) app.delete(aguardando)
    } catch (_) {}
  },
)
