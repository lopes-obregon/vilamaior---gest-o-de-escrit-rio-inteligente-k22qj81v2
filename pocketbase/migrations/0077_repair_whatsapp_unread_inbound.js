migrate(
  (app) => {
    // Reclassificar como read = false todas as mensagens inbound recentes (últimas 48 horas)
    // ou com status 'recebida' na coleção whatsapp_messages, para repovoar imediatamente
    // a fila de não lidas e restaurar a visualização do operador humano.
    try {
      const fortyEightHoursAgoIso = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()

      // Atualizar mensagens inbound criadas nas últimas 48h ou com status 'recebida'
      app
        .db()
        .newQuery(`
      UPDATE whatsapp_messages
      SET read = 0
      WHERE direction = 'inbound'
        AND (created >= {:since} OR status = 'recebida')
    `)
        .bind({ since: fortyEightHoursAgoIso })
        .execute()

      console.log(
        '[0077_repair_whatsapp_unread_inbound] Mensagens inbound recentes marcadas como não lidas (read = 0).',
      )
    } catch (err) {
      console.warn('[0077_repair_whatsapp_unread_inbound] Falha ao reclassificar mensagens:', err)
    }
  },
  (app) => {
    // Reversão opcional (não destrutiva)
  },
)
