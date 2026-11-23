/// <reference path="../pb_data/types.d.ts" />
// 0123 — P10/P11 fechamento:
// (a) enum de status das faturas ganha 'parcial' (pagamento parcial: em aberto,
//     sem paid_date — decisão 22/11);
// (b) whatsapp_messages ganha campo de escritório (relation → escritorios),
//     alinhando a coleção ao padrão multi-escritório das demais operacionais.
// Idempotente: só aplica o que ainda não existe.

migrate(
  (app) => {
    var ESC_COLLECTION_ID = app.findCollectionByNameOrId('escritorios').id

    // (a) invoices.status += 'parcial'
    var invCol = app.findCollectionByNameOrId('invoices')
    var statusField = invCol.fields.getByName('status')
    var values = []
    for (var v of statusField.values) values.push(v)
    if (values.indexOf('parcial') === -1) {
      values.push('parcial')
      statusField.values = values
      // maxSelect deve continuar <= values.length (1 aqui)
      app.save(invCol)
      console.log('[0123] invoices.status agora inclui: ' + values.join(', '))
    }

    // (b) whatsapp_messages.escritorio_id (relation → escritorios, opcional)
    var msgCol = app.findCollectionByNameOrId('whatsapp_messages')
    if (!msgCol.fields.getByName('escritorio_id')) {
      msgCol.fields.add(
        new RelationField({
          name: 'escritorio_id',
          collectionId: ESC_COLLECTION_ID,
          maxSelect: 1,
          required: false,
          cascadeDelete: false,
        }),
      )
      app.save(msgCol)
      console.log('[0123] whatsapp_messages.escritorio_id adicionado')
    }
  },
  (app) => {
    var msgCol = app.findCollectionByNameOrId('whatsapp_messages')
    var f = msgCol.fields.getByName('escritorio_id')
    if (f) {
      msgCol.fields.removeByName('escritorio_id')
      app.save(msgCol)
    }
    var invCol = app.findCollectionByNameOrId('invoices')
    var statusField = invCol.fields.getByName('status')
    var values = []
    for (var v of statusField.values) values.push(v)
    values = values.filter(function (v) {
      return v !== 'parcial'
    })
    statusField.values = values
    app.save(invCol)
  },
)
