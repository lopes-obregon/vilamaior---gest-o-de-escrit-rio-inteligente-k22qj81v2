migrate(
  (app) => {
    // Buscar usuário gestor/admin existente
    let adminId = ''
    try {
      const adminUser = app.findFirstRecordByData('_pb_users_auth_', 'role', 'admin')
      adminId = adminUser.id
    } catch (_) {
      try {
        const anyUser = app.findFirstRecordByData(
          '_pb_users_auth_',
          'email',
          'felipe.vilamaior@gmail.com',
        )
        adminId = anyUser.id
      } catch (_) {}
    }

    // 1. Compromisso "Revisão de Processos Operacionais" em 03/10/2026 10:00–11:00, status agendado, com pauta no description
    try {
      const apptsCol = app.findCollectionByNameOrId('appointments')
      const existingAppts = app.findRecordsByFilter(
        'appointments',
        "title = 'Revisão de Processos Operacionais'",
        '-created',
        1,
        0,
      )
      if (existingAppts.length === 0) {
        const appt = new Record(apptsCol)
        appt.set('title', 'Revisão de Processos Operacionais')
        appt.set(
          'description',
          'Pauta da reunião: 1. Alinhamento de SLA de atendimento (48h) e análises (72h); 2. Gestão de conflitos de agenda; 3. Fluxo de renovação contratual a 30 dias; 4. Governança e LGPD no escritório.',
        )
        appt.set('start_date', '2026-10-03 10:00:00.000Z')
        appt.set('end_date', '2026-10-03 11:00:00.000Z')
        appt.set('status', 'agendado')
        if (adminId) {
          appt.set('created_by', adminId)
        }
        app.save(appt)
      }
    } catch (err) {
      console.log('Erro ao semear compromisso:', err)
    }

    // 2. Task "Implementar alerta de conflito de agenda", prazo 07/10/2026, atribuída ao gestor/admin, tags `#gestao, #agenda, #urgente`, status pendente
    try {
      const tasksCol = app.findCollectionByNameOrId('tasks')
      const existingTasks = app.findRecordsByFilter(
        'tasks',
        "title = 'Implementar alerta de conflito de agenda'",
        '-created',
        1,
        0,
      )
      if (existingTasks.length === 0) {
        // Buscar primeira coluna do kanban se disponível
        let defaultColId = ''
        try {
          const cols = app.findRecordsByFilter('task_columns', "slug = 'pendente'", 'order', 1, 0)
          if (cols.length > 0) defaultColId = cols[0].id
        } catch (_) {}

        const task = new Record(tasksCol)
        task.set('title', 'Implementar alerta de conflito de agenda')
        task.set(
          'description',
          'Configurar verificação automática de sobreposição de horários no agendamento e alertas diários in-app para a gestão.',
        )
        task.set('due_date', '2026-10-07 18:00:00.000Z')
        task.set('status', 'pendente')
        task.set('tags', '#gestao, #agenda, #urgente')
        task.set('task_type', 'geral')
        task.set('recurrence', 'nenhuma')
        if (adminId) task.set('assignee_id', adminId)
        if (defaultColId) task.set('column_id', defaultColId)
        app.save(task)
      }
    } catch (err) {
      console.log('Erro ao semear task:', err)
    }

    // 3. Artigo na KB "Plano de Ação e Melhoria Contínua de Processos Operacionais", categoria "Melhoria de Processos", tags agenda/kanban/sla/governanca/processos/melhoria_continua
    try {
      const kbCol = app.findCollectionByNameOrId('knowledge_base')
      const existingKb = app.findRecordsByFilter(
        'knowledge_base',
        "title = 'Plano de Ação e Melhoria Contínua de Processos Operacionais'",
        '-created',
        1,
        0,
      )
      if (existingKb.length === 0) {
        const kb = new Record(kbCol)
        kb.set('title', 'Plano de Ação e Melhoria Contínua de Processos Operacionais')
        kb.set('category', 'Melhoria de Processos')
        kb.set('tags', 'agenda, kanban, sla, governanca, processos, melhoria_continua')
        kb.set('last_reviewed_at', '2026-10-01 00:00:00.000Z')
        kb.set(
          'content',
          `# Plano de Ação e Melhoria Contínua de Processos Operacionais

## 1. Contexto e Objetivos Estratégicos
Este documento consolida as diretrizes operacionais de qualidade, pontualidade e governança da Vilamaior Contabilidade. Nosso objetivo é garantir previsibilidade, rigor técnico e excelência no atendimento às demandas de clientes empresariais, MEIs e produtores rurais.

---

## 2. Pilares de Gestão Operacional

### A. Agenda Inteligente e Prevenção de Conflitos
- **Pauta Obrigatória**: Nenhuma reunião é agendada sem preenchimento prévio e explícito da pauta (tópicos a discutir, entregáveis esperados e documentos necessários).
- **Detecção de Conflitos**: O sistema valida no ato do agendamento se há sobreposição horária com compromissos já confirmados e sugere faixas livres de 30 a 60 minutos.
- **Varredura Diária Matinal**: Todos os dias às 07:00, o sistema escaneia os compromissos agendados e notifica o gestor sobre conflitos imediatos.

### B. Kanban e Prazos de SLA
Para cada demanda no fluxo de tarefas, aplicam-se os seguintes SLAs rígidos:
- **Dúvidas e Atendimentos Gerais**: SLA de conclusão $\\le 48\\text{ horas}$.
- **Análises Fiscais, Contábeis e Planejamento**: SLA de conclusão $\\le 72\\text{ horas}$.
- **Monitoramento**: Relatório semanal emitido toda segunda-feira apontando eventuais tarefas fora do SLA para remanejamento prioritário.

### C. Gestão de Contratos e Renovação Preventiva
- Todo contrato ativo a vencer em $\\le 30\\text{ dias}$ gera alerta automático ao gestor e ao responsável cadastrado.
- O sistema prepara a minuta de renovação a partir do modelo institucional em \`contract_templates\`, assegurando continuidade jurídica sem interrupção de honorários.

### D. Base de Conhecimento e Governança
- Todos os artigos devem conter tags padronizadas e passar por revisão mensal registrada no campo \`last_reviewed_at\`.
- O canal de Quick-Tips oferece acesso imediato aos procedimentos contábeis e fiscais mais procurados da rotina.`,
        )
        app.save(kb)
      }
    } catch (err) {
      console.log('Erro ao semear artigo da KB:', err)
    }
  },
  (app) => {
    try {
      const appts = app.findRecordsByFilter(
        'appointments',
        "title = 'Revisão de Processos Operacionais'",
        '-created',
        10,
        0,
      )
      for (let i = 0; i < appts.length; i++) app.delete(appts[i])
    } catch (_) {}

    try {
      const tasks = app.findRecordsByFilter(
        'tasks',
        "title = 'Implementar alerta de conflito de agenda'",
        '-created',
        10,
        0,
      )
      for (let i = 0; i < tasks.length; i++) app.delete(tasks[i])
    } catch (_) {}

    try {
      const kbs = app.findRecordsByFilter(
        'knowledge_base',
        "title = 'Plano de Ação e Melhoria Contínua de Processos Operacionais'",
        '-created',
        10,
        0,
      )
      for (let i = 0; i < kbs.length; i++) app.delete(kbs[i])
    } catch (_) {}
  },
)
