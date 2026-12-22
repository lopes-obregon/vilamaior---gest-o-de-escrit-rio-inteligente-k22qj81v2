// Migration 0135 — cria a coleção ordens_servico
//
// Contexto do teste 16/12: 400 com "numero_os: Value must be unique" e
// "empresa_id: Value must be unique". A regra de unicidade é POR EMPRESA
// (empresa_id + numero_os), não por coleção. Cria a coleção com o índice
// único composto e os campos do formulário de OS (cliente, técnico,
// valores previsto/real, status de conferência).

migrate(
  (app) => {
    const empresaColId = app.findCollectionByNameOrId('escritorios').id
    const usersColId = '_pb_users_auth_'

    const col = new Collection({
      name: 'ordens_servico',
      type: 'base',
      listRule: "@request.auth.id != '' && escritorio_id = @request.auth.escritorio_id",
      viewRule: "@request.auth.id != '' && escritorio_id = @request.auth.escritorio_id",
      createRule: "@request.auth.id != '' && escritorio_id = @request.auth.escritorio_id",
      updateRule: "@request.auth.id != '' && escritorio_id = @request.auth.escritorio_id",
      deleteRule: "@request.auth.id != '' && escritorio_id = @request.auth.escritorio_id",
      fields: [
        { name: 'numero_os', type: 'text', required: true, max: 40 },
        {
          name: 'empresa_id',
          type: 'relation',
          required: true,
          collectionId: empresaColId,
          maxSelect: 1,
        },
        {
          name: 'escritorio_id',
          type: 'relation',
          required: true,
          collectionId: empresaColId,
          maxSelect: 1,
        },
        { name: 'cliente_id', type: 'relation', collectionId: usersColId, maxSelect: 1 },
        { name: 'tecnico_id', type: 'relation', collectionId: usersColId, maxSelect: 1 },
        { name: 'titulo', type: 'text', required: true, max: 200 },
        { name: 'descricao', type: 'editor', maxSize: 200000 },
        {
          name: 'status',
          type: 'select',
          values: [
            'aberta',
            'em_andamento',
            'aguardando_1a_conferencia',
            'aguardando_2a_conferencia',
            'concluida',
            'cancelada',
          ],
          maxSelect: 1,
        },
        { name: 'valor_previsto', type: 'number' },
        { name: 'valor_real', type: 'number' },
        { name: 'credito_bloqueado_confirmado', type: 'bool' },
        { name: 'created_by', type: 'relation', collectionId: usersColId, maxSelect: 1 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        // Regra do usuário: número único POR EMPRESA
        'CREATE UNIQUE INDEX idx_os_empresa_numero ON ordens_servico (empresa_id, numero_os)',
      ],
    })

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('ordens_servico')
    app.delete(col)
  },
)
