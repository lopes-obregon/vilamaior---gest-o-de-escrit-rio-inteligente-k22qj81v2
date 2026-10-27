// Migration temporária para disparar a execução dos 7 testes de aceite do WhatsApp webhook
migrate(
  (app) => {
    console.log('[migration_0090] Executando runner dos 7 testes de aceite do webhook...')

    // Disparar via HTTP local contra a rota do webhook
    const syntheticPhone = '55999999999999'
    const syntheticRemoteJid = `${syntheticPhone}@s.whatsapp.net`
    const syntheticPushName = 'Cliente Teste'
    const targetUrl = 'http://127.0.0.1:8090/backend/v1/whatsapp/webhook'

    const postWebhook = (payload) => {
      try {
        const res = $http.send({
          url: targetUrl,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          timeout: 15,
        })
        let json = null
        try {
          json = res.json || JSON.parse((res.raw || '').toString() || '{}')
        } catch (_) {}
        return {
          status: res.statusCode,
          body: json,
          raw: (res.raw || '').toString(),
        }
      } catch (err) {
        return {
          status: 0,
          error: err && err.message ? err.message : String(err),
        }
      }
    }

    // Limpeza prévia de registros do contato sintético
    try {
      const existingPms = app.findRecordsByFilter(
        'processed_messages',
        `remote_jid = '${syntheticRemoteJid}'`,
        '',
        100,
        0,
      )
      for (let i = 0; i < existingPms.length; i++) app.delete(existingPms[i])
      const existingConvs = app.findRecordsByFilter(
        'whatsapp_conversas',
        `telefone = '${syntheticPhone}'`,
        '',
        10,
        0,
      )
      for (let i = 0; i < existingConvs.length; i++) app.delete(existingConvs[i])
      const existingMsgs = app.findRecordsByFilter(
        'whatsapp_messages',
        `phone = '${syntheticPhone}'`,
        '',
        100,
        0,
      )
      for (let i = 0; i < existingMsgs.length; i++) app.delete(existingMsgs[i])
      const existingAppts = app.findRecordsByFilter(
        'appointments',
        `pauta_origem ~ '${syntheticPhone}'`,
        '',
        10,
        0,
      )
      for (let i = 0; i < existingAppts.length; i++) app.delete(existingAppts[i])
    } catch (_) {}

    const testResults = []

    // TESTE 1: Cliente manda "Gostaria de marcar uma reunião"
    const msgId1 = `TEST_MSG_1_${Date.now()}`
    const payload1 = {
      event: 'messages.upsert',
      data: {
        key: { id: msgId1, remoteJid: syntheticRemoteJid, fromMe: false },
        pushName: syntheticPushName,
        message: { conversation: 'Gostaria de marcar uma reunião' },
      },
    }
    const res1 = postWebhook(payload1)
    let conv1 = null
    let out1 = []
    try {
      const convs = app.findRecordsByFilter(
        'whatsapp_conversas',
        `telefone = '${syntheticPhone}'`,
        '',
        1,
        0,
      )
      if (convs.length > 0) conv1 = convs[0]
      out1 = app.findRecordsByFilter(
        'whatsapp_messages',
        `phone = '${syntheticPhone}' && direction = 'outbound'`,
        '-created',
        5,
        0,
      )
    } catch (_) {}

    const t1Passed =
      res1.status === 200 &&
      res1.body?.action === 'asked_schedule_details' &&
      out1.length === 1 &&
      out1[0].getString('content').includes('informe a data') &&
      conv1?.getString('etapa_atual') === 'aguardando_data'

    testResults.push({
      test: 1,
      name: 'Gostaria de marcar uma reunião -> pergunta data/hora/assunto',
      passed: t1Passed,
      outbound_text: out1.length > 0 ? out1[0].getString('content') : '',
      etapa: conv1?.getString('etapa_atual'),
      response: res1,
    })

    // Reset rate-limit timer for synthetic contact
    if (conv1) {
      try {
        conv1.set('ultima_msg_enviada_em', '2020-01-01T00:00:00.000Z')
        app.save(conv1)
      } catch (_) {}
    }

    // TESTE 2: Cliente responde "Hoje, às 9 horas, entrega de documentos fiscais e ajuste do sistema"
    const msgId2 = `TEST_MSG_2_${Date.now()}`
    const payload2 = {
      event: 'messages.upsert',
      data: {
        key: { id: msgId2, remoteJid: syntheticRemoteJid, fromMe: false },
        pushName: syntheticPushName,
        message: {
          conversation: 'Hoje, às 9 horas, entrega de documentos fiscais e ajuste do sistema',
        },
      },
    }
    const res2 = postWebhook(payload2)
    let conv2 = null
    let out2 = []
    let appts2 = []
    try {
      const convs2 = app.findRecordsByFilter(
        'whatsapp_conversas',
        `telefone = '${syntheticPhone}'`,
        '',
        1,
        0,
      )
      if (convs2.length > 0) conv2 = convs2[0]
      out2 = app.findRecordsByFilter(
        'whatsapp_messages',
        `phone = '${syntheticPhone}' && direction = 'outbound'`,
        '-created',
        5,
        0,
      )
      appts2 = app.findRecordsByFilter(
        'appointments',
        `pauta_origem ~ '${syntheticPhone}'`,
        '-created',
        5,
        0,
      )
    } catch (_) {}

    const expectedTextoFixo =
      'Perfeito, Cliente! Sua reunião para hoje às 09:00 sobre entrega de documentos fiscais e ajuste do sistema está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes.'
    const lastOut2 = out2.length > 0 ? out2[0].getString('content') : ''
    const appt2 = appts2.length > 0 ? appts2[0] : null

    const t2Passed =
      res2.status === 200 &&
      res2.body?.action === 'meeting_confirmed' &&
      lastOut2 === expectedTextoFixo &&
      appt2 !== null &&
      appt2.getString('status') === 'pendente' &&
      appt2.getString('pauta_origem').includes(syntheticPhone) &&
      conv2?.getString('etapa_atual') === 'reuniao_confirmada'

    testResults.push({
      test: 2,
      name: 'Confirmação com texto fixo exato + criação real de compromisso pendente',
      passed: t2Passed,
      outbound_text: lastOut2,
      expected_text: expectedTextoFixo,
      appointment_created: appt2
        ? {
            id: appt2.id,
            title: appt2.getString('title'),
            status: appt2.getString('status'),
            pauta_origem: appt2.getString('pauta_origem'),
          }
        : null,
      etapa: conv2?.getString('etapa_atual'),
      response: res2,
    })

    // TESTE 3: Sem nova mensagem do cliente -> silêncio total
    const outCountBefore = out2.length
    const out3 = app.findRecordsByFilter(
      'whatsapp_messages',
      `phone = '${syntheticPhone}' && direction = 'outbound'`,
      '-created',
      10,
      0,
    )
    const t3Passed = out3.length === outCountBefore

    testResults.push({
      test: 3,
      name: 'Sem nova mensagem do cliente -> silêncio total preservado',
      passed: t3Passed,
      outbound_count: out3.length,
    })

    // Reset rate-limit timer for synthetic contact
    if (conv2) {
      try {
        conv2.set('ultima_msg_enviada_em', '2020-01-01T00:00:00.000Z')
        app.save(conv2)
      } catch (_) {}
    }

    // TESTE 4: Cliente manda "obrigado"
    const msgId4 = `TEST_MSG_4_${Date.now()}`
    const payload4 = {
      event: 'messages.upsert',
      data: {
        key: { id: msgId4, remoteJid: syntheticRemoteJid, fromMe: false },
        pushName: syntheticPushName,
        message: { conversation: 'obrigado' },
      },
    }
    const res4 = postWebhook(payload4)
    let conv4 = null
    let out4 = []
    try {
      const convs4 = app.findRecordsByFilter(
        'whatsapp_conversas',
        `telefone = '${syntheticPhone}'`,
        '',
        1,
        0,
      )
      if (convs4.length > 0) conv4 = convs4[0]
      out4 = app.findRecordsByFilter(
        'whatsapp_messages',
        `phone = '${syntheticPhone}' && direction = 'outbound'`,
        '-created',
        5,
        0,
      )
    } catch (_) {}

    // Enviar agradecimento adicional para provar silêncio
    const res4b = postWebhook({
      event: 'messages.upsert',
      data: {
        key: { id: `TEST_MSG_4B_${Date.now()}`, remoteJid: syntheticRemoteJid, fromMe: false },
        pushName: syntheticPushName,
        message: { conversation: 'muito obrigado' },
      },
    })

    const t4Passed =
      res4.status === 200 &&
      res4.body?.action === 'gratitude_reply' &&
      out4[0].getString('content').toLowerCase().includes('por nada') &&
      conv4?.getString('etapa_atual') === 'agradecimento_respondido' &&
      res4b.body?.reason === 'gratitude_already_replied'

    testResults.push({
      test: 4,
      name: 'Cliente manda "obrigado" -> no máximo 1 resposta curta, depois silêncio',
      passed: t4Passed,
      outbound_text: out4[0]?.getString('content'),
      etapa: conv4?.getString('etapa_atual'),
      second_reply_ignored_reason: res4b.body?.reason,
    })

    // TESTE 5: O MESMO payload do teste 2 enviado 2 vezes (mesmo message_id)
    const res5 = postWebhook(payload2)
    let pmCount = 0
    try {
      const pms = app.findRecordsByFilter(
        'processed_messages',
        `message_id = '${msgId2}'`,
        '',
        10,
        0,
      )
      pmCount = pms.length
    } catch (_) {}

    const t5Passed =
      res5.status === 200 &&
      res5.body?.status === 'ignored' &&
      res5.body?.reason === 'duplicate_message_id' &&
      pmCount === 1

    testResults.push({
      test: 5,
      name: 'Mesmo payload do teste 2 re-enviado -> deduplicado via processed_messages',
      passed: t5Passed,
      response: res5,
      processed_messages_count: pmCount,
    })

    // TESTE 6: Payload com data.key.fromMe = true
    const payload6 = {
      event: 'messages.upsert',
      data: {
        key: { id: `TEST_MSG_6_${Date.now()}`, remoteJid: syntheticRemoteJid, fromMe: true },
        pushName: syntheticPushName,
        message: { conversation: 'Minha mensagem enviada' },
      },
    }
    const res6 = postWebhook(payload6)
    const t6Passed =
      res6.status === 200 && res6.body?.status === 'ignored' && res6.body?.reason === 'fromMe_true'

    testResults.push({
      test: 6,
      name: 'data.key.fromMe = true -> ignorado',
      passed: t6Passed,
      response: res6,
    })

    // TESTE 7: Payload com event diferente de messages.upsert ("connection.update")
    const payload7 = {
      event: 'connection.update',
      data: { state: 'open' },
    }
    const res7 = postWebhook(payload7)
    const t7Passed =
      res7.status === 200 &&
      res7.body?.status === 'ignored' &&
      res7.body?.reason === 'event_not_messages_upsert'

    testResults.push({
      test: 7,
      name: 'Event != messages.upsert -> ignorado',
      passed: t7Passed,
      response: res7,
    })

    // Gravar relatório em whatsapp_messages para consulta via db_query
    try {
      const msgCol = app.findCollectionByNameOrId('whatsapp_messages')
      const rec = new Record(msgCol)
      rec.set('phone', syntheticPhone)
      rec.set('content', 'ACCEPTE_TESTS_SUMMARY_RECORD')
      rec.set('direction', 'outbound')
      rec.set('status', 'sent')
      rec.set('meta', {
        executed_at: new Date().toISOString(),
        all_passed: testResults.every((t) => t.passed),
        results: testResults,
      })
      app.save(rec)
    } catch (saveErr) {
      console.error('[migration_0090] Erro ao salvar resumo:', saveErr)
    }

    console.log('[migration_0090] Fim dos 7 testes. Resultados:', JSON.stringify(testResults))
  },
  (app) => {},
)
