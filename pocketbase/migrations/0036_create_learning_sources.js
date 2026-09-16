/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Adicionar campo 'source_url' na coleção knowledge_base se ainda não existir
    const kbCol = app.findCollectionByNameOrId('knowledge_base')
    if (!kbCol.fields.getByName('source_url')) {
      kbCol.fields.add(
        new TextField({
          name: 'source_url',
        }),
      )
      app.save(kbCol)
    }

    // 2. Criar coleção learning_sources
    if (!app.hasTable('learning_sources')) {
      const collection = new Collection({
        name: 'learning_sources',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')",
        updateRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')",
        deleteRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')",
        fields: [
          { name: 'title', type: 'text', required: true },
          {
            name: 'type',
            type: 'select',
            required: true,
            values: ['site', 'curso', 'plataforma'],
            maxSelect: 1,
          },
          { name: 'url', type: 'text', required: true },
          { name: 'description', type: 'text' },
          { name: 'access_key', type: 'text' },
          { name: 'is_active', type: 'bool' },
          { name: 'last_sync', type: 'text' },
          { name: 'last_status', type: 'text' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
      })
      app.save(collection)
    }

    // 3. Atualizar ferramentas do agente "o-vila" para incluir learning_sources
    try {
      $ai.agents.putTools(app, 'o-vila', [
        {
          collection: 'learning_sources',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
      ])
    } catch (toolErr) {
      console.log('Aviso ao adicionar learning_sources nas ferramentas do Ô Vila:', toolErr)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('learning_sources')
      app.delete(col)
    } catch (_) {}
  },
)
