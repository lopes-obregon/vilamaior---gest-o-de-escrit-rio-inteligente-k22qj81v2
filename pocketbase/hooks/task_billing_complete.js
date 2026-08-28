routerAdd(
  'POST',
  '/backend/v1/tasks/{id}/complete-billing',
  (e) => {
    try {
      var taskId = e.request.pathValue('id')
      var task = $app.findRecordById('tasks', taskId)
      var authId = e.auth ? e.auth.id : ''

      var title = task.getString('title') || ''
      var taskType = task.getString('task_type') || ''
      var clientId = task.getString('client_id') || ''

      var client = null

      // 1. Resolve client
      if (clientId) {
        try {
          client = $app.findRecordById('users', clientId)
        } catch (_) {}
      }

      if (!client) {
        // Try searching by name from title "Faturamento — Name"
        var clients = $app.findRecordsByFilter('users', "role = 'client'", '', 500, 0)
        for (var i = 0; i < clients.length; i++) {
          var c = clients[i]
          var cName = c.getString('name')
          if (cName && title.toLowerCase().includes(cName.toLowerCase())) {
            client = c
            clientId = c.id
            // Save client_id to task for future reference
            task.set('client_id', c.id)
            $app.save(task)
            break
          }
        }
      }

      if (!client) {
        return e.json(200, {
          success: false,
          skipped: true,
          message: 'Nenhum cliente associado encontrado para esta tarefa de faturamento.',
        })
      }

      var clientName = client.getString('name') || client.getString('email')
      var now = new Date()
      var refYear = now.getFullYear()
      var refMonth = now.getMonth() + 1
      var ym = refYear + String(refMonth).padStart(2, '0')
      var paidDate = now.toISOString().slice(0, 10)
      var dueDate = new Date(refYear, refMonth, 10).toISOString().slice(0, 10)

      var groupId = client.getString('grupo_id') || ''
      var suffix = (groupId ? groupId : client.id).substring(0, 6)
      var invoiceNumber = 'FAT-' + ym + '-' + suffix

      // Check if invoice already exists
      var existingInvoices = []
      try {
        existingInvoices = $app.findRecordsByFilter(
          'invoices',
          'invoice_number = {:num}',
          '',
          1,
          0,
          { num: invoiceNumber },
        )
      } catch (_) {}

      var invoicesCol = $app.findCollectionByNameOrId('invoices')
      var txCol = $app.findCollectionByNameOrId('transactions')

      if (existingInvoices.length > 0) {
        var existingInv = existingInvoices[0]
        if (existingInv.getString('status') === 'pago') {
          return e.json(200, {
            success: true,
            alreadyPaid: true,
            invoiceNumber: invoiceNumber,
            clientName: clientName,
            amount: existingInv.get('amount') || 0,
            message: 'Fatura ' + invoiceNumber + ' (' + clientName + ') já existia e está paga.',
          })
        }

        // If existed as pendente or atraso, pay it now
        var invAmount = existingInv.get('amount') || 0
        var tx = new Record(txCol)
        tx.set('description', 'Recebimento - Fatura ' + invoiceNumber)
        tx.set('amount', invAmount)
        tx.set('type', 'entrada')
        tx.set('date', paidDate)
        tx.set('category', 'Honorarios')
        tx.set('category_group', 'contract_revenue')
        tx.set('account_type', 'pj')
        tx.set('created_by', authId)
        tx.set('is_active', true)
        $app.save(tx)

        existingInv.set('status', 'pago')
        existingInv.set('paid_date', paidDate)
        existingInv.set('transaction_id', tx.id)
        $app.save(existingInv)

        return e.json(200, {
          success: true,
          created: false,
          paid: true,
          invoiceNumber: invoiceNumber,
          clientName: clientName,
          amount: invAmount,
          message:
            'Fatura ' +
            invoiceNumber +
            ' (' +
            clientName +
            ') atualizada para Paga com registro de receita!',
        })
      }

      // Create new invoice + transaction
      var amount = 0
      var items = []

      if (groupId) {
        // Group billing
        var groupMembers = $app.findRecordsByFilter(
          'users',
          'grupo_id = {:gid} && contract_status = "ativo"',
          'name',
          100,
          0,
          { gid: groupId },
        )

        var responsible = client
        try {
          var respMembers = $app.findRecordsByFilter(
            'group_members',
            'group_id = {:gid} && is_responsavel_financeiro = true',
            '',
            1,
            0,
            { gid: groupId },
          )
          if (respMembers.length > 0) {
            var respClientId = respMembers[0].getString('client_id')
            responsible = $app.findRecordById('users', respClientId)
          }
        } catch (_) {}

        for (var m = 0; m < groupMembers.length; m++) {
          var mem = groupMembers[m]
          var memAmt = mem.get('contract_value') || 0
          var periodMem = mem.getString('billing_period') || 'mensal'
          var periodDesc =
            periodMem === 'anual'
              ? 'Honorários anuais'
              : periodMem === 'trimestral'
                ? 'Honorários trimestrais'
                : 'Honorários mensais'

          items.push({
            client_id: mem.id,
            name: mem.getString('name') || mem.getString('email'),
            description: periodDesc,
            amount: memAmt,
          })
          amount += memAmt
        }
      } else {
        var clientAmt = client.get('contract_value') || 0
        var clientPeriod = client.getString('billing_period') || 'mensal'
        var clientDesc =
          clientPeriod === 'anual'
            ? 'Honorários anuais'
            : clientPeriod === 'trimestral'
              ? 'Honorários trimestrais'
              : 'Honorários mensais'

        amount = clientAmt
        items.push({
          client_id: client.id,
          name: clientName,
          description: clientDesc,
          amount: clientAmt,
        })
      }

      var txRec = new Record(txCol)
      txRec.set('description', 'Recebimento - Fatura ' + invoiceNumber)
      txRec.set('amount', amount)
      txRec.set('type', 'entrada')
      txRec.set('date', paidDate)
      txRec.set('category', 'Honorarios')
      txRec.set('category_group', 'contract_revenue')
      txRec.set('account_type', 'pj')
      txRec.set('created_by', authId)
      txRec.set('is_active', true)
      $app.save(txRec)

      var newInv = new Record(invoicesCol)
      newInv.set('invoice_number', invoiceNumber)
      newInv.set('client_id', client.id)
      if (groupId) newInv.set('group_id', groupId)
      newInv.set('amount', amount)
      newInv.set('due_date', dueDate)
      newInv.set('status', 'pago')
      newInv.set('items', JSON.stringify(items))
      newInv.set('paid_date', paidDate)
      newInv.set('transaction_id', txRec.id)
      newInv.set('created_by', authId)
      $app.save(newInv)

      return e.json(200, {
        success: true,
        created: true,
        paid: true,
        invoiceNumber: invoiceNumber,
        clientName: clientName,
        amount: amount,
        message:
          'Fatura ' +
          invoiceNumber +
          ' gerada para ' +
          clientName +
          ' no valor de R$ ' +
          amount.toFixed(2) +
          ' e marcada como paga!',
      })
    } catch (err) {
      return e.json(500, { error: 'Erro ao processar faturamento da tarefa: ' + String(err) })
    }
  },
  $apis.requireAuth(),
)
