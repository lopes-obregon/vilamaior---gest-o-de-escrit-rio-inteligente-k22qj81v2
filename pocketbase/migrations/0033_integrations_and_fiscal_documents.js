migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('users')

    // 1. Coleção integrations
    const integrations = new Collection({
      name: 'integrations',
      type: 'base',
      listRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
      viewRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
      createRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
      updateRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
      deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
      fields: [
        { name: 'service', type: 'text', required: true },
        { name: 'enabled', type: 'bool' },
        { name: 'base_url', type: 'text' },
        { name: 'api_key', type: 'text' },
        { name: 'api_secret', type: 'text' },
        { name: 'certificate_filename', type: 'text' },
        { name: 'config', type: 'json' },
        { name: 'last_sync', type: 'text' },
        {
          name: 'status',
          type: 'select',
          values: ['desconectado', 'conectado', 'erro'],
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_integrations_service ON integrations (service)'],
    })
    app.save(integrations)

    const savedIntegrations = app.findCollectionByNameOrId('integrations')

    // 2. Coleção fiscal_documents
    const fiscalDocs = new Collection({
      name: 'fiscal_documents',
      type: 'base',
      listRule:
        "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)",
      viewRule:
        "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)",
      createRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
      updateRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
      deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
      fields: [
        {
          name: 'client_id',
          type: 'relation',
          collectionId: usersCol.id,
          maxSelect: 1,
          required: true,
        },
        {
          name: 'type',
          type: 'select',
          values: ['NF-e', 'NFS-e'],
          maxSelect: 1,
          required: true,
        },
        { name: 'number', type: 'text' },
        { name: 'value', type: 'number' },
        { name: 'issue_date', type: 'text' },
        {
          name: 'status',
          type: 'select',
          values: ['pendente_envio', 'processando', 'autorizada', 'cancelada', 'rejeitada'],
          maxSelect: 1,
          required: true,
        },
        { name: 'xml_url', type: 'text' },
        {
          name: 'integration_id',
          type: 'relation',
          collectionId: savedIntegrations.id,
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_fiscal_client ON fiscal_documents (client_id, status)'],
    })
    app.save(fiscalDocs)
  },
  (app) => {
    try {
      const fiscalDocs = app.findCollectionByNameOrId('fiscal_documents')
      if (fiscalDocs) app.delete(fiscalDocs)
    } catch (_) {}

    try {
      const integrations = app.findCollectionByNameOrId('integrations')
      if (integrations) app.delete(integrations)
    } catch (_) {}
  },
)
