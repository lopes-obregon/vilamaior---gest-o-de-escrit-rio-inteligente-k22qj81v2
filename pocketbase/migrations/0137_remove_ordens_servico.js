// Migration 0137 — remove por inteiro a coleção ordens_servico
//
// Decisão do usuário (22/12/2026): "dê um passo atrás, não quero nada de OS
// neste sistema". A feature foi criada nas migrations 0135 e 0136 e não há
// dados a preservar (0 OS reais). Remove a coleção junto com seus índices
// (app.delete remove a tabela e os índices pertencentes à coleção).

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('ordens_servico')
    app.delete(col)
  },
  (app) => {
    // Revert: recria a coleção como ficava após a 0136.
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
        { name: 'conferencia_1_feita', type: 'bool' },
        { name: 'conferencia_1_em', type: 'text', max: 40 },
        { name: 'conferencia_2_em', type: 'text', max: 40 },
        { name: 'conferencia_1_por', type: 'text', max: 120 },
        { name: 'conferencia_2_por', type: 'text', max: 120 },
        { name: 'created_by', type: 'relation', collectionId: usersColId, maxSelect: 1 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_os_empresa_numero ON ordens_servico (empresa_id, numero_os)',
      ],
    })

    app.save(col)
  },
)
