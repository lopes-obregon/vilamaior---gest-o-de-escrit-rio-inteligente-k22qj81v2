// Job diário de notificações matinais (07:00, fuso do escritório America/Campo_Grande)
// Verifica:
// 1. Faturas vencidas (status pendente ou em_atraso, data de vencimento passada)
// 2. Documentos próximos ao vencimento (expirando em <= 15 dias)
// 3. Tarefas atrasadas (prazo passado e não concluídas)
// Dispara notificação no sistema (coleção notifications) para o responsável
// Envia e-mail caso SMTP configurado
// Evita notificações duplicadas (mesma entity_id + tipo + dia)
// Grava log de auditoria: actor_id = "system/daily-notifications"
//
// ⛔ INTERRUPTOR DE E-MAILS AUTOMÁTICOS A CLIENTES (decisão do escritório,
// 03/12/2026): enquanto o sistema não estiver em pleno funcionamento, NENHUM
// e-mail automático sai para clientes (cobrança de fatura, documento vencendo,
// renovação de contrato). A flag AUTO_EMAIL_CLIENTS_DISABLED está declarada no
// INÍCIO do callback do cron abaixo — troque para false para religar.
// Manter sincronizada com a mesma flag em scheduler_tasks.js.
// E-mails internos (gestor/responsável) e envios manuais das telas
// (Asaas Cobrar/Enviar, hooks asaas_send_billing/asaas_send_bulk) continuam.

cronAdd('daily_morning_notifications', '0 7 * * *', () => {
  // ⛔ INTERRUPTOR ÚNICO — e-mails automáticos a clientes suspensos.
  // true = suspende TODO e-mail automático destinado a CLIENTES neste cron.
  // Declarado DENTRO do callback (JSVM: pool de VM separado não enxerga
  // declarações top-level dentro de callbacks).
  const AUTO_EMAIL_CLIENTS_DISABLED = true

  const now = new Date()
  // "Hoje" no fuso do escritório America/Campo_Grande (UTC-4) — NUNCA UTC puro,
  // senão faturas que vencem às 23h aparecem como vencidas antes da hora local.
  let todayStr = ''
  try {
    todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Campo_Grande' }).format(now)
  } catch (_) {
    todayStr = new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString().slice(0, 10)
  }
  const limit15Days = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000)
  let limit15DaysStr = ''
  try {
    limit15DaysStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Campo_Grande',
    }).format(limit15Days)
  } catch (_) {
    limit15DaysStr = new Date(limit15Days.getTime() - 4 * 60 * 60 * 1000).toISOString().slice(0, 10)
  }
  const limit15DaysRef = limit15DaysStr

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

      // U4: blindagem — nunca avisar cobrança de fatura paga, cancelada ou
      // já quitada (paid_date preenchido), mesmo que o status tenha sido
      // gravado errado. A query acima já filtra pendente/em_atraso; isto
      // garante o corte também no nível do loop.
      const invStatus = inv.getString('status')
      if (invStatus !== 'pendente' && invStatus !== 'em_atraso') continue
      if (inv.getString('paid_date')) continue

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
      const fmtAmount = `R$ ${amount.toFixed(2)}`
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

      // ⛔ E-mail de cobrança vai ao E-MAIL DO CLIENTE — suspenso pela flag.
      // A notificação interna no painel (acima) continua sendo criada.
      if (!AUTO_EMAIL_CLIENTS_DISABLED) {
        sendEmailAlert(
          targetEmail,
          targetName,
          `Aviso de Cobrança: Fatura Vencida (${invNumber})`,
          title,
          body,
        )
      }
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
      { limit15Days: limit15DaysRef, todayStr },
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

      // ⛔ E-mail de documento vai ao E-MAIL DO CLIENTE — suspenso pela flag.
      // A notificação interna no painel (acima) continua sendo criada.
      if (!AUTO_EMAIL_CLIENTS_DISABLED) {
        sendEmailAlert(
          targetEmail,
          targetName,
          `Alerta de Vencimento de Documento: ${docName}`,
          title,
          body,
        )
      }
    }
  } catch (err) {
    console.log('Error checking expiring documents:', err)
  }

  // 2.5 CONFLITO DE HORÁRIO NA AGENDA (compromissos sobrepostos do dia)
  try {
    const startOfDay = todayStr + ' 00:00:00'
    const endOfDay = todayStr + ' 23:59:59'
    const todayAppts = $app.findRecordsByFilter(
      'appointments',
      `status = 'agendado' && start_date >= {:startOfDay} && start_date <= {:endOfDay}`,
      'start_date',
      200,
      0,
      { startOfDay, endOfDay },
    )

    for (let i = 0; i < todayAppts.length; i++) {
      for (let j = i + 1; j < todayAppts.length; j++) {
        const a1 = todayAppts[i]
        const a2 = todayAppts[j]
        const start1 = new Date(a1.getString('start_date')).getTime()
        const end1 = new Date(a1.getString('end_date')).getTime()
        const start2 = new Date(a2.getString('start_date')).getTime()
        const end2 = new Date(a2.getString('end_date')).getTime()

        // Sobreposição: start1 < end2 && end1 > start2
        if (start1 < end2 && end1 > start2) {
          const pairKey = [a1.id, a2.id].sort().join('_')
          const type = 'conflito_agenda'

          if (hasNotificationToday(pairKey, type)) continue

          const title1 = a1.getString('title')
          const title2 = a2.getString('title')
          const suggStart = new Date(Math.max(end1, end2) + 15 * 60 * 1000)
          const suggTime = suggStart.toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
          })

          const title = `📌 Alerta de Conflito de Horário na Agenda`
          const body = `Sobreposição detectada hoje entre "${title1}" e "${title2}". Sugestão de realocação: reagendar um dos compromissos a partir das ${suggTime}.`

          const notif = new Record(notifsCol)
          notif.set('user_id', defaultAdminId)
          notif.set('title', title)
          notif.set('body', body)
          notif.set('message', `${title} - ${body}`)
          notif.set('type', type)
          notif.set('entity_id', pairKey)
          notif.set('read', false)
          $app.save(notif)
          notificationsCount++

          sendEmailAlert(
            $app.settings()?.meta?.senderAddress || 'felipe.vilamaior@gmail.com',
            'Gestor',
            title,
            title,
            body,
          )
        }
      }
    }
  } catch (agendaErr) {
    console.log('Error checking agenda conflicts:', agendaErr)
  }

  // 2.8 CONTRATOS ATIVOS COM VENCIMENTO EM <= 30 DIAS (Renovação & Minuta)
  try {
    const limit30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10)
    const expiringContracts = $app.findRecordsByFilter(
      'contracts',
      `status = 'ativo' && end_date != '' && end_date <= {:limit30Days} && end_date >= {:todayStr}`,
      'end_date',
      200,
      0,
      { limit30Days, todayStr },
    )

    let templateContent = ''
    try {
      const templates = $app.findRecordsByFilter('contract_templates', '-created', 1, 0)
      if (templates.length > 0) {
        templateContent = templates[0].getString('extracted_content') || ''
      }
    } catch (_) {}

    for (let cIdx = 0; cIdx < expiringContracts.length; cIdx++) {
      const c = expiringContracts[cIdx]
      const cId = c.id
      const type = 'contrato_expirando_renovacao'

      if (hasNotificationToday(cId, type)) continue

      const cTitle = c.getString('title') || 'Contrato de Prestação de Serviços'
      const endDate = c.getString('end_date')
      const clientId = c.getString('client_id')
      const responsavelId = c.getString('responsavel')

      let clientName = 'Cliente'
      if (clientId) {
        try {
          const clientRec = $app.findRecordById('users', clientId)
          clientName = clientRec.getString('name') || clientName
        } catch (_) {}
      }

      const title = `📄 Contrato Próximo do Vencimento: ${clientName}`
      const body = `O contrato "${cTitle}" (Cliente: ${clientName}) vencerá em ${endDate} (<= 30 dias). Minuta de renovação pré-gerada no sistema com base no modelo institucional.`

      // Notificar gestor
      const notifAdmin = new Record(notifsCol)
      notifAdmin.set('user_id', defaultAdminId)
      notifAdmin.set('title', title)
      notifAdmin.set('body', body)
      notifAdmin.set('message', `${title} - ${body}`)
      notifAdmin.set('type', type)
      notifAdmin.set('entity_id', cId)
      notifAdmin.set('read', false)
      $app.save(notifAdmin)
      notificationsCount++

      // Notificar responsável específico se for diferente do admin
      if (responsavelId && responsavelId !== defaultAdminId) {
        try {
          const notifResp = new Record(notifsCol)
          notifResp.set('user_id', responsavelId)
          notifResp.set('title', title)
          notifResp.set('body', body)
          notifResp.set('message', `${title} - ${body}`)
          notifResp.set('type', type)
          notifResp.set('entity_id', cId)
          notifResp.set('read', false)
          $app.save(notifResp)
          notificationsCount++
        } catch (_) {}
      }

      // Criar minuta de renovação se ainda não existir minuta rascunho vinculada
      try {
        const drafts = $app.findRecordsByFilter(
          'contracts',
          `parent_contract_id = {:cId} && status = 'rascunho'`,
          '-created',
          1,
          0,
          { cId },
        )
        if (drafts.length === 0) {
          const contractsCol = $app.findCollectionByNameOrId('contracts')
          const draft = new Record(contractsCol)
          draft.set('title', `Renovação: ${cTitle}`)
          draft.set('client_id', clientId)
          draft.set('parent_contract_id', cId)
          draft.set('status', 'rascunho')
          draft.set('value', c.get('value') || 0)
          draft.set('monthly_fee', c.get('monthly_fee') || 0)
          draft.set('billing_period', c.getString('billing_period') || 'mensal')
          draft.set('contractor_type', c.getString('contractor_type') || 'office')
          draft.set('contractor_name', c.getString('contractor_name') || '')
          draft.set('contractor_doc_type', c.getString('contractor_doc_type') || 'CNPJ')
          draft.set('contractor_tax_id', c.getString('contractor_tax_id') || '')
          if (responsavelId) draft.set('responsavel', responsavelId)
          draft.set(
            'clauses',
            templateContent ||
              'Minuta de renovação contratual para prestação continuada de serviços contábeis e assessoria tributária.',
          )
          $app.save(draft)
        }
      } catch (draftErr) {
        console.log('Error creating renewal draft:', draftErr)
      }
    }
  } catch (cErr) {
    console.log('Error checking expiring contracts:', cErr)
  }

  // 2.95 ALERTA DE FLUXO DE CAIXA: Saldo previsto próximos 7 dias < R$ 5.000,00
  try {
    const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10)

    // Somar entradas e saídas pendentes até 7 dias
    let saldoPrevisto7Dias = 0

    // Invoices a receber nos próximos 7 dias
    const upcomingInvoices = $app.findRecordsByFilter(
      'invoices',
      `status = 'pendente' && due_date >= {:todayStr} && due_date <= {:sevenDaysAhead}`,
      'due_date',
      500,
      0,
      { todayStr, sevenDaysAhead },
    )
    for (let invI = 0; invI < upcomingInvoices.length; invI++) {
      saldoPrevisto7Dias += upcomingInvoices[invI].getFloat('amount') || 0
    }

    // Transações agendadas dos próximos 7 dias
    const upcomingTx = $app.findRecordsByFilter(
      'transactions',
      `date >= {:todayStr} && date <= {:sevenDaysAhead}`,
      'date',
      500,
      0,
      { todayStr, sevenDaysAhead },
    )
    for (let txI = 0; txI < upcomingTx.length; txI++) {
      const row = upcomingTx[txI]
      const amt = row.getFloat('amount') || 0
      if (row.getString('type') === 'entrada') {
        saldoPrevisto7Dias += amt
      } else {
        saldoPrevisto7Dias -= amt
      }
    }

    // Alerta se saldo previsto for inferior a R$ 5.000,00
    if (saldoPrevisto7Dias < 5000) {
      const type = 'alerta_saldo_minimo_caixa'
      if (!hasNotificationToday('caixa_7_dias', type)) {
        const title = `⚠️ Alerta Financeiro: Saldo Previsto Crítico (< R$ 5.000)`
        const body = `O saldo financeiro previsto para os próximos 7 dias é de R$ ${saldoPrevisto7Dias.toFixed(2)}, abaixo do limite operacional de segurança (R$ 5.000,00). Verifique recebíveis pendentes e vencimentos.`

        const notif = new Record(notifsCol)
        notif.set('user_id', defaultAdminId)
        notif.set('title', title)
        notif.set('body', body)
        notif.set('message', `${title} - ${body}`)
        notif.set('type', type)
        notif.set('entity_id', 'caixa_7_dias')
        notif.set('read', false)
        $app.save(notif)
        notificationsCount++

        sendEmailAlert(
          $app.settings()?.meta?.senderAddress || 'felipe.vilamaior@gmail.com',
          'Gestor Financeiro',
          title,
          title,
          body,
        )
      }
    }
  } catch (cashErr) {
    console.log('Error evaluating 7-day cash flow:', cashErr)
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
