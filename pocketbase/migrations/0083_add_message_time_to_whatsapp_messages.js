/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    const msgCol = app.findCollectionByNameOrId('whatsapp_messages')

    // 1. Adicionar campo message_time (date) para armazenar o timestamp original do WhatsApp
    if (!msgCol.fields.getByName('message_time')) {
      msgCol.fields.add(
        new DateField({
          name: 'message_time',
          required: false,
        }),
      )
      app.save(msgCol)
    }

    // 2. Adicionar índice para ordenação e filtro eficiente por horário de mensagem
    try {
      msgCol.addIndex('idx_wa_msg_message_time', false, 'message_time', '')
      app.save(msgCol)
    } catch (idxErr) {
      console.warn('[0083_migration] Aviso ao criar índice idx_wa_msg_message_time:', idxErr)
    }

    // 3. Normalizar polling_interval_seconds para 60 segundos em todas as configs ativas
    try {
      const configs = app.findRecordsByFilter('whatsapp_config', '', '-created', 10, 0)
      for (let i = 0; i < configs.length; i++) {
        const cfg = configs[i]
        const curr = cfg.getInt('polling_interval_seconds')
        if (!curr || curr > 60) {
          cfg.set('polling_interval_seconds', 60)
          app.save(cfg)
        }
      }
    } catch (cfgErr) {
      console.warn('[0083_migration] Aviso ao ajustar polling_interval_seconds:', cfgErr)
    }

    // 4. Backfill retroativo das mensagens existentes extraindo o timestamp real de meta.gateway_payload
    try {
      const records = app.findRecordsByFilter(
        'whatsapp_messages',
        'message_time = "" || message_time = null',
        '-created',
        2500,
        0,
      )

      for (let i = 0; i < records.length; i++) {
        const r = records[i]
        let extractedIso = ''

        try {
          // Parse seguro do JSON meta
          const metaRaw = r.getString('meta')
          let meta = {}
          if (metaRaw) {
            try {
              meta = JSON.parse(metaRaw)
            } catch (_) {}
          }

          const gw = meta && meta.gateway_payload ? meta.gateway_payload : null
          const rawTs =
            (gw && (gw.messageTimestamp || gw.timestamp || (gw.key && gw.key.timestamp))) ||
            (meta && (meta.raw_timestamp || meta.timestamp))

          if (rawTs) {
            const numTs = Number(rawTs)
            if (!isNaN(numTs) && numTs > 0) {
              const ms = numTs < 1e11 ? numTs * 1000 : numTs
              const d = new Date(ms)
              if (!isNaN(d.getTime())) {
                extractedIso = d.toISOString()
              }
            }
          }
        } catch (_) {}

        if (!extractedIso) {
          extractedIso = r.getString('created') || new Date().toISOString()
        }

        r.set('message_time', extractedIso)
        try {
          app.save(r)
        } catch (_) {}
      }
    } catch (bfErr) {
      console.warn('[0083_migration] Aviso durante backfill de message_time:', bfErr)
    }
  },
  (app) => {
    try {
      const msgCol = app.findCollectionByNameOrId('whatsapp_messages')
      if (msgCol.fields.getByName('message_time')) {
        msgCol.fields.removeByName('message_time')
      }
      try {
        msgCol.removeIndex('idx_wa_msg_message_time')
      } catch (_) {}
      app.save(msgCol)
    } catch (_) {}
  },
)
