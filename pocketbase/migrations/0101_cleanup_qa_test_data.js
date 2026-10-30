migrate(
  (app) => {
    // FRENTE 2 — Remover dados de teste [TESTE QA]
    // 1. Transações da conta fixa "[TESTE QA] Conta fixa ficticia" (R$ 10, 12 parcelas jan-dez/2026)
    // 2. Transação de receita "Honorários — [TESTE QA] Cliente Ficticio 01" com valor NEGATIVO R$ -100
    // 3. Backup de todos os dados excluídos em audit_logs (idempotente e no-op em base vazia)

    var deletedItemsBackup = []

    // 1. Identificar recorrências de teste pai e filhas ou transações com [TESTE QA] na descrição
    var qaTransactions = app.findRecordsByFilter(
      'transactions',
      "description ~ '[TESTE QA]' || description ~ 'TESTE QA'",
      'created',
      500,
      0,
    )

    // Se houver parent_transaction_id das contas fixas de teste, buscar também filhas associadas
    var parentIds = []
    for (var i = 0; i < qaTransactions.length; i++) {
      var tx = qaTransactions[i]
      if (
        tx.getString('category_group') === 'fixed_expense' &&
        !tx.getString('parent_transaction_id')
      ) {
        parentIds.push(tx.id)
      }
    }

    if (parentIds.length > 0) {
      for (var p = 0; p < parentIds.length; p++) {
        var pid = parentIds[p]
        var childTxs = app.findRecordsByFilter(
          'transactions',
          'parent_transaction_id = {:pid}',
          'created',
          100,
          0,
          { pid: pid },
        )
        for (var c = 0; c < childTxs.length; c++) {
          var ch = childTxs[c]
          var alreadyIn = false
          for (var k = 0; k < qaTransactions.length; k++) {
            if (qaTransactions[k].id === ch.id) {
              alreadyIn = true
              break
            }
          }
          if (!alreadyIn) {
            qaTransactions.push(ch)
          }
        }
      }
    }

    // Excluir cada transação de teste com backup
    for (var t = 0; t < qaTransactions.length; t++) {
      var item = qaTransactions[t]
      deletedItemsBackup.push({
        collection: 'transactions',
        id: item.id,
        description: item.getString('description'),
        amount: item.getInt('amount'),
        type: item.getString('type'),
        category_group: item.getString('category_group'),
        date: item.getString('date'),
        paid_date: item.getString('paid_date'),
        parent_transaction_id: item.getString('parent_transaction_id'),
      })
      app.delete(item)
    }

    // Registrar o backup e a exclusão na trilha de auditoria
    if (deletedItemsBackup.length > 0) {
      try {
        var auditCol = app.findCollectionByNameOrId('audit_logs')
        var auditEntry = new Record(auditCol)
        auditEntry.set('collection_name', 'transactions')
        auditEntry.set('record_id', 'migration_0101_qa_cleanup')
        auditEntry.set('action', 'delete')
        auditEntry.set('actor_id', 'system/migration_0101')
        auditEntry.set('actor_name', 'Sistema (Migration 0101 - Exclusão [TESTE QA])')
        auditEntry.set('origin', 'migration')
        auditEntry.set('changes', {
          deleted_count: deletedItemsBackup.length,
          deleted_records: deletedItemsBackup,
        })
        auditEntry.set(
          'details',
          'Exclusão de ' +
            deletedItemsBackup.length +
            ' registros de teste [TESTE QA] do módulo financeiro (recorrência fictícia, 12 parcelas e receita negativa R$ -100). Backup completo preservado.',
        )
        app.save(auditEntry)
      } catch (auditErr) {
        console.warn('Erro ao salvar audit_log da migration 0101:', auditErr)
      }
    }
  },
  (app) => {
    // Rollback no-op
  },
)
