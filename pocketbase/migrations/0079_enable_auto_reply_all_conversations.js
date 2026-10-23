/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Garantir que o campo auto_reply_recurrent_contacts no whatsapp_config exista e tenha default true
    try {
      const col = app.findCollectionByNameOrId('whatsapp_config')
      let field = col.fields.getByName('auto_reply_recurrent_contacts')
      if (!field) {
        col.fields.add(
          new BoolField({
            name: 'auto_reply_recurrent_contacts',
            presentable: false,
          }),
        )
        app.save(col)
      }
    } catch (colErr) {
      console.warn('[0079] Aviso ao verificar campo auto_reply_recurrent_contacts:', colErr)
    }

    // 2. Atualizar registros existentes de whatsapp_config para ativar auto_reply_recurrent_contacts
    try {
      const configs = app.findRecordsByFilter('whatsapp_config', '', 'created', 10, 0)
      for (let i = 0; i < configs.length; i++) {
        const c = configs[i]
        c.set('auto_reply_recurrent_contacts', true)
        app.save(c)
      }
      console.log(
        `[0079] Configuração de whatsapp_config atualizada com auto_reply_recurrent_contacts = true em ${configs.length} registro(s).`,
      )
    } catch (updErr) {
      console.warn('[0079] Erro ao atualizar registros de whatsapp_config:', updErr)
    }
  },
  (app) => {
    // Reversão no-op segura
  },
)
