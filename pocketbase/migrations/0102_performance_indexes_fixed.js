// Migration 0102 — índices de desempenho para as telas de maior uso.
// Idempotente: só cria o índice se ele ainda não existir.
// (Conteúdo preservado da rodada anterior: nenhum índice daqui colide com os da 0103.)
// Cobertura (mapa do usuário de 16/11/2026, itens 3/4/18):
// - transactions: account_type (filtro PJ do dashboard)
// - tasks: client_id, column_id+order (Kanban), due_date, task_type
// - invoices: due_date (faturas vencidas do Checklist/Dashboard)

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
      col.indexes = existing.concat([createSql])
      app.save(col)
      console.log('[0102] índice criado: ' + indexName)
    }

    // transactions — status não existe em transactions (só paid_date/is_active/account_type);
    // a tela pendente usa (account_type, type, paid_date, date), já coberto pela 0103.
    addIndexIfMissing(
      'transactions',
      'idx_transactions_account_type',
      'CREATE INDEX `idx_transactions_account_type` ON `transactions` (`account_type`)',
    )

    // tasks — status já coberto por idx_tasks_status_due (0103)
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

    // invoices — status_due já existe (aplicada na 0103)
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
    dropIndex('transactions', 'idx_transactions_account_type')
    dropIndex('tasks', 'idx_tasks_client')
    dropIndex('tasks', 'idx_tasks_column_order')
    dropIndex('tasks', 'idx_tasks_due_date')
    dropIndex('tasks', 'idx_tasks_task_type')
    dropIndex('invoices', 'idx_invoices_due_date')
  },
)
