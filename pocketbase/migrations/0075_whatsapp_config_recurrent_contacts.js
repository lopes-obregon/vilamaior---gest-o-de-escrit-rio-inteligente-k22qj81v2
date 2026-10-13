/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    const cfgCol = app.findCollectionByNameOrId('whatsapp_config')
    if (!cfgCol.fields.getByName('auto_reply_recurrent_contacts')) {
      cfgCol.fields.add(
        new BoolField({
          name: 'auto_reply_recurrent_contacts',
        }),
      )
      app.save(cfgCol)
    }
  },
  (app) => {
    const cfgCol = app.findCollectionByNameOrId('whatsapp_config')
    const field = cfgCol.fields.getByName('auto_reply_recurrent_contacts')
    if (field) {
      cfgCol.fields.removeById(field.id)
      app.save(cfgCol)
    }
  },
)
