/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0138 — LGPD: ação 'view' na trilha de auditoria (item 10 do mapa 16/12).
 *
 * Revelação de CPF/CNPJ por clique (máscara LGPD em src/lib/tax-id-mask.ts) grava
 * um log de auditoria com action='view' — quem revelou, qual documento e quando.
 * O select de audit_logs.action hoje aceita apenas create/update/delete/
 * system_alert/liquidate/unliquidate; sem 'view' a revelação não pode ser
 * registrada. Forward-only: nenhuma outra coleção usa esses valores de forma
 * que a volta os quebre, e o rollback recria a lista anterior por segurança.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('audit_logs')
    const actionField = col.fields.getByName('action')
    const values = actionField.values || []
    if (!values.includes('view')) {
      values.push('view')
      actionField.values = values
    }
    app.save(col)
  },
  (app) => {
    // Reverte removendo 'view' da lista (logs antigos com 'view' continuam na base).
    const col = app.findCollectionByNameOrId('audit_logs')
    const actionField = col.fields.getByName('action')
    actionField.values = (actionField.values || []).filter((v) => v !== 'view')
    app.save(col)
  },
)
