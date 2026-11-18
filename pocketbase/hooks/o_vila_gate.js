// GATE DE CONFIRMAÇÃO DO Ô VILA (Fase 1.1) + LOG DE USO (Fase 1.3)
// Rotas auxiliares do chat direto do Assistente:
//  - POST /backend/v1/o-vila/propose-action : registra a proposta pendente (ai_action_queue,
//    status pending_review) e grava o log de uso (ai_usage_logs, critical_action_proposed).
//  - POST /backend/v1/o-vila/execute-action : executa a gravação SOMENTE após confirmação
//    explícita do usuário na UI do chat (botão Confirmar), com os mesmos campos da tela manual.
//
// IMPORTANTE (JSVM do PocketBase): toda a lógica fica DENTRO dos callbacks das rotas.
// Nada no nível de topo do arquivo — declarações de topo causam "Hook scoping error".

routerAdd(
  'POST',
  '/backend/v1/o-vila/propose-action',
  (e) => {
    try {
      const userId = e.auth?.id
      if (!userId) return e.unauthorizedError('auth required')

      const body = e.requestInfo().body || {}
      const action = String(body.action || 'other')
      const summary = String(body.summary || '').trim()
      const payload = body.payload && typeof body.payload === 'object' ? body.payload : {}
      const userMessage = String(body.user_message || '').slice(0, 1000)
      if (!summary) return e.badRequestError('summary is required')

      const actionTypeMap = {
        invoice_create: 'lancamento_contabil',
        invoice_pay: 'lancamento_contabil',
        invoice_cancel: 'lancamento_contabil',
        transaction_create: 'lancamento_contabil',
        contract_update: 'alteracao_contrato',
      }
      const queueActionType = actionTypeMap[action] || 'outro_ato_critico'

      const queueCol = $app.findCollectionByNameOrId('ai_action_queue')
      const proposal = new Record(queueCol)
      proposal.set('action_type', queueActionType)
      proposal.set('title', '[Gate Ô Vila] ' + summary.slice(0, 120))
      proposal.set('context_summary', summary.slice(0, 1500))
      proposal.set('proposed_payload', { action: action, payload: payload })
      proposal.set('status', 'pending_review')
      if (payload.client_id) {
        try {
          const clientRec = $app.findRecordById('users', String(payload.client_id))
          proposal.set('client_id', clientRec.id)
        } catch (_) {}
      }
      $app.save(proposal)

      // Notificação para admins/contadores (best-effort, espelha o comportamento da fila existente)
      try {
        const admins = $app.findRecordsByFilter(
          'users',
          'role = "admin" || role = "contador"',
          '',
          5,
          0,
        )
        const notifCol = $app.findCollectionByNameOrId('notifications')
        for (let i = 0; i < admins.length; i++) {
          try {
            const n = new Record(notifCol)
            n.set('user_id', admins[i].id)
            n.set('title', '[Ação IA para Revisão] ' + summary.slice(0, 100))
            n.set(
              'body',
              'O Ô Vila propôs uma ação de gravação no chat do Assistente. Validação humana necessária.',
            )
            n.set(
              'message',
              'O Ô Vila propôs uma ação de gravação no chat do Assistente. Validação humana necessária.',
            )
            n.set('type', 'ai_action_review')
            n.set('entity_id', proposal.id)
            n.set('read', false)
            $app.save(n)
          } catch (_) {}
        }
      } catch (_) {}

      // Fase 1.3: log de uso — ação crítica proposta pelo gate
      try {
        const usageCol = $app.findCollectionByNameOrId('ai_usage_logs')
        const usage = new Record(usageCol)
        usage.set('agent_slug', 'o-vila')
        usage.set('user_id', userId)
        usage.set('action_type', 'critical_action_proposed')
        usage.set('input_summary', userMessage || summary)
        usage.set('output_summary', 'Proposta do gate (aguardando confirmação): ' + summary)
        usage.set('status', 'success')
        usage.set('accessed_data', { gate: true, action: action, proposal_id: proposal.id })
        $app.save(usage)
      } catch (usageErr) {
        $app
          .logger()
          .warn('[o-vila-gate] Falha ao gravar ai_usage_logs (proposta):', usageErr.message)
      }

      return e.json(200, { success: true, proposal_id: proposal.id })
    } catch (err) {
      $app.logger().error('[o-vila-gate] Erro em propose-action:', err.message)
      return e.json(500, { error: 'Falha ao registrar a proposta de ação.' })
    }
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/o-vila/execute-action',
  (e) => {
    try {
      const userId = e.auth?.id
      if (!userId) return e.unauthorizedError('auth required')

      const body = e.requestInfo().body || {}
      const proposalId = String(body.proposal_id || '')
      if (!proposalId) return e.badRequestError('proposal_id is required')

      let proposal
      try {
        proposal = $app.findRecordById('ai_action_queue', proposalId)
      } catch (_) {
        return e.json(404, { error: 'Proposta não encontrada.' })
      }

      const status = proposal.getString('status')
      if (status !== 'pending_review' && status !== 'approved') {
        return e.json(409, {
          error: 'Esta proposta já foi revisada (status atual: ' + status + ').',
        })
      }

      // Campos "json" no JSVM podem voltar como string crua em record.get()
      // (ex.: '{"action":"invoice_pay",...}'), o que fazia wrapper.action vir
      // vazio e execute-action responder 400 "ação não suportada". Normaliza
      // aceitando objeto OU string JSON em ambos os níveis.
      let wrapper = proposal.get('proposed_payload') || {}
      if (typeof wrapper === 'string') {
        try {
          wrapper = JSON.parse(wrapper)
        } catch (_) {
          wrapper = {}
        }
      }
      if (!wrapper || typeof wrapper !== 'object') wrapper = {}
      const action = String(wrapper.action || '')
      let payload = wrapper.payload
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload)
        } catch (_) {
          payload = {}
        }
      }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) payload = {}

      const todayIso = new Date().toISOString().slice(0, 10)
      let resultSummary = ''
      let result = {}

      if (action === 'invoice_pay') {
        // Baixa de fatura com os MESMOS campos da baixa manual:
        // transação do tipo entrada com date = data do pagamento e conta PJ por padrão.
        let inv
        try {
          inv = $app.findRecordById('invoices', String(payload.invoice_id || ''))
        } catch (_) {
          return e.json(404, { error: 'A fatura informada na proposta não foi encontrada.' })
        }
        const paidDate = String(payload.paid_date || todayIso).slice(0, 10)
        const rawAmount = Number(payload.amount)
        const amount = rawAmount > 0 ? rawAmount : Number(inv.get('amount') || 0)
        const description = String(
          payload.description || 'Recebimento fatura ' + inv.getString('invoice_number'),
        ).slice(0, 200)
        const category = String(payload.category || 'Recebimentos').slice(0, 100)
        const accountType = String(payload.account_type || 'pj') === 'pf' ? 'pf' : 'pj'

        const txCol = $app.findCollectionByNameOrId('transactions')
        const tx = new Record(txCol)
        tx.set('description', description)
        tx.set('amount', amount)
        tx.set('type', 'entrada')
        tx.set('date', paidDate)
        tx.set('category', category)
        tx.set('account_type', accountType)
        tx.set('is_active', true)
        tx.set('created_by', userId)
        $app.save(tx)

        inv.set('status', 'pago')
        inv.set('paid_date', paidDate)
        inv.set('transaction_id', tx.id)
        $app.save(inv)

        result = { kind: 'invoice_paid', invoice_id: inv.id, transaction_id: tx.id }
        resultSummary =
          'Baixa da fatura ' +
          inv.getString('invoice_number') +
          ' executada (transação ' +
          tx.id +
          ' criada).'
      } else if (action === 'invoice_create') {
        const clientId = String(payload.client_id || '')
        const amount = Number(payload.amount || 0)
        const dueDate = String(payload.due_date || '').slice(0, 10)
        if (!clientId || !(amount > 0) || !dueDate) {
          return e.json(400, {
            error:
              'Payload incompleto para criar fatura: client_id, amount e due_date são obrigatórios.',
          })
        }
        try {
          $app.findRecordById('users', clientId)
        } catch (_) {
          return e.json(404, { error: 'O cliente informado na proposta não foi encontrado.' })
        }
        const invCol = $app.findCollectionByNameOrId('invoices')
        const inv = new Record(invCol)
        inv.set('invoice_number', String(payload.invoice_number || '').slice(0, 50))
        inv.set('client_id', clientId)
        inv.set('amount', amount)
        inv.set('due_date', dueDate)
        inv.set('status', 'pendente')
        inv.set('created_by', userId)
        if (payload.items) inv.set('items', payload.items)
        $app.save(inv)

        result = { kind: 'invoice_created', invoice_id: inv.id }
        resultSummary =
          'Fatura ' +
          inv.getString('invoice_number') +
          ' criada (R$ ' +
          amount.toFixed(2) +
          ', vencimento ' +
          dueDate +
          ').'
      } else if (action === 'transaction_create') {
        const amount = Number(payload.amount || 0)
        if (!(amount > 0)) {
          return e.json(400, {
            error: 'Payload incompleto para lançar transação: amount é obrigatório.',
          })
        }
        const txType = String(payload.type || 'saida') === 'entrada' ? 'entrada' : 'saida'
        const txCol = $app.findCollectionByNameOrId('transactions')
        const tx = new Record(txCol)
        tx.set('description', String(payload.description || 'Lançamento via Ô Vila').slice(0, 200))
        tx.set('amount', amount)
        tx.set('type', txType)
        tx.set('date', String(payload.date || todayIso).slice(0, 10))
        tx.set('category', String(payload.category || '').slice(0, 100))
        tx.set('account_type', String(payload.account_type || 'pj') === 'pf' ? 'pf' : 'pj')
        tx.set('is_active', true)
        tx.set('created_by', userId)
        $app.save(tx)

        result = { kind: 'transaction_created', transaction_id: tx.id }
        resultSummary = 'Transação do tipo ' + txType + ' de R$ ' + amount.toFixed(2) + ' lançada.'
      } else {
        return e.json(400, { error: 'Ação de gravação não suportada pelo gate: ' + action })
      }

      proposal.set('status', 'approved')
      proposal.set('reviewed_by', userId)
      proposal.set('reviewed_at', new Date().toISOString())
      proposal.set(
        'review_notes',
        '[Gate Ô Vila] Executado após confirmação do usuário no chat. ' + resultSummary,
      )
      $app.save(proposal)

      // Fase 1.3: log da execução confirmada
      try {
        const usageCol = $app.findCollectionByNameOrId('ai_usage_logs')
        const usage = new Record(usageCol)
        usage.set('agent_slug', 'o-vila')
        usage.set('user_id', userId)
        usage.set('action_type', 'critical_action_proposed')
        usage.set('input_summary', proposal.getString('context_summary'))
        usage.set('output_summary', 'CONFIRMADO PELO USUÁRIO: ' + resultSummary)
        usage.set('status', 'success')
        usage.set('accessed_data', {
          gate: true,
          action: action,
          proposal_id: proposal.id,
          result: result,
        })
        $app.save(usage)
      } catch (usageErr) {
        $app
          .logger()
          .warn('[o-vila-gate] Falha ao gravar ai_usage_logs (execução):', usageErr.message)
      }

      return e.json(200, { success: true, result: result, summary: resultSummary })
    } catch (err) {
      $app.logger().error('[o-vila-gate] Erro em execute-action:', err.message)
      return e.json(500, { error: 'Falha ao executar a ação confirmada.' })
    }
  },
  $apis.requireAuth(),
)
