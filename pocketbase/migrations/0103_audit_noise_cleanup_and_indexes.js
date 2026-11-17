// Otimização do banco — fase 1 do "mapa-gestor-office-e-melhorias" (16/11/2026):
// a trilha de auditoria tinha 51.318 registros, quase todos "Tarefa alterada"
// sem mudança real (o scheduler de 6h regravava tarefas). Esta migration:
//   1. Cria a coleção de arquivo audit_logs_archive (backup em banco), COM os
//      campos autodate created/updated declarados explicitamente — coleções
//      "base" só ganham essas colunas quando elas estão no schema, e os índices
//      referenciam `created` (versão anterior quebrou com "no such column").
//   2. Copia em LOTES os registros "Tarefa alterada" cujo snapshot não difere
//      do estado anterior (alterações nulas, old == new) para o arquivo.
//   3. Apaga do audit_logs apenas o que foi copiado — nada é perdido.
//   4. Cria os índices que faltam nas coleções mais consultadas (colunas
//      validadas no schema live: tasks.status/due_date, invoices.status/
//      due_date, documents.status/expiry_date, contracts.status/end_date,
//      users.role/contract_status, transactions).
// Idempotente: sem ruído restante, é no-op; se sobrar backlog, a rotina
// semanal (audit_retention) termina o serviço. Registros com mudança REAL
// (old != new) permanecem intactos.

migrate(
  (app) => {
    // ---------- 1. Coleção de arquivo (backup em banco) ----------
    let archiveCol
    try {
      archiveCol = app.findCollectionByNameOrId('audit_logs_archive')
    } catch (_) {
      archiveCol = new Collection({
        type: 'base',
        name: 'audit_logs_archive',
        listRule: 'id != ""',
        viewRule: 'id != ""',
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: 'original_id', type: 'text', required: true },
          { name: 'collection_name', type: 'text' },
          { name: 'record_id', type: 'text' },
          { name: 'action', type: 'text' },
          { name: 'actor_id', type: 'text' },
          { name: 'actor_name', type: 'text' },
          { name: 'origin', type: 'text' },
          { name: 'changes', type: 'json' },
          { name: 'details', type: 'text' },
          { name: 'original_created', type: 'date' },
          { name: 'purge_reason', type: 'text' },
          // Coleção "base": created/updated só existem como coluna se
          // declarados aqui (autodate) — sem isso os índices quebram.
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_audit_archive_original_id ON audit_logs_archive (original_id)',
          'CREATE INDEX idx_audit_archive_created ON audit_logs_archive (created)',
          'CREATE INDEX idx_audit_archive_collection_record ON audit_logs_archive (collection_name, record_id)',
        ],
      })
      app.save(archiveCol)
      archiveCol = app.findCollectionByNameOrId('audit_logs_archive')
    }

    // ---------- 2+3. Arquivar e remover alterações nulas em lotes ----------
    // Múltiplas rodadas com teto de tempo: o backlog histórico (~50 mil) esvazia
    // nesta execução sem travar o banco; se sobrar, a rotina semanal termina.
    const startedAt = Date.now()
    const TIME_BUDGET_MS = 12000
    const BATCH = 500
    let totalArchived = 0
    let totalKept = 0
    let totalSkipped = 0
    const keptIds = new Set() // mudança real/sem snapshot: não revarrer nas rodadas

    for (let round = 0; round < 60; round++) {
      if (Date.now() - startedAt > TIME_BUDGET_MS) break

      let candidates = []
      try {
        candidates = app.findRecordsByFilter(
          'audit_logs',
          "collection_name = 'tasks' && action = 'update'",
          '-created',
          BATCH,
          0,
        )
      } catch (err) {
        console.log('[0103] erro ao buscar candidatos:', err?.message || err)
        break
      }
      if (candidates.length === 0) break

      let roundArchived = 0

      for (let i = 0; i < candidates.length; i++) {
        const log = candidates[i]
        if (keptIds.has(log.id)) continue

        const changesRaw = log.get('changes')
        let changesObj = changesRaw
        if (typeof changesRaw === 'string') {
          try {
            changesObj = JSON.parse(changesRaw)
          } catch (_) {
            changesObj = null
          }
        }

        // Só descarta quando HÁ snapshot e NENHUM campo difere (old == new em tudo)
        if (!changesObj || typeof changesObj !== 'object' || Object.keys(changesObj).length === 0) {
          totalSkipped++
          keptIds.add(log.id)
          continue
        }

        let hasRealChange = false
        for (const field in changesObj) {
          const pair = changesObj[field]
          if (!pair || typeof pair !== 'object') {
            hasRealChange = true
            break
          }
          const norm = (v) => (v === null || v === undefined ? '' : String(v))
          const oldV = norm(pair.old)
          const newV = norm(pair.new)
          if (oldV !== newV) {
            hasRealChange = true
            break
          }
        }

        if (hasRealChange) {
          totalKept++
          keptIds.add(log.id)
          continue
        }

        // Backup: copia integral para o arquivo antes de remover
        try {
          const copy = new Record(archiveCol)
          copy.set('original_id', log.id)
          copy.set('collection_name', log.getString('collection_name'))
          copy.set('record_id', log.getString('record_id'))
          copy.set('action', log.getString('action'))
          copy.set('actor_id', log.getString('actor_id'))
          copy.set('actor_name', log.getString('actor_name'))
          copy.set('origin', log.getString('origin'))
          copy.set('changes', changesObj)
          copy.set('details', log.getString('details'))
          copy.set('original_created', log.getDateTime('created'))
          copy.set('purge_reason', 'alteracao_nula_tarefa')
          app.save(copy)
          app.delete(log)
          totalArchived++
          roundArchived++
        } catch (rowErr) {
          console.log('[0103] erro ao arquivar log ' + log.id + ':', rowErr?.message || rowErr)
          keptIds.add(log.id) // não reprocessa nesta execução
        }
      }

      if (roundArchived === 0) break // só restaram mudanças reais => concluído
    }

    console.log(
      '[0103] alterações nulas arquivadas/removidas: ' +
        totalArchived +
        ' | mantidas (mudança real): ' +
        totalKept +
        ' | sem snapshot: ' +
        totalSkipped,
    )

    // ---------- 4. Índices de desempenho ----------
    // audit_logs já tem idx_audit_created e idx_audit_collection_record (não recriar).
    const ensureIndex = (col, name, sql) => {
      const collection = app.findCollectionByNameOrId(col)
      const existing = collection.indexes || []
      if (existing.some((idx) => idx.includes(name))) return
      collection.indexes = existing.concat([sql])
      app.save(collection)
    }

    // Dashboard: (is_active || null) && paid_date vazio && type saida && account_type pj && date <= hoje
    ensureIndex(
      'transactions',
      'idx_transactions_pj_pending',
      'CREATE INDEX idx_transactions_pj_pending ON transactions (account_type, type, paid_date, date)',
    )
    ensureIndex(
      'transactions',
      'idx_transactions_active',
      'CREATE INDEX idx_transactions_active ON transactions (is_active)',
    )
    // Widgets de tarefas: status/due_date
    ensureIndex(
      'tasks',
      'idx_tasks_status_due',
      'CREATE INDEX idx_tasks_status_due ON tasks (status, due_date)',
    )
    // Faturas em aberto: status + vencimento
    ensureIndex(
      'invoices',
      'idx_invoices_status_due',
      'CREATE INDEX idx_invoices_status_due ON invoices (status, due_date)',
    )
    // Documentos a expirar: status + validade
    ensureIndex(
      'documents',
      'idx_documents_status_expiry',
      'CREATE INDEX idx_documents_status_expiry ON documents (status, expiry_date)',
    )
    // Contratos a renovar: status + fim
    ensureIndex(
      'contracts',
      'idx_contracts_status_end',
      'CREATE INDEX idx_contracts_status_end ON contracts (status, end_date)',
    )
    // Clientes (coleção users, role/contrato): MRR e contratos legados
    ensureIndex(
      'users',
      'idx_users_role_contract',
      'CREATE INDEX idx_users_role_contract ON users (role, contract_status)',
    )
  },
  (app) => {
    // Down: remove apenas os índices (o arquivo de auditoria permanece como backup)
    const dropIndex = (col, name) => {
      try {
        const collection = app.findCollectionByNameOrId(col)
        collection.indexes = (collection.indexes || []).filter((i) => !i.includes(name))
        app.save(collection)
      } catch (_) {}
    }
    dropIndex('transactions', 'idx_transactions_pj_pending')
    dropIndex('transactions', 'idx_transactions_active')
    dropIndex('tasks', 'idx_tasks_status_due')
    dropIndex('invoices', 'idx_invoices_status_due')
    dropIndex('documents', 'idx_documents_status_expiry')
    dropIndex('contracts', 'idx_contracts_status_end')
    dropIndex('users', 'idx_users_role_contract')
  },
)
