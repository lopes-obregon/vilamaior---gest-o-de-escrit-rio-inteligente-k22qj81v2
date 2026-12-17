/// <reference path="../pb_data/types.d.ts" />
// FASE 2 FINANCEIRO — extrato bancário real (movimentações importadas de OFX/CSV)
// e Asaas como provedor padrão de cobrança (Inter exige mTLS e é impossível no
// runtime JSVM — decisão 0.0.283).
// Dedupe: UNIQUE (escritorio_id, source_hash) — reimportar o mesmo OFX não duplica.
migrate(
  (app) => {
    const txCol = app.findCollectionByNameOrId('transactions')
    const escCol = app.findCollectionByNameOrId('escritorios')

    const collection = new Collection({
      type: 'base',
      name: 'bank_movements',
      listRule:
        '@request.auth.id != "" && @request.auth.escritorio_id != "" && escritorio_id = @request.auth.escritorio_id',
      viewRule:
        '@request.auth.id != "" && @request.auth.escritorio_id != "" && escritorio_id = @request.auth.escritorio_id',
      createRule:
        '@request.auth.id != "" && @request.auth.escritorio_id != "" && escritorio_id = @request.auth.escritorio_id',
      updateRule:
        '@request.auth.id != "" && @request.auth.escritorio_id != "" && escritorio_id = @request.auth.escritorio_id',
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
          name: 'escritorio_id',
          type: 'relation',
          required: true,
          collectionId: escCol.id,
          maxSelect: 1,
          hidden: false,
        },
        { name: 'movement_date', type: 'date', required: true, hidden: false },
        { name: 'description', type: 'text', hidden: false, maxSize: 500 },
        { name: 'amount', type: 'number', required: true, hidden: false },
        { name: 'direction', type: 'text', hidden: false, maxSize: 10 },
        { name: 'status', type: 'text', required: true, hidden: false, maxSize: 20 },
        { name: 'source_hash', type: 'text', required: true, hidden: false, maxSize: 64 },
        {
          name: 'transaction_id',
          type: 'relation',
          collectionId: txCol.id,
          maxSelect: 1,
          hidden: false,
        },
        { name: 'bank_name', type: 'text', hidden: false, maxSize: 100 },
        { name: 'file_name', type: 'text', hidden: false, maxSize: 255 },
        {
          name: 'imported_by',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
          hidden: false,
        },
        { name: 'created', type: 'autodate', onCreate: true, hidden: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true, hidden: false },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_bank_mov_source_hash ON bank_movements (escritorio_id, source_hash)',
        'CREATE INDEX idx_bank_mov_status ON bank_movements (escritorio_id, status)',
      ],
    })
    app.save(collection)

    // Provedor padrão de cobrança -> Asaas. Corrige registros com 'inter' ou vazio.
    const osCol = app.findCollectionByNameOrId('office_settings')
    const records = app.findRecordsByFilter(osCol.id, '', '', 0, 0)
    for (const rec of records) {
      const cur = String(rec.get('default_payment_provider') || '')
      if (cur === 'inter' || cur === '') {
        rec.set('default_payment_provider', 'asaas')
        app.save(rec)
      }
    }
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('bank_movements')
    app.delete(collection)
  },
)
