routerAdd(
  'POST',
  '/backend/v1/billing/generate',
  (e) => {
    try {
      var clients = $app.findRecordsByFilter(
        'users',
        "role = 'client' && contract_status = 'ativo' && contract_value > 0",
        'name',
        1000,
        0,
      )

      var grouped = {}
      var individual = []

      for (var i = 0; i < clients.length; i++) {
        var c = clients[i]
        var gid = c.getString('grupo_id')
        if (gid) {
          if (!grouped[gid]) grouped[gid] = []
          grouped[gid].push(c)
        } else {
          individual.push(c)
        }
      }

      var invoicesCol = $app.findCollectionByNameOrId('invoices')
      var now = new Date()
      var dueDate = new Date(now.getFullYear(), now.getMonth() + 1, 10).toISOString().slice(0, 10)
      var monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10)
      var count = 0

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

        var existing = $app.findRecordsByFilter(
          'invoices',
          'group_id = {:gid} && created >= {:start}',
          '',
          1,
          0,
          { gid: groupId, start: monthStart },
        )
        if (existing.length > 0) continue

        var items = []
        var totalAmount = 0
        for (var m = 0; m < members.length; m++) {
          var amt = members[m].get('contract_value') || 0
          items.push({
            client_id: members[m].id,
            name: members[m].getString('name') || members[m].getString('email'),
            description: 'Honorarios mensais',
            amount: amt,
          })
          totalAmount += amt
        }

        var inv = new Record(invoicesCol)
        inv.set(
          'invoice_number',
          'FAT-' +
            now.getFullYear() +
            String(now.getMonth() + 1).padStart(2, '0') +
            '-' +
            groupId.substring(0, 6),
        )
        inv.set('client_id', responsible.id)
        inv.set('group_id', groupId)
        inv.set('amount', totalAmount)
        inv.set('due_date', dueDate)
        inv.set('status', 'pendente')
        inv.set('items', JSON.stringify(items))
        inv.set('created_by', e.auth ? e.auth.id : '')
        $app.save(inv)
        count++
      }

      for (var k = 0; k < individual.length; k++) {
        var client = individual[k]
        var exist = $app.findRecordsByFilter(
          'invoices',
          'client_id = {:cid} && created >= {:start}',
          '',
          1,
          0,
          { cid: client.id, start: monthStart },
        )
        if (exist.length > 0) continue

        var amtInd = client.get('contract_value') || 0
        var itemsInd = [
          {
            client_id: client.id,
            name: client.getString('name') || client.getString('email'),
            description: 'Honorarios mensais',
            amount: amtInd,
          },
        ]

        var invInd = new Record(invoicesCol)
        invInd.set(
          'invoice_number',
          'FAT-' +
            now.getFullYear() +
            String(now.getMonth() + 1).padStart(2, '0') +
            '-' +
            client.id.substring(0, 6),
        )
        invInd.set('client_id', client.id)
        invInd.set('amount', amtInd)
        invInd.set('due_date', dueDate)
        invInd.set('status', 'pendente')
        invInd.set('items', JSON.stringify(itemsInd))
        invInd.set('created_by', e.auth ? e.auth.id : '')
        $app.save(invInd)
        count++
      }

      return e.json(200, { generated: count, message: count + ' faturas geradas' })
    } catch (err) {
      return e.json(500, { error: 'Erro ao gerar faturamento: ' + String(err) })
    }
  },
  $apis.requireAuth(),
)
