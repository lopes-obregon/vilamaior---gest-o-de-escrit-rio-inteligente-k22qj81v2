cronAdd('generate_fixed_expenses', '0 6 * * *', () => {
  try {
    var templates = $app.findRecordsByFilter(
      'transactions',
      'category_group = ' +
        "'fixed_expense' && is_active = true && (parent_transaction_id = null || parent_transaction_id = '')",
      '',
      1000,
      0,
    )
    if (templates.length === 0) return

    // Carrega UMA vez todas as transações de contas fixas para montar o grau
    // de parentesco (template -> instancia -> renovacao da instancia...).
    // A checagem antiga ancorava só em parent_transaction_id = template.id e
    // não via a corrente (renovacoes apontam para a parcela paga anterior),
    // o que recriava parcelas de meses já existentes (duplicatas U5).
    var allFixed = []
    var offset = 0
    while (true) {
      var batch = $app.findRecordsByFilter(
        'transactions',
        'category_group = ' + "'fixed_expense'",
        '',
        500,
        offset,
      )
      if (!batch || batch.length === 0) break
      for (var b = 0; b < batch.length; b++) allFixed.push(batch[b])
      if (batch.length < 500) break
      offset += 500
    }

    // childrenMap: parent id -> array de filhos (Object.create(null), nunca {})
    var childrenMap = Object.create(null)
    for (var c = 0; c < allFixed.length; c++) {
      var rec = allFixed[c]
      var pid = rec.getString('parent_transaction_id')
      if (!pid) continue
      if (!childrenMap[pid]) childrenMap[pid] = []
      childrenMap[pid].push(rec)
    }

    var txCol = $app.findCollectionByNameOrId('transactions')
    var now = new Date()
    var year = now.getFullYear()

    for (var i = 0; i < templates.length; i++) {
      var template = templates[i]
      var templateDateStr = template.getString('date')
      var templateDate = templateDateStr ? new Date(templateDateStr) : now
      var dueDay = templateDate.getDate()
      if (dueDay > 28) dueDay = 28

      // Meses já ocupados por QUALQUER transação da mesma corrente da conta:
      // template + todos os descendentes (via parent_transaction_id).
      var occupied = Object.create(null)
      var rootDateStr = template.getString('date')
      if (rootDateStr) occupied[String(rootDateStr).slice(0, 7)] = true
      var frontier = [template.id]
      var guard = 0
      while (frontier.length > 0 && guard < 60) {
        guard++
        var next = []
        for (var f = 0; f < frontier.length; f++) {
          var kids = childrenMap[frontier[f]] || []
          for (var k = 0; k < kids.length; k++) {
            var kid = kids[k]
            var kidDate = kid.getString('date')
            if (kidDate) occupied[String(kidDate).slice(0, 7)] = true
            next.push(kid.id)
          }
        }
        frontier = next
      }

      for (var month = 0; month < 12; month++) {
        var instanceDate = new Date(Date.UTC(year, month, dueDay, 0, 0, 0))
        var datePrefix = instanceDate.toISOString().slice(0, 10)
        var comp = datePrefix.slice(0, 7) // YYYY-MM

        // Pula o mês se a conta fixa já tiver transação nele (qualquer elo da corrente)
        if (occupied[comp]) continue

        // Dupla verificação defensiva por source_hash (índice único é o último guarda)
        var sourceHash = 'fixed_' + template.id + '_' + comp
        var existing = $app.findRecordsByFilter('transactions', 'source_hash = {:sh}', '', 1, 0, {
          sh: sourceHash,
        })
        if (existing.length > 0) continue

        var inst = new Record(txCol)
        inst.set('description', template.getString('description'))
        inst.set('amount', template.get('amount') || 0)
        inst.set('type', 'saida')
        inst.set('date', datePrefix + ' 00:00:00.000Z')
        inst.set('category', template.getString('category') || 'Custo')
        inst.set('category_group', 'fixed_expense')
        inst.set('account_type', template.getString('account_type') || 'pj')
        inst.set('frequency', template.getString('frequency') || 'mensal')
        inst.set('is_active', true)
        inst.set('parent_transaction_id', template.id)
        inst.set('source_hash', sourceHash)
        inst.set('created_by', template.getString('created_by'))
        $app.save(inst)
      }
    }
  } catch (err) {
    $app.logger().error('generate_fixed_expenses failed', 'error', String(err))
  }
})
