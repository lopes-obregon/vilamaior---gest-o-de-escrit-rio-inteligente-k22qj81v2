// Job diário de notificações matinais (07:00 UTC / 07:00 da manhã)
// Verifica:
// 1. Faturas vencidas (status pendente ou em_atraso, data de vencimento passada)
// 2. Documentos próximos ao vencimento (expirando em <= 15 dias)
// 3. Tarefas atrasadas (prazo passado e não concluídas)
// Dispara notificação no sistema (coleção notifications) para o responsável
// Envia e-mail caso SMTP configurado
// Evita notificações duplicadas (mesma entity_id + tipo + dia)
// Grava log de auditoria: actor_id = "system/daily-notifications"

cronAdd('daily_morning_notifications', '0 7 * * *', () => {
  const now = new Date()
  const todayStr = now.toISOString().slice(0, 10)
  const limit15Days = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

  // Buscar admin padrão para fallback de responsável
  let defaultAdminId = ''
  try {
    const admins = $app.findRecordsByFilter('users', "role = 'admin'", 'created', 1, 0)
    if (admins.length > 0) defaultAdminId = admins[0].id
  } catch (_) {}

  // Helper para envio de e-mail com identidade visual da Vilamaior
  const sendEmailAlert = (toEmail, toName, subject, headline, details) => {
    if (!toEmail || toEmail.includes('@placeholder.com')) return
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
            .card { background: #f8fafc; border-left: 4px solid #dc2626; padding: 16px; border-radius: 6px; margin: 16px 0; font-size: 14px; }
            .card.warning { border-left-color: #d97706; }
            .footer { padding: 20px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; background: #fafafa; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Vilamaior Organização Contábil & Assessoria</h1>
              <div class="subtitle">Aviso Diário de Pendências e Prazos</div>
            </div>
            <div class="content">
              <p>Olá, <strong>${toName || 'Colaborador'}</strong>,</p>
              <div class="card ${headline.includes('Documento') ? 'warning' : ''}">
                <strong>${headline}</strong>
                <p style="margin: 8px 0 0 0;">${details}</p>
              </div>
              <p style="font-size: 13px; color: #64748b;">Acesse o painel do escritório para visualizar ou atualizar a pendência.</p>
            </div>
            <div class="footer">
              Vilamaior Assessoria Contábil &bull; Gestão Contábil Inteligente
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
    } catch (_) {
      // SMTP pode estar desligado/não configurado
    }
  }

  // Helper para verificar duplicação de notificação no mesmo dia
  const hasNotificationToday = (entityId, type) => {
    try {
      const startOfDay = todayStr + ' 00:00:00'
      const existing = $app.findRecordsByFilter(
        'notifications',
        `entity_id = {:entityId} && type = {:type} && created >= {:startOfDay}`,
        '-created',
        1,
        0,
        { entityId, type, startOfDay },
      )
      return existing.length > 0
    } catch (_) {
      return false
    }
  }

  const notifsCol = $app.findCollectionByNameOrId('notifications')
  let notificationsCount = 0

  // 1. FATURAS VENCIDAS (status pendente ou em_atraso e due_date < hoje)
  try {
    const overdueInvoices = $app.findRecordsByFilter(
      'invoices',
      `(status = 'pendente' || status = 'em_atraso') && due_date != '' && due_date < {:todayStr}`,
      'due_date',
      200,
      0,
      { todayStr },
    )

    for (let i = 0; i < overdueInvoices.length; i++) {
      const inv = overdueInvoices[i]
      const invId = inv.id
      const type = 'fatura_vencida'

      if (hasNotificationToday(invId, type)) continue

      const clientId = inv.getString('client_id')
      let targetUserId = inv.getString('created_by') || clientId || defaultAdminId
      let targetEmail = ''
      let targetName = 'Cliente / Responsável'

      if (clientId) {
        try {
          const clientRec = $app.findRecordById('users', clientId)
          targetName = clientRec.getString('name') || targetName
          targetEmail = clientRec.getString('email') || ''
        } catch (_) {}
      }

      const invNumber = inv.getString('invoice_number') || invId
      const amount = Number(inv.get('amount')) || 0
      const fmtAmount = `R$ ${amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
      const dueDate = inv.getString('due_date')

      const title = `Fatura Vencida: ${invNumber}`
      const body = `A fatura no valor de ${fmtAmount} venceu em ${dueDate} e ainda não consta como paga.`

      const notif = new Record(notifsCol)
      notif.set('user_id', targetUserId || defaultAdminId)
      notif.set('title', title)
      notif.set('body', body)
      notif.set('message', `${title} - ${body}`)
      notif.set('type', type)
      notif.set('entity_id', invId)
      notif.set('read', false)
      $app.save(notif)
      notificationsCount++

      sendEmailAlert(
        targetEmail,
        targetName,
        `Aviso de Cobrança: Fatura Vencida (${invNumber})`,
        title,
        body,
      )
    }
  } catch (err) {
    console.log('Error checking overdue invoices:', err)
  }

  // 2. DOCUMENTOS PRÓXIMOS AO VENCIMENTO (expirando em <= 15 dias)
  try {
    const expiringDocs = $app.findRecordsByFilter(
      'documents',
      `status = 'ativo' && expiry_date != '' && expiry_date <= {:limit15Days} && expiry_date >= {:todayStr}`,
      'expiry_date',
      200,
      0,
      { limit15Days, todayStr },
    )

    for (let i = 0; i < expiringDocs.length; i++) {
      const doc = expiringDocs[i]
      const docId = doc.id
      const type = 'documento_expirando'

      if (hasNotificationToday(docId, type)) continue

      const clientId = doc.getString('client_id')
      let targetUserId = doc.getString('created_by') || clientId || defaultAdminId
      let targetEmail = ''
      let targetName = 'Cliente'

      if (clientId) {
        try {
          const clientRec = $app.findRecordById('users', clientId)
          targetName = clientRec.getString('name') || targetName
          targetEmail = clientRec.getString('email') || ''
        } catch (_) {}
      }

      const docName = doc.getString('name')
      const expDate = doc.getString('expiry_date')
      const title = `Documento Próximo do Vencimento: ${docName}`
      const body = `O documento "${docName}" (Cliente: ${targetName}) vencerá em ${expDate}. Providencie a renovação.`

      const notif = new Record(notifsCol)
      notif.set('user_id', targetUserId || defaultAdminId)
      notif.set('title', title)
      notif.set('body', body)
      notif.set('message', `${title} - ${body}`)
      notif.set('type', type)
      notif.set('entity_id', docId)
      notif.set('read', false)
      $app.save(notif)
      notificationsCount++

      sendEmailAlert(
        targetEmail,
        targetName,
        `Alerta de Vencimento de Documento: ${docName}`,
        title,
        body,
      )
    }
  } catch (err) {
    console.log('Error checking expiring documents:', err)
  }

  // 3. TAREFAS ATRASADAS (prazo passado e não concluídas)
  try {
    const overdueTasks = $app.findRecordsByFilter(
      'tasks',
      `status != 'concluido' && due_date != '' && due_date < {:todayStr}`,
      'due_date',
      200,
      0,
      { todayStr },
    )

    for (let i = 0; i < overdueTasks.length; i++) {
      const t = overdueTasks[i]
      const taskId = t.id
      const type = 'tarefa_atrasada'

      if (hasNotificationToday(taskId, type)) continue

      const assigneeId = t.getString('assignee_id')
      let targetUserId = assigneeId || defaultAdminId
      let targetEmail = ''
      let targetName = 'Responsável'

      if (targetUserId) {
        try {
          const uRec = $app.findRecordById('users', targetUserId)
          targetName = uRec.getString('name') || targetName
          targetEmail = uRec.getString('email') || ''
        } catch (_) {}
      }

      const taskTitle = t.getString('title')
      const dueDate = t.getString('due_date')
      const title = `Tarefa Atrasada: ${taskTitle}`
      const body = `A tarefa "${taskTitle}" está com o prazo expirado desde ${dueDate}. Requer conclusão no quadro.`

      const notif = new Record(notifsCol)
      notif.set('user_id', targetUserId || defaultAdminId)
      notif.set('title', title)
      notif.set('body', body)
      notif.set('message', `${title} - ${body}`)
      notif.set('type', type)
      notif.set('entity_id', taskId)
      notif.set('read', false)
      $app.save(notif)
      notificationsCount++

      sendEmailAlert(
        targetEmail,
        targetName,
        `Alerta de Tarefa Atrasada: ${taskTitle}`,
        title,
        body,
      )
    }
  } catch (err) {
    console.log('Error checking overdue tasks:', err)
  }

  // 4. Gravar log de auditoria da execução como "system/daily-notifications"
  try {
    const auditCol = $app.findCollectionByNameOrId('audit_logs')
    const log = new Record(auditCol)
    log.set('collection_name', 'notifications')
    log.set('record_id', 'daily_morning_notifications')
    log.set('action', 'system_alert')
    log.set('actor_id', 'system/daily-notifications')
    log.set('actor_name', 'Job Diário de Notificações (07:00)')
    log.set('changes', {
      notifications_dispatched: notificationsCount,
      date: todayStr,
      timestamp: now.toISOString(),
    })
    log.set(
      'details',
      `Varredura matinal concluída. ${notificationsCount} notificações registradas (faturas vencidas, documentos e tarefas atrasadas).`,
    )
    $app.save(log)
  } catch (auditErr) {
    console.log('Error writing daily notifications audit log:', auditErr)
  }
})
