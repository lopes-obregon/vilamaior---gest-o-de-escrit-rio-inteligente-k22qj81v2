routerAdd(
  'POST',
  '/backend/v1/billing/generate',
  (e) => {
    try {
      var body = e.requestInfo().body || {}
      var now = new Date()

      // Reference month/year for the invoices being generated.
      // Allows registering invoices for past months (full financial control).
      var refYear = body.year ? Number(body.year) : now.getFullYear()
      var refMonth = body.month ? Number(body.month) : now.getMonth() + 1
      if (isNaN(refYear) || refYear < 2000) refYear = now.getFullYear()
      if (isNaN(refMonth) || refMonth < 1 || refMonth > 12) {
        refMonth = now.getMonth() + 1
      }

      // Payment date is editable; defaults to today for consistency.
      var paidDate = body.paidDate || ''
      if (!paidDate) paidDate = now.toISOString().slice(0, 10)

      // C1: markAsPaid defaults to FALSE (mandatory office rule: "Gerar Faturamento deve
      // sair com status 'pendente' e paid_date vazio. Status 'pago' so via registro de
      // pagamento real - conciliacao ou baixa manual").
      var markAsPaid = body.markAsPaid === true

      var clients = $app.findRecordsByFilter(
        'users',
        "role = 'client' && contract_status = 'ativo' && contract_value > 0",
        'name',
        1000,
        0,
      )

      // Helper to check if a client/contract is due in refMonth based on periodicidade
      // periodicidade: 'mensal' (every month), 'trimestral' (months 1, 4, 7, 10 or aligned with start date), 'anual' (month 1 or aligned with start date)
      var isDueInMonth = function (record, month) {
        var period = record.getString('billing_period') || 'mensal'
        if (period === 'mensal') return true

        var start = record.getString('contract_start_date') || ''
        var startMonth = 1
        if (start && start.length >= 7) {
          var parsedM = parseInt(start.substring(5, 7), 10)
          if (!isNaN(parsedM) && parsedM >= 1 && parsedM <= 12) {
            startMonth = parsedM
          }
        }

        if (period === 'trimestral') {
          // Occurs every 3 months starting from startMonth (or default 1, 4, 7, 10)
          var diff = (month - startMonth + 12) % 3
          return diff === 0
        }

        if (period === 'anual') {
          // Occurs once a year in startMonth
          return month === startMonth
        }

        return true
      }

      var grouped = {}
      var individual = []

      for (var i = 0; i < clients.length; i++) {
        var c = clients[i]
        // Check periodicity for this client
        if (!isDueInMonth(c, refMonth)) {
          continue
        }

        var gid = c.getString('grupo_id')
        if (gid) {
          if (!grouped[gid]) grouped[gid] = []
          grouped[gid].push(c)
        } else {
          individual.push(c)
        }
      }

      var invoicesCol = $app.findCollectionByNameOrId('invoices')
      var txCol = $app.findCollectionByNameOrId('transactions')

      var ym = refYear + String(refMonth).padStart(2, '0')
      var authId = e.auth ? e.auth.id : ''
      var count = 0

      // Pilar 1 (plano escritorio-3x-v2): a fatura gerada HERDA do contrato
      // ativo do cliente — valor (value > 0, senao monthly_fee; fallback
      // contract_value do usuario) e vencimento (contracts.due_day 1-28,
      // fallback dia 10). A multa por atraso do contrato (late_fee_percent)
      // continua sendo aplicada pelo fluxo de atraso (late-fee), nao aqui.
      var findActiveContract = function (clientId) {
        try {
          var recs = $app.findRecordsByFilter(
            'contracts',
            'client_id = {:cid} && status = {:st}',
            '-created',
            1,
            0,
            { cid: clientId, st: 'ativo' },
          )
          return recs.length > 0 ? recs[0] : null
        } catch (_) {
          return null
        }
      }

      var contractValue = function (contract) {
        if (!contract) return 0
        var v = Number(contract.get('value'))
        if (!isNaN(v) && v > 0) return v
        var fee = Number(contract.get('monthly_fee'))
        if (!isNaN(fee) && fee > 0) return fee
        return 0
      }

      // Dia de vencimento herdado do contrato (1-28), fallback dia 10.
      var contractDueDay = function (contract) {
        if (!contract) return 10
        var d = Math.floor(Number(contract.get('due_day')))
        if (!isNaN(d) && d >= 1 && d <= 28) return d
        return 10
      }

      // Vencimento = dia do contrato no mes seguinte ao da competencia.
      // due_day e 1-28, entao nunca transborda o mes.
      var dueDateFor = function (dueDay) {
        return new Date(refYear, refMonth, dueDay).toISOString().slice(0, 10)
      }

      // Creates an invoice for the given reference month. When markAsPaid is
      // true a linked revenue transaction is created and the invoice is saved
      // as "pago" with paid_date. Default is false (status "pendente", paid_date vazio).
      // Dedup is based on invoice_number, which encodes the year/month, so
      // re-running for the same month is a no-op.
      var createInvoice = function (
        clientId,
        groupId,
        items,
        totalAmount,
        suffix,
        contractId,
        dueDay,
      ) {
        var invoiceNumber = 'FAT-' + ym + '-' + suffix

        var existing = []
        try {
          existing = $app.findRecordsByFilter('invoices', 'invoice_number = {:num}', '', 1, 0, {
            num: invoiceNumber,
          })
        } catch (_) {}
        if (existing.length > 0) return false

        var resolvedContractId = contractId || ''
        var resolvedDueDay = dueDay || 10

        var txId = ''
        if (markAsPaid) {
          var tx = new Record(txCol)
          tx.set('description', 'Recebimento - Fatura ' + invoiceNumber)
          tx.set('amount', totalAmount)
          tx.set('type', 'entrada')
          tx.set('date', paidDate)
          tx.set('category', 'Honorarios')
          tx.set('category_group', 'contract_revenue')
          tx.set('account_type', 'pj')
          tx.set('created_by', authId)
          tx.set('is_active', true)
          $app.save(tx)
          txId = tx.id
        }

        var inv = new Record(invoicesCol)
        inv.set('invoice_number', invoiceNumber)
        inv.set('client_id', clientId)
        if (groupId) inv.set('group_id', groupId)
        if (resolvedContractId) inv.set('contract_id', resolvedContractId)
        inv.set('amount', totalAmount)
        inv.set('due_date', dueDateFor(resolvedDueDay))
        inv.set('status', markAsPaid ? 'pago' : 'pendente')
        inv.set('items', JSON.stringify(items))
        if (markAsPaid) {
          inv.set('paid_date', paidDate)
          inv.set('transaction_id', txId)
        }
        inv.set('created_by', authId)
        $app.save(inv)
        return true
      }

      var groupKeys = Object.keys(grouped)
      for (var g = 0; g < groupKeys.length; g++) {
        var groupId = groupKeys[g]
        var members = grouped[groupId]

        var responsible = null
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
        if (!responsible) responsible = members[0]

        var items = []
        var totalAmount = 0
        var groupDueDay = 10
        for (var m = 0; m < members.length; m++) {
          // Pilar 1: valor herda do contrato ativo do membro (value > 0,
          // senao monthly_fee; fallback contract_value do usuario).
          var memContract = findActiveContract(members[m].id)
          var amt = contractValue(memContract) || members[m].get('contract_value') || 0
          groupDueDay = Math.min(groupDueDay, contractDueDay(memContract))
          var periodMem = members[m].getString('billing_period') || 'mensal'
          var periodDesc =
            periodMem === 'anual'
              ? 'Honorários anuais'
              : periodMem === 'trimestral'
                ? 'Honorários trimestrais'
                : 'Honorários mensais'

          items.push({
            client_id: members[m].id,
            name: members[m].getString('name') || members[m].getString('email'),
            description: periodDesc,
            amount: amt,
          })
          totalAmount += amt
        }

        if (
          createInvoice(
            responsible.id,
            groupId,
            items,
            totalAmount,
            groupId.substring(0, 6),
            '',
            groupDueDay,
          )
        ) {
          count++
        }
      }

      for (var k = 0; k < individual.length; k++) {
        var client = individual[k]
        // Pilar 1: valor e vencimento herdam do contrato ativo (due_day),
        // fallback contract_value do usuario e dia 10.
        var indContract = findActiveContract(client.id)
        var amtInd = contractValue(indContract) || client.get('contract_value') || 0
        var indDueDay = contractDueDay(indContract)
        var periodInd = client.getString('billing_period') || 'mensal'
        var periodDescInd =
          periodInd === 'anual'
            ? 'Honorários anuais'
            : periodInd === 'trimestral'
              ? 'Honorários trimestrais'
              : 'Honorários mensais'

        var itemsInd = [
          {
            client_id: client.id,
            name: client.getString('name') || client.getString('email'),
            description: periodDescInd,
            amount: amtInd,
          },
        ]

        if (
          createInvoice(
            client.id,
            '',
            itemsInd,
            amtInd,
            client.id.substring(0, 6),
            indContract ? indContract.id : '',
            indDueDay,
          )
        ) {
          count++
        }
      }

      return e.json(200, {
        generated: count,
        message: count + ' faturas geradas para ' + refMonth + '/' + refYear,
      })
    } catch (err) {
      return e.json(500, { error: 'Erro ao gerar faturamento: ' + String(err) })
    }
  },
  $apis.requireAuth(),
)
