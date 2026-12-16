// ⛔ INTERRUPTOR DE E-MAILS AUTOMÁTICOS A CLIENTES (decisão do escritório,
// 03/12/2026): enquanto o sistema não estiver em pleno funcionamento, NENHUM
// e-mail automático sai para clientes (renovação de contrato, documento
// vencendo). A flag AUTO_EMAIL_CLIENTS_DISABLED é declarada no INÍCIO do
// callback do cron abaixo — troque para false para religar.
// Manter sincronizada com a mesma flag em daily_notifications_cron.js.
// Tarefas e notificações internas do painel continuam sendo criadas.
// Envios manuais das telas (Asaas Cobrar/Enviar) não passam por aqui.

// Checks:
// 1. Contratos próximos de vencer (dentro de 30 dias)
// 2. Documentos próximos de expirar (dentro de 15 dias)
// 3. Faturas / pagamentos pendentes
// Creates/updates tasks in 'tasks' collection, avoiding duplicate open tasks.
// Default owner: first active admin user
// Antecedência mínima de 7 dias para due_date.
// Writes audit log for "system/scheduler".
// Sends HTML email alerts if SMTP is configured.

cronAdd('scheduler_six_hours_check', '0 */6 * * *', () => {
  // ⛔ INTERRUPTOR ÚNICO — e-mails automáticos a clientes suspensos.
  // true = suspende TODO e-mail automático destinado a CLIENTES neste cron.
  // Declarado DENTRO do callback (JSVM: pool de VM separado não enxerga
  // declarações top-level dentro de callbacks).
  const AUTO_EMAIL_CLIENTS_DISABLED = true

  const now = new Date()

  // Fuso do escritório: America/Campo_Grande (UTC-4). "Hoje" é o dia LOCAL,
  // não o dia UTC (que troca às 20h locais e deslocava vencidas/futuras).
  const localDateStr = (d) => {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Campo_Grande',
      }).format(d)
    } catch (_) {
      return d.toISOString().slice(0, 10)
    }
  }
  const todayStr = localDateStr(now)

  // 1. Find default admin user for task owner
  let defaultAdminId = ''
  try {
    const admins = $app.findRecordsByFilter('users', "role = 'admin'", 'created', 1, 0)
    if (admins.length > 0) {
      defaultAdminId = admins[0].id
    } else {
      const allStaff = $app.findRecordsByFilter(
        'users',
        "role = 'staff' || role = 'employee'",
        'created',
        1,
        0,
      )
      if (allStaff.length > 0) defaultAdminId = allStaff[0].id
    }
  } catch (err) {
    console.log('Error finding default admin:', err)
  }

  // 2. Find default 'pendente' column for tasks
  let pendenteColId = ''
  try {
    const pendCol = $app.findFirstRecordByData('task_columns', 'slug', 'pendente')
    if (pendCol) pendenteColId = pendCol.id
  } catch (_) {
    try {
      const cols = $app.findRecordsByFilter('task_columns', '', 'order', 1, 0)
      if (cols.length > 0) pendenteColId = cols[0].id
    } catch (_) {}
  }

  // Helper calculation for due date with at least 7 days in advance
  const calcDueDate = (targetDateStr) => {
    const minDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    if (!targetDateStr) {
      return localDateStr(minDate)
    }
    const target = new Date(targetDateStr)
    if (isNaN(target.getTime()) || target < minDate) {
      return localDateStr(minDate)
    }
    return String(targetDateStr).slice(0, 10)
  }

  // Helper to send email template
  const sendEmailAlert = (toEmail, toName, subject, title, bodyContent) => {
    if (!toEmail) return
    try {
      const htmlBody = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
            .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
            .header { background: #1e3a8a; color: #ffffff; padding: 24px; text-align: center; }
            .header h1 { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.025em; }
            .subtitle { color: #93c5fd; font-size: 13px; margin-top: 4px; }
            .content { padding: 24px; line-height: 1.6; }
            .card { background: #f1f5f9; border-left: 4px solid #2563eb; padding: 16px; border-radius: 6px; margin: 16px 0; font-size: 14px; }
            .footer { padding: 20px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; background: #fafafa; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Vilamaior Organização Contábil</h1>
              <div class="subtitle">Notificação de Alerta do Sistema</div>
            </div>
            <div class="content">
              <p>Olá, <strong>${toName || 'Colaborador'}</strong>,</p>
              <div class="card">
                <strong>${title}</strong>
                <p style="margin: 8px 0 0 0;">${bodyContent}</p>
              </div>
              <p style="font-size: 13px; color: #475569;">Esta tarefa foi registrada automaticamente no painel de tarefas com prazo prioritário. Acesse o sistema para acompanhar e concluir.</p>
            </div>
            <div class="footer">
              Vilamaior Assessoria Contábil LTDA &bull; Gestão Contábil Inteligente
            </div>
          </div>
        </body>
        </html>
      `

      const senderEmail =
        $app.settings()?.meta?.senderAddress || 'notificacoes@vilamaiorcontabilidade.com.br'
      const senderName = $app.settings()?.meta?.senderName || 'Vilamaior Contabilidade'

      const msg = new MailerMessage({
        from: { address: senderEmail, name: senderName },
        to: [{ address: toEmail }],
        subject: subject,
        html: htmlBody,
      })
      $app.newMailClient().send(msg)
    } catch (mailErr) {
      // SMTP might not be configured, ignore failure silently
      console.log(
        'Notice: Email sending skipped or failed (SMTP check):',
        mailErr?.message || mailErr,
      )
    }
  }

  let tasksCreatedOrUpdated = 0

  // ========================================================
  // CHECK 1: CONTRATOS PRÓXIMOS DE VENCER (nos próximos 30 dias)
  // ========================================================
  try {
    const limitDate = localDateStr(new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000))
    const expiringContracts = $app.findRecordsByFilter(
      'contracts',
      `status = 'ativo' && end_date != '' && end_date <= {:limitDate} && end_date >= {:todayStr}`,
      'end_date',
      100,
      0,
      { limitDate, todayStr },
    )

    for (let i = 0; i < expiringContracts.length; i++) {
      const contract = expiringContracts[i]
      const clientId = contract.getString('client_id')
      let clientName = 'Cliente'
      let clientEmail = ''

      if (clientId) {
        try {
          const clientRec = $app.findRecordById('users', clientId)
          clientName = clientRec.getString('name') || 'Cliente'
          clientEmail = clientRec.getString('email') || ''
        } catch (_) {}
      }

      const taskTitle = `Renovação de Contrato: ${contract.getString('title') || clientName}`
      const taskDueDate = calcDueDate(contract.getString('end_date'))

      // Check if open task already exists for this contract trigger
      const existing = $app.findRecordsByFilter(
        'tasks',
        `title ~ {:titleSearch} && status != 'concluido'`,
        '-created',
        1,
        0,
        { titleSearch: contract.getString('title') || clientName },
      )

      if (existing.length > 0) {
        // Update existing task — grava SOMENTE se algo mudou de fato
        // (evita regenerar "Tarefa alterada" na auditoria a cada 6h sem mudança real)
        const t = existing[0]
        const newDesc = `Contrato vence em ${contract.getString('end_date')}. Atualizado automaticamente pelo agendador.`
        const dueChanged = t.getString('due_date') !== taskDueDate
        const descChanged = t.getString('description') !== newDesc
        if (dueChanged) t.set('due_date', taskDueDate)
        if (descChanged) t.set('description', newDesc)
        if (dueChanged || descChanged) {
          $app.save(t)
          tasksCreatedOrUpdated++
        }
      } else {
        // Create new task
        const tasksCol = $app.findCollectionByNameOrId('tasks')
        const t = new Record(tasksCol)
        t.set('title', taskTitle)
        t.set(
          'description',
          `O contrato "${contract.getString('title') || clientName}" está próximo do vencimento (${contract.getString('end_date')}). Providencie termo aditivo ou renovação.`,
        )
        t.set('assignee_id', defaultAdminId)
        if (clientId) t.set('client_id', clientId)
        if (pendenteColId) t.set('column_id', pendenteColId)
        t.set('status', 'pendente')
        t.set('recurrence', 'nenhuma')
        t.set('task_type', 'contrato_vencimento')
        t.set('due_date', taskDueDate)
        $app.save(t)
        tasksCreatedOrUpdated++

        // ⛔ E-mail de renovação vai ao E-MAIL DO CLIENTE — suspenso pela flag.
        // A tarefa interna acima continua sendo criada normalmente.
        if (
          !AUTO_EMAIL_CLIENTS_DISABLED &&
          clientEmail &&
          !clientEmail.includes('@placeholder.com')
        ) {
          sendEmailAlert(
            clientEmail,
            clientName,
            `Aviso de Renovação Contratual — Vilamaior Contabilidade`,
            `Contrato Próximo do Término`,
            `Seu contrato com nossa assessoria contábil está programado para vencer em <strong>${contract.getString('end_date')}</strong>. Nossa equipe entrará em contato para formalizar a renovação sem interrupção dos serviços.`,
          )
        }
      }
    }
  } catch (err) {
    console.log('Error checking expiring contracts:', err)
  }

  // ========================================================
  // CHECK 2: DOCUMENTOS PRÓXIMOS DE EXPIRAR (nos próximos 15 dias)
  // ========================================================
  try {
    const limitDocs = localDateStr(new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000))
    const expiringDocs = $app.findRecordsByFilter(
      'documents',
      `status = 'ativo' && expiry_date != '' && expiry_date <= {:limitDocs} && expiry_date >= {:todayStr}`,
      'expiry_date',
      100,
      0,
      { limitDocs, todayStr },
    )

    for (let i = 0; i < expiringDocs.length; i++) {
      const doc = expiringDocs[i]
      const clientId = doc.getString('client_id')
      let clientName = 'Cliente'
      let clientEmail = ''

      if (clientId) {
        try {
          const clientRec = $app.findRecordById('users', clientId)
          clientName = clientRec.getString('name') || 'Cliente'
          clientEmail = clientRec.getString('email') || ''
        } catch (_) {}
      }

      const docName = doc.getString('name')
      const taskTitle = `Documento Expirando: ${docName}`
      const taskDueDate = calcDueDate(doc.getString('expiry_date'))

      const existing = $app.findRecordsByFilter(
        'tasks',
        `title ~ {:titleSearch} && status != 'concluido'`,
        '-created',
        1,
        0,
        { titleSearch: docName },
      )

      if (existing.length > 0) {
        // Update existing task — grava SOMENTE se algo mudou de fato
        const t = existing[0]
        const newDesc = `Documento "${docName}" expira em ${doc.getString('expiry_date')}. Atualizado automaticamente.`
        const dueChanged = t.getString('due_date') !== taskDueDate
        const descChanged = t.getString('description') !== newDesc
        if (dueChanged) t.set('due_date', taskDueDate)
        if (descChanged) t.set('description', newDesc)
        if (dueChanged || descChanged) {
          $app.save(t)
          tasksCreatedOrUpdated++
        }
      } else {
        const tasksCol = $app.findCollectionByNameOrId('tasks')
        const t = new Record(tasksCol)
        t.set('title', taskTitle)
        t.set(
          'description',
          `O documento "${docName}" (Cliente: ${clientName}) vencerá em ${doc.getString('expiry_date')}. Necessário solicitar atualização ou nova via.`,
        )
        t.set('assignee_id', defaultAdminId)
        if (clientId) t.set('client_id', clientId)
        if (pendenteColId) t.set('column_id', pendenteColId)
        t.set('status', 'pendente')
        t.set('recurrence', 'nenhuma')
        t.set('task_type', 'documento_vencimento')
        t.set('due_date', taskDueDate)
        $app.save(t)
        tasksCreatedOrUpdated++

        // Create notification
        try {
          const notif = new Record($app.findCollectionByNameOrId('notifications'))
          const targetUser = clientId || defaultAdminId
          if (targetUser) {
            notif.set('user_id', targetUser)
            notif.set(
              'message',
              `O documento '${docName}' vence em ${doc.getString('expiry_date')}.`,
            )
            notif.set('type', 'document_expiry')
            notif.set('read', false)
            $app.save(notif)
          }
        } catch (_) {}

        // ⛔ E-mail de documento vai ao E-MAIL DO CLIENTE — suspenso pela flag.
        // A tarefa e a notificação interna acima continuam sendo criadas.
        if (
          !AUTO_EMAIL_CLIENTS_DISABLED &&
          clientEmail &&
          !clientEmail.includes('@placeholder.com')
        ) {
          sendEmailAlert(
            clientEmail,
            clientName,
            `Documento Próximo do Vencimento — Vilamaior Contabilidade`,
            `Atualização de Documento Necessária`,
            `O documento <strong>${docName}</strong> está com vencimento previsto para <strong>${doc.getString('expiry_date')}</strong>. Por favor, providencie a nova via atualizada para mantermos suas obrigações fiscais e cadastrais regulares.`,
          )
        }
      }
    }
  } catch (err) {
    console.log('Error checking expiring documents:', err)
  }

  // ========================================================
  // CHECK 3: FATURAS / COBRANÇAS EM ATRASO (N3 + P3)
  // Regra única: tarefa de cobrança só nasce APÓS o vencimento da fatura.
  // SLA contado do VENCIMENTO da fatura (+3 dias / 72h a partir do vencimento).
  // ========================================================
  try {
    const overdueInvoices = $app.findRecordsByFilter(
      'invoices',
      `(status = 'pendente' || status = 'em_atraso') && due_date != '' && due_date < {:todayStr}`,
      'due_date',
      100,
      0,
      { todayStr },
    )

    for (let i = 0; i < overdueInvoices.length; i++) {
      const inv = overdueInvoices[i]

      // U4: blindagem — nunca criar tarefa/alerta de cobrança de fatura paga,
      // cancelada ou já quitada (paid_date preenchido), mesmo que o status
      // tenha sido gravado errado. A query acima já filtra pendente/em_atraso;
      // isto garante o corte também no nível do loop.
      const invStatus = inv.getString('status')
      if (invStatus !== 'pendente' && invStatus !== 'em_atraso') continue
      if (inv.getString('paid_date')) continue

      const clientId = inv.getString('client_id')
      let clientName = 'Cliente'
      let clientEmail = ''

      if (clientId) {
        try {
          const clientRec = $app.findRecordById('users', clientId)
          clientName = clientRec.getString('name') || 'Cliente'
          clientEmail = clientRec.getString('email') || ''
        } catch (_) {}
      }

      const invNumber = inv.getString('invoice_number') || inv.id
      const amount = inv.getInt('amount')
      const formattedAmount = `R$ ${Number(amount || 0).toFixed(2)}`
      const taskTitle = `Cobrança Pendente: ${clientName} (${formattedAmount})`

      // SLA de 72h contado a partir do VENCIMENTO da fatura (due_date + 3 dias)
      const rawDueDate = inv.getString('due_date')
      let taskDueDate = rawDueDate
      try {
        const invDueParsed = new Date(rawDueDate)
        if (!isNaN(invDueParsed.getTime())) {
          taskDueDate = localDateStr(new Date(invDueParsed.getTime() + 3 * 24 * 60 * 60 * 1000))
        }
      } catch (_) {
        taskDueDate = rawDueDate
      }

      const existing = $app.findRecordsByFilter(
        'tasks',
        `title ~ {:titleSearch} && status != 'concluido'`,
        '-created',
        1,
        0,
        { titleSearch: `Cobrança Pendente: ${clientName}` },
      )

      if (existing.length > 0) {
        // Update existing task — grava SOMENTE se a data de vencimento mudou de fato
        const t = existing[0]
        if (t.getString('due_date') !== taskDueDate) {
          t.set('due_date', taskDueDate)
          $app.save(t)
          tasksCreatedOrUpdated++
        }
      } else {
        const tasksCol = $app.findCollectionByNameOrId('tasks')
        const t = new Record(tasksCol)
        t.set('title', taskTitle)
        t.set(
          'description',
          `Fatura ${invNumber} de ${formattedAmount} com vencimento em ${inv.getString('due_date')} está vencida e pendente de quitação. SLA de cobrança: até 72h após o vencimento (${taskDueDate}).`,
        )
        t.set('assignee_id', defaultAdminId)
        if (clientId) t.set('client_id', clientId)
        if (pendenteColId) t.set('column_id', pendenteColId)
        t.set('status', 'pendente')
        t.set('recurrence', 'nenhuma')
        t.set('task_type', 'faturamento_pendente')
        t.set('due_date', taskDueDate)
        $app.save(t)
        tasksCreatedOrUpdated++
      }
    }
  } catch (err) {
    console.log('Error checking overdue invoices:', err)
  }

  // ========================================================
  // 4. WRITE AUDIT LOG FOR SCHEDULER EXECUTION
  // ========================================================
  try {
    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const log = new Record(auditCol)
    log.set('collection_name', 'scheduler')
    log.set('record_id', 'scheduler_six_hours_check')
    log.set('action', 'system_alert')
    log.set('actor_id', 'system/scheduler')
    log.set('actor_name', 'Scheduler Automático (6h)')
    log.set('changes', {
      tasks_processed: tasksCreatedOrUpdated,
      timestamp: now.toISOString(),
    })
    log.set(
      'details',
      `Execução periódica de 6 horas concluída. ${tasksCreatedOrUpdated} alertas/tarefas verificados e sincronizados.`,
    )
    $app.save(log)
  } catch (auditErr) {
    console.log('Error writing scheduler audit log:', auditErr)
  }
})
