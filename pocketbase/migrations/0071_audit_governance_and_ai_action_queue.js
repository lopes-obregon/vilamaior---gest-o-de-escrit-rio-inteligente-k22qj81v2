migrate(
  (app) => {
    // 1. Ampliar audit_logs: adicionar campo origin (web | app | ai_agent | api | webhook | system)
    const auditCol = app.findCollectionByNameOrId('audit_logs')
    if (!auditCol.fields.getByName('origin')) {
      auditCol.fields.add(
        new SelectField({
          name: 'origin',
          values: ['web', 'app', 'ai_agent', 'api', 'webhook', 'system'],
          maxSelect: 1,
        }),
      )
      app.save(auditCol)
    }

    // 2. Criar coleção ai_usage_logs (registros de todas as invocações de IA)
    // Campos: agent_slug, user_id, client_id, action_type, accessed_data, input_summary, output_summary, tokens_estimate, execution_time_ms
    if (!app.hasTable('ai_usage_logs')) {
      const aiUsageCol = new Collection({
        name: 'ai_usage_logs',
        type: 'base',
        listRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
        viewRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        fields: [
          { name: 'agent_slug', type: 'text', required: true },
          { name: 'user_id', type: 'relation', collectionId: '_pb_users_auth_', maxSelect: 1 },
          { name: 'client_id', type: 'relation', collectionId: '_pb_users_auth_', maxSelect: 1 },
          {
            name: 'action_type',
            type: 'select',
            required: true,
            values: [
              'whatsapp_auto_reply',
              'chat_direct',
              'conversation_summary',
              'pending_checklist',
              'response_draft',
              'critical_action_proposed',
              'document_analysis',
            ],
            maxSelect: 1,
          },
          { name: 'accessed_data', type: 'json' },
          { name: 'input_summary', type: 'text' },
          { name: 'output_summary', type: 'text' },
          {
            name: 'status',
            type: 'select',
            values: ['success', 'error', 'refused_lgpd'],
            maxSelect: 1,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_ai_usage_agent ON ai_usage_logs (agent_slug)',
          'CREATE INDEX idx_ai_usage_user ON ai_usage_logs (user_id)',
          'CREATE INDEX idx_ai_usage_client ON ai_usage_logs (client_id)',
          'CREATE INDEX idx_ai_usage_action ON ai_usage_logs (action_type)',
          'CREATE INDEX idx_ai_usage_created ON ai_usage_logs (created DESC)',
        ],
      })
      app.save(aiUsageCol)
    }

    // 3. Criar coleção ai_action_queue (Fila de Validação Humana / Ações Propostas pela IA)
    // Princípio: IA sugere, humano aprova! Atos críticos nunca são executados automaticamente.
    if (!app.hasTable('ai_action_queue')) {
      const aiActionCol = new Collection({
        name: 'ai_action_queue',
        type: 'base',
        listRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
        viewRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
        createRule: "@request.auth.id != ''",
        updateRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
        deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        fields: [
          {
            name: 'action_type',
            type: 'select',
            required: true,
            values: [
              'lancamento_contabil',
              'envio_obrigacao_fiscal',
              'orientacao_tributaria',
              'cobranca_financeira',
              'emissao_guia',
              'alteracao_contrato',
              'outro_ato_critico',
            ],
            maxSelect: 1,
          },
          { name: 'title', type: 'text', required: true },
          { name: 'client_id', type: 'relation', collectionId: '_pb_users_auth_', maxSelect: 1 },
          {
            name: 'whatsapp_message_id',
            type: 'relation',
            collectionId: app.findCollectionByNameOrId('whatsapp_messages').id,
            maxSelect: 1,
          },
          { name: 'context_summary', type: 'text' },
          { name: 'proposed_payload', type: 'json' },
          {
            name: 'status',
            type: 'select',
            required: true,
            values: ['pending_review', 'approved', 'rejected', 'executed_manual'],
            maxSelect: 1,
          },
          { name: 'reviewed_by', type: 'relation', collectionId: '_pb_users_auth_', maxSelect: 1 },
          { name: 'reviewed_at', type: 'date' },
          { name: 'review_notes', type: 'text' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_ai_action_status ON ai_action_queue (status)',
          'CREATE INDEX idx_ai_action_client ON ai_action_queue (client_id)',
          'CREATE INDEX idx_ai_action_created ON ai_action_queue (created DESC)',
        ],
      })
      app.save(aiActionCol)
    }
  },
  (app) => {
    try {
      const aiAction = app.findCollectionByNameOrId('ai_action_queue')
      app.delete(aiAction)
    } catch (_) {}
    try {
      const aiUsage = app.findCollectionByNameOrId('ai_usage_logs')
      app.delete(aiUsage)
    } catch (_) {}
    try {
      const auditCol = app.findCollectionByNameOrId('audit_logs')
      auditCol.fields.removeByName('origin')
      app.save(auditCol)
    } catch (_) {}
  },
)
