migrate(
  (app) => {
    // 1. Atualizar select values da coleção users para incluir novos papéis:
    // admin, contador, assistente, staff, employee, viewer, client
    const usersCol = app.findCollectionByNameOrId('users')
    const roleField = usersCol.fields.getByName('role')
    if (roleField) {
      roleField.values = [
        'admin',
        'contador',
        'assistente',
        'staff',
        'employee',
        'viewer',
        'client',
      ]
    }

    // Regras de acesso em users:
    // - admin: acesso pleno
    // - contador, assistente, staff, employee: list, view, create, update (não deleta nem edita admin)
    // - viewer: list, view
    // - client: apenas o próprio registro (id = @request.auth.id)
    usersCol.listRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee' || @request.auth.role = 'viewer' || id = @request.auth.id)"
    usersCol.viewRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee' || @request.auth.role = 'viewer' || id = @request.auth.id)"
    usersCol.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    usersCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || ((@request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee') && role != 'admin') || id = @request.auth.id)"
    usersCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    app.save(usersCol)

    // 2. Regras de acesso em contracts:
    // - cliente: apenas seus contratos (client_id = @request.auth.id)
    // - equipe (admin, contador, assistente, staff, employee): todos
    const contractsCol = app.findCollectionByNameOrId('contracts')
    contractsCol.listRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    contractsCol.viewRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    contractsCol.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    contractsCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    contractsCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    app.save(contractsCol)

    // 3. Regras de acesso em invoices:
    // - cliente: apenas suas faturas (client_id = @request.auth.id)
    const invoicesCol = app.findCollectionByNameOrId('invoices')
    invoicesCol.listRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    invoicesCol.viewRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    invoicesCol.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    invoicesCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    invoicesCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    app.save(invoicesCol)

    // 4. Regras de acesso em documents:
    // - cliente: apenas seus documentos (client_id = @request.auth.id)
    const documentsCol = app.findCollectionByNameOrId('documents')
    documentsCol.listRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    documentsCol.viewRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
    documentsCol.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee' || client_id = @request.auth.id)"
    documentsCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    documentsCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    app.save(documentsCol)

    // 5. Regras de acesso em tasks:
    const tasksCol = app.findCollectionByNameOrId('tasks')
    tasksCol.listRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || assignee_id = @request.auth.id || client_id = @request.auth.id)"
    tasksCol.viewRule =
      "@request.auth.id != '' && (@request.auth.role != 'client' || assignee_id = @request.auth.id || client_id = @request.auth.id)"
    tasksCol.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    tasksCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    tasksCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    app.save(tasksCol)
  },
  (app) => {
    // Reverter para valores anteriores
    try {
      const usersCol = app.findCollectionByNameOrId('users')
      const roleField = usersCol.fields.getByName('role')
      if (roleField) {
        roleField.values = ['admin', 'staff', 'viewer', 'employee', 'client']
      }
      app.save(usersCol)
    } catch (_) {}
  },
)
