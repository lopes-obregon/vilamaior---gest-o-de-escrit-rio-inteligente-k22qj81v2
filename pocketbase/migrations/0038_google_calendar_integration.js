/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Adicionar campos em appointments para rastreamento de Google Calendar
    const appointmentsCol = app.findCollectionByNameOrId('appointments')
    if (!appointmentsCol.fields.getByName('google_event_id')) {
      appointmentsCol.fields.add(
        new TextField({
          name: 'google_event_id',
          required: false,
        }),
      )
    }
    if (!appointmentsCol.fields.getByName('google_synced_at')) {
      appointmentsCol.fields.add(
        new TextField({
          name: 'google_synced_at',
          required: false,
        }),
      )
    }
    if (!appointmentsCol.fields.getByName('google_html_link')) {
      appointmentsCol.fields.add(
        new TextField({
          name: 'google_html_link',
          required: false,
        }),
      )
    }
    appointmentsCol.addIndex('idx_appointments_google_event_id', false, 'google_event_id', '')
    app.save(appointmentsCol)

    // 2. Criar coleção google_calendar_config (apenas admin/gestor)
    if (!app.hasTable('google_calendar_config')) {
      const configCol = new Collection({
        name: 'google_calendar_config',
        type: 'base',
        listRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        viewRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        createRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        updateRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        fields: [
          { name: 'client_id', type: 'text', required: false },
          { name: 'client_secret', type: 'text', required: false },
          { name: 'access_token', type: 'text', required: false },
          { name: 'refresh_token', type: 'text', required: false },
          { name: 'expiry_date', type: 'text', required: false },
          { name: 'connected_email', type: 'text', required: false },
          { name: 'calendar_id', type: 'text', required: false },
          { name: 'sync_token', type: 'text', required: false },
          {
            name: 'status',
            type: 'select',
            values: ['desconectado', 'conectado', 'expirado', 'erro'],
            maxSelect: 1,
            required: false,
          },
          { name: 'last_sync', type: 'text', required: false },
          { name: 'last_error', type: 'text', required: false },
          { name: 'auto_sync', type: 'bool', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
      })
      app.save(configCol)
    }

    // 3. Criar coleção google_calendar_sync_logs para auditoria na tela
    if (!app.hasTable('google_calendar_sync_logs')) {
      const logsCol = new Collection({
        name: 'google_calendar_sync_logs',
        type: 'base',
        listRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        viewRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        createRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        updateRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        fields: [
          {
            name: 'direction',
            type: 'select',
            values: ['inbound', 'outbound', 'bidirectional'],
            maxSelect: 1,
            required: false,
          },
          {
            name: 'status',
            type: 'select',
            values: ['sucesso', 'erro', 'aviso'],
            maxSelect: 1,
            required: false,
          },
          { name: 'events_pushed', type: 'number', required: false },
          { name: 'events_pulled', type: 'number', required: false },
          { name: 'details', type: 'text', required: false },
          { name: 'error_message', type: 'text', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_google_sync_logs_created ON google_calendar_sync_logs (created DESC)',
        ],
      })
      app.save(logsCol)
    }
  },
  (app) => {
    try {
      const logsCol = app.findCollectionByNameOrId('google_calendar_sync_logs')
      app.delete(logsCol)
    } catch (_) {}

    try {
      const configCol = app.findCollectionByNameOrId('google_calendar_config')
      app.delete(configCol)
    } catch (_) {}

    try {
      const appointmentsCol = app.findCollectionByNameOrId('appointments')
      appointmentsCol.removeIndex('idx_appointments_google_event_id')
      if (appointmentsCol.fields.getByName('google_event_id')) {
        appointmentsCol.fields.removeByName('google_event_id')
      }
      if (appointmentsCol.fields.getByName('google_synced_at')) {
        appointmentsCol.fields.removeByName('google_synced_at')
      }
      if (appointmentsCol.fields.getByName('google_html_link')) {
        appointmentsCol.fields.removeByName('google_html_link')
      }
      app.save(appointmentsCol)
    } catch (_) {}
  },
)
