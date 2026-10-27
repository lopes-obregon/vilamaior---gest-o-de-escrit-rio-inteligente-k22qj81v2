// Migration 0088: Criação das coleções 'processed_messages' e 'whatsapp_conversas'
// conforme Spec Rígida do Webhook WhatsApp Evolution API

migrate(
  (app) => {
    // 1. Criar coleção 'processed_messages' para deduplicação com message_id UNIQUE
    try {
      let existingCol = null
      try {
        existingCol = app.findCollectionByNameOrId('processed_messages')
      } catch (_) {}

      if (!existingCol) {
        const col = new Collection({
          name: 'processed_messages',
          type: 'base',
          listRule: '@request.auth.id != ""',
          viewRule: '@request.auth.id != ""',
          createRule: null, // Sistema / Admin
          updateRule: null,
          deleteRule: null,
          fields: [
            {
              name: 'message_id',
              type: 'text',
              required: true,
              presentable: false,
            },
            {
              name: 'remote_jid',
              type: 'text',
              required: false,
              presentable: false,
            },
            {
              name: 'event',
              type: 'text',
              required: false,
              presentable: false,
            },
            {
              name: 'processed_at',
              type: 'date',
              required: false,
              presentable: false,
            },
          ],
          indexes: [],
        })
        app.save(col)
        console.log('[migration 0088] Coleção processed_messages criada com sucesso!')
      }
    } catch (err) {
      console.warn('[migration 0088] Aviso ao criar processed_messages:', err)
    }

    // 2. Criar coleção 'whatsapp_conversas' para Estado por Contato
    try {
      let existingConvCol = null
      try {
        existingConvCol = app.findCollectionByNameOrId('whatsapp_conversas')
      } catch (_) {}

      if (!existingConvCol) {
        const convCol = new Collection({
          name: 'whatsapp_conversas',
          type: 'base',
          listRule: '@request.auth.id != ""',
          viewRule: '@request.auth.id != ""',
          createRule: null,
          updateRule: null,
          deleteRule: null,
          fields: [
            {
              name: 'telefone',
              type: 'text',
              required: true,
              presentable: true,
            },
            {
              name: 'cliente_nome',
              type: 'text',
              required: false,
              presentable: false,
            },
            {
              name: 'etapa_atual',
              type: 'select',
              values: [
                'inicial',
                'aguardando_data',
                'aguardando_assunto',
                'reuniao_confirmada',
                'agradecimento_respondido',
                'encerrada',
              ],
              maxSelect: 1,
              required: false,
              presentable: false,
            },
            {
              name: 'data_reuniao',
              type: 'text',
              required: false,
              presentable: false,
            },
            {
              name: 'horario',
              type: 'text',
              required: false,
              presentable: false,
            },
            {
              name: 'assunto',
              type: 'text',
              required: false,
              presentable: false,
            },
            {
              name: 'confirmada_em',
              type: 'date',
              required: false,
              presentable: false,
            },
            {
              name: 'ultima_msg_enviada',
              type: 'text',
              required: false,
              presentable: false,
            },
            {
              name: 'ultima_msg_enviada_em',
              type: 'date',
              required: false,
              presentable: false,
            },
            {
              name: 'ultima_msg_recebida',
              type: 'text',
              required: false,
              presentable: false,
            },
            {
              name: 'ultima_msg_recebida_em',
              type: 'date',
              required: false,
              presentable: false,
            },
            {
              name: 'appointment_id',
              type: 'text',
              required: false,
              presentable: false,
            },
          ],
          indexes: [],
        })
        app.save(convCol)
        console.log('[migration 0088] Coleção whatsapp_conversas criada com sucesso!')
      }
    } catch (err) {
      console.warn('[migration 0088] Aviso ao criar whatsapp_conversas:', err)
    }
  },
  (app) => {
    // Reversão
  },
)
