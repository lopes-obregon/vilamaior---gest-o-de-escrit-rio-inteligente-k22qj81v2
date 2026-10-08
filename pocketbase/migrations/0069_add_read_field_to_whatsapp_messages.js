/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    const msgCol = app.findCollectionByNameOrId('whatsapp_messages')
    if (!msgCol.fields.getByName('read')) {
      // Adiciona o campo read booleano (não obrigatório para suportar false)
      msgCol.fields.add(
        new BoolField({
          name: 'read',
        }),
      )
    }

    app.save(msgCol)

    // Índice para buscas rápidas de mensagens não lidas
    try {
      msgCol.addIndex('idx_wa_msg_read', false, 'read', '')
      app.save(msgCol)
    } catch (_) {}

    // Backfill defensivo: todas as mensagens outbound já existentes são consideradas lidas (read = true)
    // Mensagens inbound com status 'recebida' permanecem unread (read = false / null)
    try {
      app
        .db()
        .newQuery("UPDATE whatsapp_messages SET read = 1 WHERE direction = 'outbound'")
        .execute()
    } catch (_) {}
  },
  (app) => {
    try {
      const msgCol = app.findCollectionByNameOrId('whatsapp_messages')
      if (msgCol.fields.getByName('read')) {
        msgCol.fields.removeByName('read')
        app.save(msgCol)
      }
    } catch (_) {}
  },
)
