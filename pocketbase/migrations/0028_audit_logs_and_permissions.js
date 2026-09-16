migrate(
  (app) => {
    // 1. Clean tax_id on users (normalize and ensure uniqueness if duplicates exist)
    app
      .db()
      .newQuery(`
    UPDATE users 
    SET tax_id = REPLACE(REPLACE(REPLACE(REPLACE(tax_id, '.', ''), '-', ''), '/', ''), ' ', '')
    WHERE tax_id IS NOT NULL AND tax_id != ''
  `)
      .execute()

    // Remove any duplicate tax_id by setting duplicates to empty string (keeping oldest record)
    app
      .db()
      .newQuery(`
    UPDATE users
    SET tax_id = ''
    WHERE id NOT IN (
      SELECT MIN(id) FROM users WHERE tax_id IS NOT NULL AND tax_id != '' GROUP BY tax_id
    ) AND tax_id IS NOT NULL AND tax_id != ''
  `)
      .execute()

    // 2. Add UNIQUE index on tax_id for users where tax_id is not empty
    const usersCol = app.findCollectionByNameOrId('users')
    // Update select values for role to include admin, staff, viewer, employee, client
    const roleField = usersCol.fields.getByName('role')
    if (roleField) {
      roleField.values = ['admin', 'staff', 'viewer', 'employee', 'client']
    }

    // Update users API rules:
    // admin: full access
    // staff/employee: list, view, create, update
    // viewer: list, view (no write/create/delete)
    // client: self-access
    usersCol.listRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'staff' || @request.auth.role = 'employee' || @request.auth.role = 'viewer' || id = @request.auth.id)"
    usersCol.viewRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'staff' || @request.auth.role = 'employee' || @request.auth.role = 'viewer' || id = @request.auth.id)"
    usersCol.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    usersCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || ((@request.auth.role = 'staff' || @request.auth.role = 'employee') && role != 'admin') || id = @request.auth.id)"
    usersCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"

    usersCol.addIndex('idx_users_tax_id_unique', true, 'tax_id', "tax_id != ''")
    app.save(usersCol)

    // 3. Update collection API rules for contracts, documents, tasks, appointments
    // Viewer can only list/view. Staff and Admin can create/update. Only Admin can delete.
    const contractsCol = app.findCollectionByNameOrId('contracts')
    contractsCol.listRule = "@request.auth.id != ''"
    contractsCol.viewRule = "@request.auth.id != ''"
    contractsCol.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    contractsCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    contractsCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    app.save(contractsCol)

    const documentsCol = app.findCollectionByNameOrId('documents')
    documentsCol.listRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    documentsCol.viewRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    documentsCol.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'staff' || @request.auth.role = 'employee' || client_id = @request.auth.id)"
    documentsCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    documentsCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    app.save(documentsCol)

    const tasksCol = app.findCollectionByNameOrId('tasks')
    tasksCol.listRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || assignee_id = @request.auth.id)"
    tasksCol.viewRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || assignee_id = @request.auth.id)"
    tasksCol.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    tasksCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    tasksCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    app.save(tasksCol)

    const appointmentsCol = app.findCollectionByNameOrId('appointments')
    appointmentsCol.listRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    appointmentsCol.viewRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    appointmentsCol.createRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    appointmentsCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    appointmentsCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    app.save(appointmentsCol)

    // 4. Create audit_logs collection
    // (collection, record_id, action, actor_id, timestamp, changes)
    const auditLogs = new Collection({
      name: 'audit_logs',
      type: 'base',
      listRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
      viewRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'staff' || @request.auth.role = 'employee')",
      createRule: "@request.auth.id != ''", // Hooks and system can create
      updateRule: null, // Immutable audit logs
      deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
      fields: [
        { name: 'collection_name', type: 'text', required: true },
        { name: 'record_id', type: 'text', required: true },
        {
          name: 'action',
          type: 'select',
          required: true,
          values: ['create', 'update', 'delete', 'system_alert'],
        },
        { name: 'actor_id', type: 'text', required: false },
        { name: 'actor_name', type: 'text', required: false },
        { name: 'changes', type: 'json', required: false },
        { name: 'details', type: 'text', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_audit_collection_record ON audit_logs (collection_name, record_id)',
        'CREATE INDEX idx_audit_created ON audit_logs (created)',
        'CREATE INDEX idx_audit_actor ON audit_logs (actor_id)',
      ],
    })
    app.save(auditLogs)
  },
  (app) => {
    try {
      const auditLogs = app.findCollectionByNameOrId('audit_logs')
      app.delete(auditLogs)
    } catch (_) {}

    try {
      const usersCol = app.findCollectionByNameOrId('users')
      usersCol.removeIndex('idx_users_tax_id_unique')
      app.save(usersCol)
    } catch (_) {}
  },
)
