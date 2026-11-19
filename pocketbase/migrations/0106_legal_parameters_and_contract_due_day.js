/// <reference path="../pb_data/types.d.ts" />
// FASE 2 — PILAR 3: Parâmetros Legais (cadastro trimestral de normas/fatores).
// Nova coleção "legal_parameters": nome da norma, tipo, valor/fator, competência de
// vigência inicial/final (YYYY-MM), observação e auditoria. Por enquanto apenas
// cadastro/consulta — a integração nos cálculos de DAS vem depois (regra fixa:
// estimar DAS, nunca emitir guia).
// PILAR 1 (apoio): campo "due_day" (dia de vencimento 1-28) em contracts — o contrato
// passa a ser a fonte do vencimento das faturas geradas.
migrate(
  (app) => {
    // 1. Coleção legal_parameters
    const collection = new Collection({
      type: 'base',
      name: 'legal_parameters',
      listRule:
        '@request.auth.id != "" && (@request.auth.role = "admin" || @request.auth.role = "contador" || @request.auth.role = "staff" || @request.auth.role = "employee")',
      viewRule:
        '@request.auth.id != "" && (@request.auth.role = "admin" || @request.auth.role = "contador" || @request.auth.role = "staff" || @request.auth.role = "employee")',
      createRule:
        '@request.auth.id != "" && (@request.auth.role = "admin" || @request.auth.role = "contador")',
      updateRule:
        '@request.auth.id != "" && (@request.auth.role = "admin" || @request.auth.role = "contador")',
      deleteRule: '@request.auth.role = "admin"',
      fields: [
        {
          name: 'id',
          type: 'text',
          primary: true,
          autogeneratePattern: '[a-z0-9]{15}',
          hidden: false,
          max: 15,
          pattern: '',
          pk: true,
        },
        {
          name: 'name',
          type: 'text',
          required: true,
          hidden: false,
          maxSize: 200,
          pattern: '',
        },
        {
          name: 'param_type',
          type: 'select',
          required: true,
          hidden: false,
          maxSelect: 1,
          values: [
            'fator_municipal',
            'fator_estadual',
            'multa',
            'valor_minimo',
            'indice',
            'aliquota',
            'outro',
          ],
        },
        { name: 'param_value', type: 'number', hidden: false },
        { name: 'param_unit', type: 'text', hidden: false, maxSize: 20 },
        {
          name: 'valid_from',
          type: 'text',
          required: true,
          hidden: false,
          maxSize: 7,
          pattern: '^\d{4}-\d{2}$',
        },
        {
          name: 'valid_to',
          type: 'text',
          hidden: false,
          maxSize: 7,
          pattern: '^\d{4}-\d{2}$',
        },
        { name: 'notes', type: 'text', hidden: false, maxSize: 2000 },
        {
          name: 'created_by',
          type: 'relation',
          hidden: false,
          maxSelect: 1,
          collectionId: '_pb_users_auth_',
        },
        { name: 'is_active', type: 'bool', hidden: false },
        { name: 'created', type: 'autodate', onCreate: true, hidden: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true, hidden: false },
      ],
      indexes: [
        'CREATE INDEX idx_legal_params_validity ON legal_parameters (valid_from, valid_to)',
        'CREATE INDEX idx_legal_params_type ON legal_parameters (param_type)',
        'CREATE UNIQUE INDEX idx_legal_params_name_period ON legal_parameters (name, valid_from)',
      ],
    })
    app.save(collection)

    // 2. contracts.due_day — dia de vencimento (1-28) herdado pela fatura gerada
    const contracts = app.findCollectionByNameOrId('contracts')
    if (!contracts.fields.getByName('due_day')) {
      contracts.fields.add(
        new Field({
          type: 'number',
          name: 'due_day',
          hidden: false,
        }),
      )
      app.save(contracts)
    }
  },
  (app) => {
    const contracts = app.findCollectionByNameOrId('contracts')
    try {
      contracts.fields.removeByName('due_day')
      app.save(contracts)
    } catch (_) {}
    const collection = app.findCollectionByNameOrId('legal_parameters')
    app.delete(collection)
  },
)
