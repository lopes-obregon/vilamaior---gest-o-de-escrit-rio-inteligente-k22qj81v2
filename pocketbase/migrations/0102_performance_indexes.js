// Migration 0102: índices de desempenho para as telas de maior uso.
// Idempotente: só cria o índice se ele ainda não existir.
// Cobertura (mapa do usuário de 16/11/2026, itens 3/4/18):
// - transactions: status (pendente/pago), date, account_type (filtro PJ) e combinações comuns
// - tasks: status, client_id, column_id (Kanban), due_date, task_type (rotinas automáticas)
// - invoices: status + due_date (faturas vencidas do Checklist/Dashboard)
// - audit_logs: já tem idx_audit_created/idx_audit_actor/idx_audit_collection_record (0028);
//   aqui entra um índice composto para a listagem da /auditoria (ordenar por created + filtrar por action)

migrate(
  (app) => {
    const addIndexIfMissing = (collectionName, indexName, createSql) => {
      const col = app.findCollectionByNameOrId(collectionName)
      const existing = col.indexes || []
      const already = existing.some((idx) => idx.includes(indexName))
      if (already) {
        console.log('[0102] índice já existe, pulando: ' + indexName)
        return
      }
      col.addIndex(createSql)
      app.save(col)
      console.log('[0102] índice criado: ' + indexName)
    }

    // transactions
    addIndexIfMissing(
      'transactions',
      'idx_transactions_status_date',
      'CREATE INDEX `idx_transactions_status_date` ON `transactions` (`status`, `date`)',
    )
    addIndexIfMissing(
      'transactions',
      'idx_transactions_account_type',
      'CREATE INDEX `idx_transactions_account_type` ON `transactions` (`account_type`)',
    )
    addIndexIfMissing(
      'transactions',
      'idx_transactions_is_active',
      'CREATE INDEX `idx_transactions_is_active` ON `transactions` (`is_active`)',
    )

    // tasks
    addIndexIfMissing(
      'tasks',
      'idx_tasks_status',
      'CREATE INDEX `idx_tasks_status` ON `tasks` (`status`)',
    )
    addIndexIfMissing(
      'tasks',
      'idx_tasks_client',
      'CREATE INDEX `idx_tasks_client` ON `tasks` (`client_id`)',
    )
    addIndexIfMissing(
      'tasks',
      'idx_tasks_column_order',
      'CREATE INDEX `idx_tasks_column_order` ON `tasks` (`column_id`, `order`)',
    )
    addIndexIfMissing(
      'tasks',
      'idx_tasks_due_date',
      'CREATE INDEX `idx_tasks_due_date` ON `tasks` (`due_date`)',
    )
    addIndexIfMissing(
      'tasks',
      'idx_tasks_task_type',
      'CREATE INDEX `idx_tasks_task_type` ON `tasks` (`task_type`)',
    )

    // invoices
    addIndexIfMissing(
      'invoices',
      'idx_invoices_status_due',
      'CREATE INDEX `idx_invoices_status_due` ON `invoices` (`status`, `due_date`)',
    )
    addIndexIfMissing(
      'invoices',
      'idx_invoices_due_date',
      'CREATE INDEX `idx_invoices_due_date` ON `invoices` (`due_date`)',
    )
  },
  (app) => {
    // down: remove apenas os índices desta migration
    const dropIndex = (collectionName, indexName) => {
      try {
        const col = app.findCollectionByNameOrId(collectionName)
        col.removeIndex(indexName)
        app.save(col)
      } catch (_) {}
    }
    dropIndex('transactions', 'idx_transactions_status_date')
    dropIndex('transactions', 'idx_transactions_account_type')
    dropIndex('transactions', 'idx_transactions_is_active')
    dropIndex('tasks', 'idx_tasks_status')
    dropIndex('tasks', 'idx_tasks_client')
    dropIndex('tasks', 'idx_tasks_column_order')
    dropIndex('tasks', 'idx_tasks_due_date')
    dropIndex('tasks', 'idx_tasks_task_type')
    dropIndex('invoices', 'idx_invoices_status_due')
    dropIndex('invoices', 'idx_invoices_due_date')
  },
)
