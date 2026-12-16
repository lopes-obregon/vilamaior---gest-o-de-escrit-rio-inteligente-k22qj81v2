// Rodada 1 da auditoria de 16/12/2026 — migration 0127 (idempotente, no-op em base vazia).
//
// U4: fecha tarefas de cobrança ("Cobrança Pendente", task_type =
// 'faturamento_pendente', status != 'concluido') cuja fatura vinculada do
// cliente já está PAGA ou CANCELADA. O fecho automático em tempo real já
// existe em invoice_status_sync.js (onRecordUpdate de invoices); aqui é a
// limpeza única do acervo existente.
//
// W1 (parte da causa): mensagens do WhatsApp gravadas 10–13x pela varredura
// do cron (causa raiz provada no banco: chaves de dedupe com separador 'T'
// vs ' ' nunca batiam). Esta migration NÃO apaga dados: apenas MARCA como
// lidas as duplicatas excedentes e deixa a exclusão definitiva a cargo do
// escritório — nenhum dado existente é apagado.
//
// Regras da casa: migrations idempotentes, nenhuma edição de migration antiga,
// nada de {} indexado por variável, aspas simples.

migrate(
  (app) => {
    // ------------------------- U4: fechar cobranças de faturas pagas/canceladas
    try {
      // Mapa cliente -> faturas pagas/canceladas (Object.create(null), nunca {})
      var paidOrCancelled = Object.create(null)
      var invoices = app.findRecordsByFilter(
        'invoices',
        'status = {:pago} || status = {:cancelado}',
        '',
        1000,
        0,
        { pago: 'pago', cancelado: 'cancelado' },
      )
      for (var i = 0; i < invoices.length; i++) {
        var inv = invoices[i]
        var cid = inv.getString('client_id')
        if (!cid) continue
        if (!paidOrCancelled[cid]) paidOrCancelled[cid] = true
      }

      var tasksCol = app.findCollectionByNameOrId('tasks')
      var tasks = app.findRecordsByFilter(
        'tasks',
        "task_type = 'faturamento_pendente' && status != 'concluido'",
        '',
        1000,
        0,
      )
      var closedCount = 0
      for (var t = 0; t < tasks.length; t++) {
        var task = tasks[t]
        var tcid = task.getString('client_id')
        if (!tcid || !paidOrCancelled[tcid]) continue

        // Fecho apenas se TODA fatura vencida em aberto deste cliente já foi
        // quitada/cancelada — se ainda existe fatura pendente/em_atraso vencida,
        // a cobrança continua válida.
        var todayStr = new Date().toISOString().slice(0, 10)
        var stillOverdue = app.findRecordsByFilter(
          'invoices',
          "client_id = {:cid} && (status = 'pendente' || status = 'em_atraso') && due_date != '' && due_date < {:today}",
          '',
          1,
          0,
          { cid: tcid, today: todayStr },
        )
        if (stillOverdue.length > 0) continue

        task.set('status', 'concluido')
        var prevDesc = task.getString('description') || ''
        if (prevDesc.indexOf('[Encerramento Automático]') === -1) {
          task.set(
            'description',
            prevDesc +
              '\n[Encerramento Automático] Fatura correspondente quitada/cancelada — limpeza única (migration 0127).',
          )
        }
        app.save(task)
        closedCount++
      }
      app.logger().info('migration 0127: tarefas de cobrança fechadas', 'count', closedCount)
    } catch (err) {
      app.logger().error('migration 0127 U4 falhou', 'error', String(err))
      throw err
    }

    // ------------------------- W1: marcar duplicatas excedentes como lidas
    try {
      var dupMsgs = app.findRecordsByFilter(
        'whatsapp_messages',
        "meta.message_id != '' && read = false && status = 'recebida'",
        '-created',
        1000,
        0,
      )
      var seen = Object.create(null)
      var flagged = 0
      for (var m = 0; m < dupMsgs.length; m++) {
        var msg = dupMsgs[m]
        var meta = msg.get('meta') || Object.create(null)
        var mid = String(meta.message_id || '')
        if (!mid) continue
        if (seen[mid]) {
          msg.set('read', true)
          app.save(msg)
          flagged++
        } else {
          seen[mid] = true
        }
      }
      app.logger().info('migration 0127: duplicatas whatsapp marcadas como lidas', 'count', flagged)
    } catch (err) {
      app.logger().error('migration 0127 W1 falhou', 'error', String(err))
      throw err
    }
  },
  (app) => {
    // Down: no-op — encerramento de tarefas não é reversível sem apagar dados.
  },
)
