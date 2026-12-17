/// <reference path="../pb_data/types.d.ts" />
// VISTA EXPLODIDA / ROTINA DO DIA — progresso do roteiro diário por usuário e dia.
// Uma linha por (user, dia): modo escolhido (socio | equipe) e ids das etapas
// concluídas (json array). Regras: cada usuário vê/edita apenas o próprio registro.
migrate(
  (app) => {
    const collection = new Collection({
      type: 'base',
      name: 'rotina_dia_progresso',
      listRule: '@request.auth.id != "" && user = @request.auth.id',
      viewRule: '@request.auth.id != "" && user = @request.auth.id',
      createRule: '@request.auth.id != "" && user = @request.auth.id',
      updateRule: '@request.auth.id != "" && user = @request.auth.id',
      deleteRule: '@request.auth.role = "admin"',
      fields: [
        {
          name: 'id',
          type: 'text',
          primary: true,
          autogeneratePattern: '[a-z0-9]{15}',
          hidden: false,
          max: 15,
          pk: true,
        },
        {
          name: 'user',
          type: 'relation',
          required: true,
          hidden: false,
          maxSelect: 1,
          collectionId: '_pb_users_auth_',
        },
        { name: 'dia', type: 'text', required: true, hidden: false, maxSize: 10 },
        { name: 'modo', type: 'text', hidden: false, maxSize: 20 },
        { name: 'etapas_concluidas', type: 'json', hidden: false },
        { name: 'created', type: 'autodate', onCreate: true, hidden: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true, hidden: false },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_rotina_dia_user_dia ON rotina_dia_progresso (user, dia)'],
    })
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('rotina_dia_progresso')
    app.delete(collection)
  },
)
