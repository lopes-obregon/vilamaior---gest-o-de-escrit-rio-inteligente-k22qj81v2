/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // Deduplicação dos registros existentes de whatsapp_messages
    // Para cada grupo (phone, direction, message_time, content), manter apenas o registro mais antigo (menor created)
    // Tratar registros sem message_time pelo created
    try {
      app
        .db()
        .newQuery(`
          DELETE FROM whatsapp_messages
          WHERE id NOT IN (
            SELECT MIN(id)
            FROM whatsapp_messages
            GROUP BY phone, direction, COALESCE(NULLIF(message_time, ''), created), content
          )
        `)
        .execute()
    } catch (err) {
      console.warn('[0084_migration] Erro ao deduplicar whatsapp_messages via SQL:', err)
    }
  },
  (app) => {
    // No-op rollback
  },
)
