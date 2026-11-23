/// <reference path="../pb_data/types.d.ts" />
// 0125 — audit_logs.action aceita 'liquidate'/'unliquidate'.
// O hook audit_logger (pocketbase/hooks/audit_logger.js, seção transactions)
// grava essas ações na baixa/estorno de lançamentos, mas o enum do select só
// tinha create|update|delete|system_alert. O save do registro de auditoria
// falhava (best-effort, silencioso no try/catch) e a baixa ficava SEM registro
// na Auditoria — e, quando vinha por hook do servidor, ator 'Sistema (rotina)'.
// Idempotente: só grava se algum valor estiver faltando.

migrate(
  (app) => {
    var col = app.findCollectionByNameOrId('audit_logs')
    var field = col.fields.getByName('action')
    var values = []
    for (var v of field.values) values.push(v)
    var changed = false
    var wanted = ['liquidate', 'unliquidate']
    for (var w of wanted) {
      if (values.indexOf(w) === -1) {
        values.push(w)
        changed = true
      }
    }
    if (changed) {
      field.values = values
      app.save(col)
      console.log('[0125] audit_logs.action agora inclui: ' + values.join(', '))
    }
  },
  (app) => {
    var col = app.findCollectionByNameOrId('audit_logs')
    var field = col.fields.getByName('action')
    var values = []
    for (var v of field.values) values.push(v)
    values = values.filter(function (v) {
      return v !== 'liquidate' && v !== 'unliquidate'
    })
    field.values = values
    app.save(col)
  },
)
