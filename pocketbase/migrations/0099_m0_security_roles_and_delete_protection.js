migrate(
  (app) => {
    // 1. Atualizar select values da coleção users para incluir novos papéis M0:
    // admin (Proprietário - Felipe), desenvolvedor (Renan), ovila_marketing, ovila_operacional,
    // mais os legados: contador, assistente, staff, employee, viewer, client
    const usersCol = app.findCollectionByNameOrId('users')
    const roleField = usersCol.fields.getByName('role')
    if (roleField) {
      roleField.values = [
        'admin',
        'desenvolvedor',
        'ovila_marketing',
        'ovila_operacional',
        'contador',
        'assistente',
        'staff',
        'employee',
        'viewer',
        'client',
      ]
    }

    // Regras em users:
    // list / view: equipe pode listar/ver (exceto ovila_marketing não pode listar clientes normais)
    // Para simplificar e garantir segurança:
    usersCol.listRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee' || @request.auth.role = 'viewer' || id = @request.auth.id)"
    usersCol.viewRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee' || @request.auth.role = 'viewer' || id = @request.auth.id)"
    usersCol.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
    usersCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || ((@request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee') && role != 'admin') || id = @request.auth.id)"
    // Exclusão estritamente restrita ao Proprietário (admin)
    usersCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    app.save(usersCol)

    // 2. Garantir regra de delete em TODAS as coleções do sistema restrita a admin
    const collectionsToRestrictDelete = [
      'transactions',
      'invoices',
      'contracts',
      'documents',
      'tasks',
      'appointments',
      'categories',
      'services',
      'contract_services',
      'contract_templates',
      'client_groups',
      'group_members',
      'teams',
      'team_members',
      'office_settings',
      'saved_filters',
      'integrations',
      'fiscal_documents',
      'whatsapp_messages',
      'whatsapp_config',
      'knowledge_base',
      'notifications',
      'learning_sources',
      'google_calendar_config',
      'ai_action_queue',
      'ai_usage_logs',
      'task_columns',
    ]

    for (let i = 0; i < collectionsToRestrictDelete.length; i++) {
      try {
        const col = app.findCollectionByNameOrId(collectionsToRestrictDelete[i])
        col.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
        app.save(col)
      } catch (e) {
        console.warn(
          'Coleção não encontrada ao aplicar deleteRule:',
          collectionsToRestrictDelete[i],
          e,
        )
      }
    }

    // 3. Regras em transactions: apenas admin e perfis financeiros (contador, assistente, staff) podem ver/editar.
    // ovila_marketing, ovila_operacional e desenvolvedor NÃO devem ter listRule em transactions
    try {
      const transCol = app.findCollectionByNameOrId('transactions')
      transCol.listRule =
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
      transCol.viewRule =
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
      transCol.createRule =
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
      transCol.updateRule =
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
      transCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
      app.save(transCol)
    } catch (_) {}

    // 4. Regras em invoices: ovila_marketing, ovila_operacional e desenvolvedor NÃO têm acesso a financeiro
    try {
      const invCol = app.findCollectionByNameOrId('invoices')
      invCol.listRule =
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee' || (@request.auth.role = 'client' && client_id = @request.auth.id))"
      invCol.viewRule =
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee' || (@request.auth.role = 'client' && client_id = @request.auth.id))"
      invCol.createRule =
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
      invCol.updateRule =
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
      invCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
      app.save(invCol)
    } catch (_) {}

    // 5. Regras em integrations e office_settings: apenas admin e desenvolvedor (marketing/operacional SEM acesso)
    try {
      const intCol = app.findCollectionByNameOrId('integrations')
      intCol.listRule =
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor')"
      intCol.viewRule =
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor')"
      intCol.createRule =
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor')"
      intCol.updateRule =
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor')"
      intCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
      app.save(intCol)
    } catch (_) {}

    // 6. Atualizar Renan para o papel 'desenvolvedor' e assegurar Felipe como 'admin'
    try {
      const renan = app.findFirstRecordByData('users', 'email', 'renanobreon@gmail.com')
      if (renan) {
        renan.set('role', 'desenvolvedor')
        app.save(renan)
      }
    } catch (e) {
      console.warn('Usuário renan não encontrado:', e)
    }

    try {
      const felipe = app.findFirstRecordByData('users', 'email', 'felipe.vilamaior@gmail.com')
      if (felipe) {
        felipe.set('role', 'admin')
        app.save(felipe)
      }
    } catch (e) {
      console.warn('Usuário felipe não encontrado:', e)
    }

    // 7. Criar ou garantir usuários de demonstração dos perfis de agente se não existirem
    try {
      app.findFirstRecordByData('users', 'email', 'marketing@vilamaior.com.br')
    } catch (_) {
      try {
        const mktRecord = new Record(usersCol)
        mktRecord.setEmail('marketing@vilamaior.com.br')
        mktRecord.setPassword('VilaMarketing@2026')
        mktRecord.setVerified(true)
        mktRecord.set('name', 'Ô Vila Marketing')
        mktRecord.set('role', 'ovila_marketing')
        mktRecord.set('is_active', true)
        app.save(mktRecord)
      } catch (errMkt) {
        console.warn('Erro ao criar usuário marketing:', errMkt)
      }
    }

    try {
      app.findFirstRecordByData('users', 'email', 'operacional@vilamaior.com.br')
    } catch (_) {
      try {
        const opRecord = new Record(usersCol)
        opRecord.setEmail('operacional@vilamaior.com.br')
        opRecord.setPassword('VilaOperacional@2026')
        opRecord.setVerified(true)
        opRecord.set('name', 'Ô Vila Operacional')
        opRecord.set('role', 'ovila_operacional')
        opRecord.set('is_active', true)
        app.save(opRecord)
      } catch (errOp) {
        console.warn('Erro ao criar usuário operacional:', errOp)
      }
    }
  },
  (app) => {
    // Reverter
    try {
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
      app.save(usersCol)
    } catch (_) {}
  },
)
