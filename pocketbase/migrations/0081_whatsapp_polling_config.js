/// <reference path="../pb_data/types.d.ts" />

/**
 * Migration 0081: Campos de Polling e Resiliência em whatsapp_config
 *
 * Adiciona:
 * - polling_enabled: bool (default true) — ativa consulta periódica na Evolution API
 * - polling_interval_seconds: number (default 60, min 10, max 3600) — frequência ajustável de consulta
 * - polling_last_run: text / date — registro da última execução do polling
 * - polling_last_status: text — status ou diagnóstico do último polling
 */
migrate(
  (app) => {
    try {
      const cfgCol = app.findCollectionByNameOrId('whatsapp_config')
      if (!cfgCol) return

      let modified = false

      if (!cfgCol.fields.getByName('polling_enabled')) {
        cfgCol.fields.add(
          new BoolField({
            name: 'polling_enabled',
            presentable: false,
          }),
        )
        modified = true
      }

      if (!cfgCol.fields.getByName('polling_interval_seconds')) {
        cfgCol.fields.add(
          new NumberField({
            name: 'polling_interval_seconds',
            min: 10,
            max: 3600,
            presentable: false,
          }),
        )
        modified = true
      }

      if (!cfgCol.fields.getByName('polling_last_run')) {
        cfgCol.fields.add(
          new TextField({
            name: 'polling_last_run',
            presentable: false,
          }),
        )
        modified = true
      }

      if (!cfgCol.fields.getByName('polling_last_status')) {
        cfgCol.fields.add(
          new TextField({
            name: 'polling_last_status',
            presentable: false,
          }),
        )
        modified = true
      }

      if (modified) {
        app.save(cfgCol)
        console.log('[0081] Campos de polling adicionados a whatsapp_config com sucesso.')
      }

      // Preencher valores padrão nos registros existentes
      try {
        const configs = app.findRecordsByFilter('whatsapp_config', '', 'created', 10, 0)
        for (let i = 0; i < configs.length; i++) {
          const c = configs[i]
          let needSave = false
          if (c.get('polling_enabled') === null || c.get('polling_enabled') === undefined) {
            c.set('polling_enabled', true)
            needSave = true
          }
          if (!c.getInt('polling_interval_seconds')) {
            c.set('polling_interval_seconds', 60)
            needSave = true
          }
          if (needSave) {
            app.save(c)
          }
        }
      } catch (updErr) {
        console.warn('[0081] Aviso ao atualizar registros existentes de whatsapp_config:', updErr)
      }
    } catch (err) {
      console.warn('[0081] Erro na migração 0081:', err)
    }
  },
  (app) => {
    try {
      const cfgCol = app.findCollectionByNameOrId('whatsapp_config')
      if (!cfgCol) return
      const fieldsToRemove = [
        'polling_enabled',
        'polling_interval_seconds',
        'polling_last_run',
        'polling_last_status',
      ]
      let modified = false
      fieldsToRemove.forEach((fName) => {
        const f = cfgCol.fields.getByName(fName)
        if (f) {
          cfgCol.fields.removeById(f.id)
          modified = true
        }
      })
      if (modified) {
        app.save(cfgCol)
      }
    } catch (_) {}
  },
)
