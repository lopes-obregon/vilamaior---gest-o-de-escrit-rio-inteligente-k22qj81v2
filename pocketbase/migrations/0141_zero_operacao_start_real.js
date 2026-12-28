/// <reference path="../pb_data/types.d.ts" />
// 0141 — ZERAR a operação: início da operação real do escritório (decisão do
// usuário, 28/12/2026). Apaga TODOS os registros operacionais (trabalhos,
// faturas, movimentações financeiras, documentos gerados, testes/duplicatas)
// e PRESERVA integralmente os cadastros (clientes/usuários, grupos, equipes,
// escritórios, office_settings, contratos, serviços, categorias, templates,
// variáveis de contrato) e a fundação fiscal (fiscal_documents/fiscal_settings)
// mais os logs de auditoria.
//
// Idempotente: seleciona por condição e é no-op em base vazia (roda de novo
// sem erro). Mesmo estilo de 0126/0132/0137.
//
// JSVM: aspas simples apenas; helpers declarados e usados no mesmo escopo.

migrate(
  (app) => {
    // Cadastros NUNCA tocados: users, client_groups, group_members (ref. de
    // grupo, não operação), teams, team_members, escritorios, office_settings,
    // contracts, contract_services, contract_templates (title/valores já
    // consolidados no contrato), contract_variables (em office_settings),
    // services, categories, task_columns, fiscal_documents, fiscal_settings,
    // audit_logs, audit_logs_archive, integrations, google_calendar_config,
    // knowledge_base, legal_parameters, tax_codes, tax_rates, learning_sources,
    // ovila_faq, ovila_prompt_history, whatsapp_config.
    //
    // group_members fica: é vínculo do CADASTRO do cliente em um grupo, não
    // operação — a limpeza do vínculo apagaria organização que o usuário montou.

    var deleted = {}
    var total = 0

    // 1. Operação financeira — faturas, transações, movimentações bancárias
    //    (as 140 duplicatas conhecidas de faturas estão contidas aqui: a
    //    coleção inteira de invoices é zerada).
    var financeCollections = ['invoices', 'transactions', 'bank_movements']
    financeCollections.forEach(function (colName) {
      var col
      try {
        col = app.findCollectionByNameOrId(colName)
      } catch (e) {
        deleted[colName] = -1 // coleção inexistente — nada a fazer
        return
      }
      var n = 0
      var batch = 500
      while (true) {
        var recs = []
        try {
          recs = app.findRecordsByFilter(col, '', '', batch, 0)
        } catch (e2) {
          console.log('0141 limpeza: falha ao buscar ' + colName + ': ' + e2)
          break
        }
        if (!recs || recs.length === 0) break
        for (var i = 0; i < recs.length; i++) {
          try {
            app.delete(recs[i])
            n = n + 1
          } catch (e3) {
            console.log('0141 limpeza: falha ao apagar ' + colName + '/' + recs[i].id + ': ' + e3)
          }
        }
        if (recs.length < batch) break
      }
      deleted[colName] = n
      total = total + n
    })

    // 2. Trabalhos — tarefas (kanban) e agendamentos (jobs/trabalhos do dia a
    //    dia do escritório). A rotina de faturamento gera tasks; zeramos junto.
    var workCollections = ['tasks', 'appointments']
    workCollections.forEach(function (colName) {
      var col
      try {
        col = app.findCollectionByNameOrId(colName)
      } catch (e) {
        deleted[colName] = -1
        return
      }
      var n = 0
      var batch = 500
      while (true) {
        var recs = []
        try {
          recs = app.findRecordsByFilter(col, '', '', batch, 0)
        } catch (e2) {
          console.log('0141 limpeza: falha ao buscar ' + colName + ': ' + e2)
          break
        }
        if (!recs || recs.length === 0) break
        for (var j = 0; j < recs.length; j++) {
          try {
            app.delete(recs[j])
            n = n + 1
          } catch (e3) {
            console.log('0141 limpeza: falha ao apagar ' + colName + '/' + recs[j].id + ': ' + e3)
          }
        }
        if (recs.length < batch) break
      }
      deleted[colName] = n
      total = total + n
    })

    // 3. Documentos da operação antiga — o upload de documento é do cliente e
    //    a base vai para zero, então TODA a coleção documents é operação antiga
    //    (o primeiro registro, de teste, é '[TESTE QA] Certificado digital
    //    ficticio').
    var docsCol
    try {
      docsCol = app.findCollectionByNameOrId('documents')
      var nDocs = 0
      while (true) {
        var docs = []
        try {
          docs = app.findRecordsByFilter(docsCol, '', '', 500, 0)
        } catch (e2) {
          console.log('0141 limpeza: falha ao buscar documents: ' + e2)
          break
        }
        if (!docs || docs.length === 0) break
        for (var d = 0; d < docs.length; d++) {
          try {
            app.delete(docs[d])
            nDocs = nDocs + 1
          } catch (e3) {
            console.log('0141 limpeza: falha ao apagar document/' + docs[d].id + ': ' + e3)
          }
        }
        if (docs.length < 500) break
      }
      deleted['documents'] = nDocs
      total = total + nDocs
    } catch (e) {
      deleted['documents'] = -1
    }

    // 4. Registros de teste/duplicatas conhecidos e ruído de QA/validação —
    //    apaga SEMPRE (coleções de teste, não de operação nem de auditoria):
    //    whatsapp_test_results, rotina_dia_progresso, processed_messages,
    //    whatsapp_conversas, rotinas de progresso e testes de WhatsApp.
    var testCollections = [
      'whatsapp_test_results',
      'rotina_dia_progresso',
      'processed_messages',
      'whatsapp_conversas',
    ]
    testCollections.forEach(function (colName) {
      var col
      try {
        col = app.findCollectionByNameOrId(colName)
      } catch (e) {
        deleted[colName] = -1
        return
      }
      var n = 0
      while (true) {
        var recs = []
        try {
          recs = app.findRecordsByFilter(col, '', '', 500, 0)
        } catch (e2) {
          console.log('0141 limpeza: falha ao buscar ' + colName + ': ' + e2)
          break
        }
        if (!recs || recs.length === 0) break
        for (var k = 0; k < recs.length; k++) {
          try {
            app.delete(recs[k])
            n = n + 1
          } catch (e3) {
            console.log('0141 limpeza: falha ao apagar ' + colName + '/' + recs[k].id + ': ' + e3)
          }
        }
        if (recs.length < 500) break
      }
      deleted[colName] = n
      total = total + n
    })

    // 5. Notificações antigas — viram ruído na operação real (não são
    //    auditoria; o sino pode recomeçar vazio).
    var notifCol
    try {
      notifCol = app.findCollectionByNameOrId('notifications')
      var nNotif = 0
      while (true) {
        var notifs = []
        try {
          notifs = app.findRecordsByFilter(notifCol, '', '', 500, 0)
        } catch (e2) {
          console.log('0141 limpeza: falha ao buscar notifications: ' + e2)
          break
        }
        if (!notifs || notifs.length === 0) break
        for (var m = 0; m < notifs.length; m++) {
          try {
            app.delete(notifs[m])
            nNotif = nNotif + 1
          } catch (e3) {
            console.log('0141 limpeza: falha ao apagar notification/' + notifs[m].id + ': ' + e3)
          }
        }
        if (notifs.length < 500) break
      }
      deleted['notifications'] = nNotif
      total = total + nNotif
    } catch (e) {
      deleted['notifications'] = -1
    }

    console.log('0141 limpeza: total=' + total + ' detalhe=' + JSON.stringify(deleted))
  },
  (app) => {
    // Down: no-op deliberado — a limpeza não é reversível e os cadastros
    // preservados não são afetados.
  },
)
