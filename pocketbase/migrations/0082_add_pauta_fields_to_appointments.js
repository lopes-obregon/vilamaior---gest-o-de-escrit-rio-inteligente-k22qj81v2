/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    const appointmentsCol = app.findCollectionByNameOrId('appointments')

    if (!appointmentsCol.fields.getByName('pauta')) {
      appointmentsCol.fields.add(
        new TextField({
          name: 'pauta',
          required: false,
        }),
      )
    }

    if (!appointmentsCol.fields.getByName('pauta_gerada_ia')) {
      appointmentsCol.fields.add(
        new BoolField({
          name: 'pauta_gerada_ia',
          required: false,
        }),
      )
    }

    if (!appointmentsCol.fields.getByName('pauta_origem')) {
      appointmentsCol.fields.add(
        new TextField({
          name: 'pauta_origem',
          required: false,
        }),
      )
    }

    if (!appointmentsCol.fields.getByName('pauta_itens')) {
      appointmentsCol.fields.add(
        new JSONField({
          name: 'pauta_itens',
          required: false,
          maxSize: 524288,
        }),
      )
    }

    app.save(appointmentsCol)
  },
  (app) => {
    try {
      const appointmentsCol = app.findCollectionByNameOrId('appointments')
      const toRemove = ['pauta', 'pauta_gerada_ia', 'pauta_origem', 'pauta_itens']
      for (const f of toRemove) {
        const field = appointmentsCol.fields.getByName(f)
        if (field) {
          appointmentsCol.fields.remove(field)
        }
      }
      app.save(appointmentsCol)
    } catch (_) {}
  },
)
