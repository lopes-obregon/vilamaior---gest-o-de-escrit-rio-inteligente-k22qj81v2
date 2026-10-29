/**
 * invoice_status_sync.js
 *
 * Mantém a integridade entre o status de uma fatura (`invoices`) e a presença
 * de uma transação de receita (`transactions`, category_group = contract_revenue)
 * vinculada via `transaction_id`.
 *
 * Regra de negócio do módulo financeiro:
 *   - status "pago"     ⇔ existe uma transação de receita ATIVA vinculada.
 *   - status pendente / em_atraso / cancelado ⇔ a transação de receita
 *     vinculada (se houver) fica INATIVA (is_active = false), de modo que o
 *     valor NÃO conta como entrada/Realizado em lugar nenhum (cards, Saldo,
 *     gráfico Receita: Realizado vs Previsão).
 *
 * Assim, uma fatura pendente/atrasada JAMAIS vira entrada: ela só volta a
 * contar quando (e se) for marcada como "pago" novamente — caso em que a
 * transação é reativada (ou criada, quando não existe).
 *
 * O hook roda em onRecordUpdate (qualquer origem: API REST, painel admin,
 * outros hooks) e em onRecordCreate (faturas criadas diretamente pela API).
 *
 * IMPORTANTE: a lógica está duplicada inline em cada callback porque o JSVM
 * do PocketBase executa callbacks em um pool de VMs separado do registro, e
 * declarações top-level (funções/const/let) NÃO são acessíveis em runtime.
 */

onRecordCreate((e) => {
  if (e.collection?.name !== 'invoices') return e.next()

  var inv = e.record
  var txId = inv.getString('transaction_id')
  var paidDate = inv.getString('paid_date')
  var status = inv.getString('status')

  // C2: Recalcular status da fatura:
  // Se tem paid_date preenchido (ou transação ativa vinculada), deve ser 'pago'
  // Se não foi pago e não está cancelado: se due_date < hoje => 'em_atraso', senão 'pendente'
  if (paidDate && paidDate.trim() !== '') {
    if (status !== 'pago') {
      inv.set('status', 'pago')
      status = 'pago'
    }
  } else if (status !== 'pago' && status !== 'cancelado') {
    var rawDue = inv.getString('due_date') || ''
    var todayStr = new Date().toISOString().slice(0, 10)
    var dueStr = rawDue.length >= 10 ? rawDue.slice(0, 10) : ''
    if (dueStr && dueStr < todayStr) {
      if (status !== 'em_atraso') {
        inv.set('status', 'em_atraso')
        status = 'em_atraso'
      }
    } else {
      if (status !== 'pendente') {
        inv.set('status', 'pendente')
        status = 'pendente'
      }
    }
  }

  var isPaid = status === 'pago'

  if (isPaid) {
    if (txId) {
      try {
        var tx = $app.findRecordById('transactions', txId)
        if (!tx.getBool('is_active')) {
          tx.set('is_active', true)
          $app.save(tx)
        }
      } catch (_) {
        txId = ''
      }
    }
    if (!txId) {
      try {
        var txCol = $app.findCollectionByNameOrId('transactions')
        var newTx = new Record(txCol)
        if (!paidDate) {
          var dueDate = inv.getString('due_date')
          if (dueDate && dueDate.length >= 10) {
            paidDate = dueDate.slice(0, 10)
          } else {
            paidDate = new Date().toISOString().slice(0, 10)
          }
        }
        newTx.set('description', 'Recebimento - Fatura ' + inv.getString('invoice_number'))
        newTx.set('amount', inv.get('amount') || 0)
        newTx.set('type', 'entrada')
        newTx.set('date', paidDate)
        newTx.set('category', 'Honorarios')
        newTx.set('category_group', 'contract_revenue')
        newTx.set('account_type', 'pj')
        newTx.set('created_by', inv.getString('created_by') || '')
        newTx.set('is_active', true)
        $app.save(newTx)
        inv.set('transaction_id', newTx.id)
        if (!inv.getString('paid_date')) inv.set('paid_date', paidDate)
        $app.save(inv)
      } catch (err) {
        $app
          .logger()
          .error('invoice_status_sync create(create) tx failed', 'id', inv.id, 'error', String(err))
      }
    }
  } else {
    // pendente / em_atraso / cancelado -> desativa a transação vinculada.
    if (txId) {
      try {
        var tx2 = $app.findRecordById('transactions', txId)
        if (tx2.getBool('is_active') !== false) {
          tx2.set('is_active', false)
          $app.save(tx2)
        }
      } catch (err) {
        $app
          .logger()
          .error(
            'invoice_status_sync create deactivate tx failed',
            'id',
            inv.id,
            'error',
            String(err),
          )
      }
    }
  }

  return e.next()
}, 'invoices')

onRecordUpdate((e) => {
  if (e.collection?.name !== 'invoices') return e.next()

  var inv = e.record
  var txId = inv.getString('transaction_id')
  var paidDate = inv.getString('paid_date')
  var status = inv.getString('status')

  // C2: Toda baixa de pagamento ou alteração recalcula o status da fatura no mesmo ato:
  // Se tem paid_date preenchido (ou transação ativa vinculada), status DEVE ser 'pago'
  // Se não foi pago e não está cancelado: se due_date < hoje => 'em_atraso', senão 'pendente'
  if (paidDate && paidDate.trim() !== '') {
    if (status !== 'pago') {
      inv.set('status', 'pago')
      status = 'pago'
    }
  } else if (status !== 'pago' && status !== 'cancelado') {
    var rawDue = inv.getString('due_date') || ''
    var todayStr = new Date().toISOString().slice(0, 10)
    var dueStr = rawDue.length >= 10 ? rawDue.slice(0, 10) : ''
    if (dueStr && dueStr < todayStr) {
      if (status !== 'em_atraso') {
        inv.set('status', 'em_atraso')
        status = 'em_atraso'
      }
    } else {
      if (status !== 'pendente') {
        inv.set('status', 'pendente')
        status = 'pendente'
      }
    }
  }

  var isPaid = status === 'pago'

  if (isPaid) {
    if (txId) {
      try {
        var tx = $app.findRecordById('transactions', txId)
        if (!tx.getBool('is_active')) {
          tx.set('is_active', true)
          $app.save(tx)
        }
      } catch (_) {
        txId = ''
      }
    }
    if (!txId) {
      try {
        var txCol = $app.findCollectionByNameOrId('transactions')
        var newTx = new Record(txCol)
        if (!paidDate) {
          var dueDate = inv.getString('due_date')
          if (dueDate && dueDate.length >= 10) {
            paidDate = dueDate.slice(0, 10)
          } else {
            paidDate = new Date().toISOString().slice(0, 10)
          }
        }
        newTx.set('description', 'Recebimento - Fatura ' + inv.getString('invoice_number'))
        newTx.set('amount', inv.get('amount') || 0)
        newTx.set('type', 'entrada')
        newTx.set('date', paidDate)
        newTx.set('category', 'Honorarios')
        newTx.set('category_group', 'contract_revenue')
        newTx.set('account_type', 'pj')
        newTx.set('created_by', inv.getString('created_by') || '')
        newTx.set('is_active', true)
        $app.save(newTx)
        inv.set('transaction_id', newTx.id)
        if (!inv.getString('paid_date')) inv.set('paid_date', paidDate)
        $app.save(inv)
      } catch (err) {
        $app
          .logger()
          .error('invoice_status_sync update(create) tx failed', 'id', inv.id, 'error', String(err))
      }
    }
  } else {
    if (txId) {
      try {
        var tx2 = $app.findRecordById('transactions', txId)
        if (tx2.getBool('is_active') !== false) {
          tx2.set('is_active', false)
          $app.save(tx2)
        }
      } catch (err) {
        $app
          .logger()
          .error(
            'invoice_status_sync update deactivate tx failed',
            'id',
            inv.id,
            'error',
            String(err),
          )
      }
    }
  }

  // N3 + P3: Encerrar automaticamente a tarefa de cobrança quando a fatura for paga ou cancelada
  if (status === 'pago' || status === 'cancelado') {
    try {
      var clientId = inv.getString('client_id')
      if (clientId) {
        var relatedTasks = $app.findRecordsByFilter(
          'tasks',
          `client_id = {:cid} && (task_type = 'faturamento_pendente' || title ~ 'Cobrança Pendente') && status != 'concluido'`,
          '-created',
          20,
          0,
          { cid: clientId },
        )
        for (var i = 0; i < relatedTasks.length; i++) {
          var t = relatedTasks[i]
          t.set('status', 'concluido')
          var motivoStr = status === 'pago' ? 'paga' : 'cancelada'
          var prevDesc = t.getString('description') || ''
          t.set(
            'description',
            prevDesc +
              '\n[Encerramento Automático] Tarefa encerrada automaticamente pois a fatura correspondente foi ' +
              motivoStr +
              '.',
          )
          $app.save(t)
        }
      }
    } catch (taskErr) {
      $app
        .logger()
        .error('invoice_status_sync auto-close task failed', 'id', inv.id, 'error', String(taskErr))
    }
  }

  return e.next()
}, 'invoices')
