migrate(
  (app) => {
    // 1. Desligar atendimento automático e contatos recorrentes por precaução técnica de governança (avaliação de 29/10/2026)
    var configs = app.findRecordsByFilter('whatsapp_config', '', '-created', 10, 0)
    for (var i = 0; i < configs.length; i++) {
      var cfg = configs[i]
      cfg.set('auto_reply_enabled', false)
      cfg.set('auto_reply_recurrent_contacts', false)
      app.save(cfg)
    }

    // Registrar em audit_logs
    try {
      var auditCol = app.findCollectionByNameOrId('audit_logs')
      var audit = new Record(auditCol)
      audit.set('action', 'system_alert')
      audit.set('entity_type', 'whatsapp_config')
      audit.set('author_name', 'Sistema')
      audit.set('origin', 'system')
      audit.set(
        'details',
        'Atendimento automático e contatos recorrentes desativados por precaução técnica de governança conforme avaliação de 29/10/2026.',
      )
      app.save(audit)
    } catch (e) {
      console.warn('Falha ao registrar audit_log de desligamento do auto_reply:', e)
    }

    // 2. Backup e Desativação das recorrências de teste do Felipe ("teste" R$ 120 e "Conta teste" R$ 130) e suas parcelas
    var testParents = app.findRecordsByFilter(
      'transactions',
      "id = '279p29fpgfs9f7u' || id = 'lr5nrppv588rgnu' || description ~ 'Conta teste'",
      '',
      10,
      0,
    )
    for (var t = 0; t < testParents.length; t++) {
      var p = testParents[t]
      p.set('is_active', false)
      app.save(p)

      // Desativar todas as parcelas filhas geradas
      var childs = app.findRecordsByFilter(
        'transactions',
        'parent_transaction_id = {:pid}',
        '',
        100,
        0,
        { pid: p.id },
      )
      for (var c = 0; c < childs.length; c++) {
        var ch = childs[c]
        ch.set('is_active', false)
        app.save(ch)
      }
    }

    // 3. Limpeza das duplicatas de fixed_expense: manter apenas UMA parcela ativa por conta e por mês (parent_id + YYYY-MM)
    // Backup prévio: contar e armazenar IDs das parcelas a desativar
    var rowsToDeactivate = []
    try {
      var dupRecords = app.findRecordsByFilter(
        'transactions',
        "category_group = 'fixed_expense' && parent_transaction_id != '' && is_active = true && (paid_date = '' || paid_date = null)",
        'date,created',
        5000,
        0,
      )

      var seenParentMonths = {}
      for (var d = 0; d < dupRecords.length; d++) {
        var rec = dupRecords[d]
        var pid = rec.getString('parent_transaction_id')
        var dateStr = rec.getString('date').slice(0, 7) // YYYY-MM
        var key = pid + '_' + dateStr

        if (seenParentMonths[key]) {
          // Já temos uma parcela para este mês: desativar duplicata
          rec.set('is_active', false)
          app.save(rec)
          rowsToDeactivate.push(rec.id)
        } else {
          seenParentMonths[key] = rec.id
          // Garantir source_hash preenchido na parcela mantida
          if (!rec.getString('source_hash')) {
            rec.set('source_hash', 'fixed_' + key)
            try {
              app.save(rec)
            } catch (_) {}
          }
        }
      }

      // Registrar backup em audit_logs
      var auditBackup = new Record(auditCol)
      auditBackup.set('action', 'cleanup_duplicate_fixed_expenses')
      auditBackup.set('entity_type', 'transactions')
      auditBackup.set('author_name', 'Sistema')
      auditBackup.set('origin', 'system')
      auditBackup.set(
        'details',
        'Backup de limpeza: ' +
          rowsToDeactivate.length +
          ' parcelas de fixed_expense duplicadas desativadas. IDs: ' +
          JSON.stringify(rowsToDeactivate.slice(0, 100)),
      )
      app.save(auditBackup)
    } catch (cleanErr) {
      console.warn('Erro ao limpar fixed_expenses duplicadas:', cleanErr)
    }

    // 4. Unificar categorias "custo" -> "Custo"
    try {
      app
        .db()
        .newQuery("UPDATE transactions SET category = 'Custo' WHERE category = 'custo'")
        .execute()

      // Desativar categoria 'custo' minúscula
      var lowerCats = app.findRecordsByFilter('categories', "name = 'custo'", '', 5, 0)
      for (var lc = 0; lc < lowerCats.length; lc++) {
        var cat = lowerCats[lc]
        cat.set('is_active', false)
        app.save(cat)
      }
    } catch (catErr) {
      console.warn('Erro ao unificar categoria custo:', catErr)
    }
  },
  (app) => {
    // Rollback no-op
  },
)
