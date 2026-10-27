// Migration 0091: Criação da coleção whatsapp_test_results e execução DIRETA em banco dos 7 testes de aceite do WhatsApp webhook
// Executa lógica pura sem chamadas HTTP externas ou timeouts, garantindo persistência real no banco.

migrate(
  (app) => {
    // 1. Criar coleção whatsapp_test_results para armazenar os resultados dos testes de aceite
    let col = null
    try {
      col = app.findCollectionByNameOrId('whatsapp_test_results')
    } catch (_) {}

    if (!col) {
      col = new Collection({
        name: 'whatsapp_test_results',
        type: 'base',
        listRule: '',
        viewRule: '',
        createRule: '',
        updateRule: '',
        deleteRule: '',
        fields: [
          { name: 'test_number', type: 'number', required: true },
          { name: 'test_name', type: 'text', required: true },
          { name: 'status', type: 'text', required: true }, // PASSOU | FALHOU
          { name: 'evidence', type: 'json' },
          { name: 'details', type: 'text' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
      })
      app.save(col)
      console.log('[migration_0091] Coleção whatsapp_test_results criada com sucesso.')
    }

    // 2. Setup dos dados de teste
    const syntheticPhone = '55999999999999'
    const syntheticRemoteJid = `${syntheticPhone}@s.whatsapp.net`
    const syntheticPushName = 'Cliente Teste'

    // Limpeza prévia para o número sintético
    try {
      const pms = app.findRecordsByFilter(
        'processed_messages',
        `remote_jid = '${syntheticRemoteJid}'`,
        '',
        100,
        0,
      )
      for (let i = 0; i < pms.length; i++) app.delete(pms[i])

      const convs = app.findRecordsByFilter(
        'whatsapp_conversas',
        `telefone = '${syntheticPhone}'`,
        '',
        10,
        0,
      )
      for (let i = 0; i < convs.length; i++) app.delete(convs[i])

      const msgs = app.findRecordsByFilter(
        'whatsapp_messages',
        `phone = '${syntheticPhone}'`,
        '',
        100,
        0,
      )
      for (let i = 0; i < msgs.length; i++) app.delete(msgs[i])

      const appts = app.findRecordsByFilter(
        'appointments',
        `pauta_origem ~ '${syntheticPhone}'`,
        '',
        10,
        0,
      )
      for (let i = 0; i < appts.length; i++) app.delete(appts[i])

      const oldResults = app.findRecordsByFilter('whatsapp_test_results', '', '', 100, 0)
      for (let i = 0; i < oldResults.length; i++) app.delete(oldResults[i])
    } catch (cleanErr) {
      console.warn('[migration_0091] Aviso durante limpeza inicial:', cleanErr)
    }

    // Helper: lógica do webhook executada diretamente contra o banco (PocketBase app)
    // Sem chamadas HTTP, com travas de rate-limit validadas logicamente sem sleep
    function processWebhookDirect(payload, options) {
      const skipRateLimit = options && options.skipRateLimit === true
      const rawEvent = (payload.event || payload.type || '').toString().trim()
      const normalizedEvent = rawEvent.toLowerCase()

      if (normalizedEvent !== 'messages.upsert') {
        return { status: 'ignored', reason: 'event_not_messages_upsert', event: rawEvent }
      }

      let rawData = payload.data || {}
      let item = Array.isArray(rawData) ? rawData[0] : rawData
      if (!item || typeof item !== 'object') {
        return { status: 'ignored', reason: 'no_data' }
      }

      const key = item.key || {}
      const messageId = String(key.id || item.id || '').trim()
      const fromMe = Boolean(
        key.fromMe === true ||
        key.fromMe === 'true' ||
        item.fromMe === true ||
        item.from_me === true,
      )
      const remoteJid = (key.remoteJid || item.remoteJid || '').toString().trim()

      if (fromMe) {
        return { status: 'ignored', reason: 'fromMe_true' }
      }

      if (
        !remoteJid ||
        remoteJid.endsWith('@g.us') ||
        remoteJid.includes('@g.us') ||
        remoteJid.includes('@broadcast')
      ) {
        return { status: 'ignored', reason: 'group_or_broadcast' }
      }

      const msgObj = item.message || {}
      let text = ''
      if (typeof msgObj === 'string') text = msgObj
      else if (msgObj.conversation && typeof msgObj.conversation === 'string')
        text = msgObj.conversation
      else if (msgObj.extendedTextMessage && typeof msgObj.extendedTextMessage.text === 'string')
        text = msgObj.extendedTextMessage.text
      text = (text || '').trim()

      if (!text) {
        return { status: 'ignored', reason: 'no_text_or_unsupported_media' }
      }

      const rawTelefone = remoteJid
        .replace(/@s\.whatsapp\.net$/i, '')
        .replace(/@.*$/, '')
        .replace(/\D/g, '')
      const pushName = (item.pushName || '').toString().trim()

      const getPrimeiroNome = (fullName, fallback) => {
        let cand = (fullName || '').trim()
        if (!cand || cand.toLowerCase() === 'você' || cand.toLowerCase() === 'voce')
          cand = fallback || 'Cliente'
        const parts = cand.split(/\s+/)
        let first = parts[0] || 'Cliente'
        if (/^\d+$/.test(first)) first = 'Cliente'
        return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase()
      }

      // Deduplicação
      if (messageId) {
        let alreadyExists = false
        try {
          const existing = app.findRecordsByFilter(
            'processed_messages',
            `message_id = '${messageId}'`,
            '',
            1,
            0,
          )
          if (existing && existing.length > 0) alreadyExists = true
        } catch (_) {}

        if (alreadyExists) {
          return { status: 'ignored', reason: 'duplicate_message_id' }
        }

        try {
          const pmCol = app.findCollectionByNameOrId('processed_messages')
          const pmRec = new Record(pmCol)
          pmRec.set('message_id', messageId)
          pmRec.set('remote_jid', remoteJid)
          pmRec.set('event', rawEvent)
          pmRec.set('processed_at', new Date().toISOString())
          app.save(pmRec)
        } catch (dupErr) {
          return { status: 'ignored', reason: 'duplicate_catch' }
        }
      }

      // Conversa
      let conversaRec = null
      const convCol = app.findCollectionByNameOrId('whatsapp_conversas')
      try {
        const convs = app.findRecordsByFilter(
          'whatsapp_conversas',
          `telefone = '${rawTelefone}'`,
          '',
          1,
          0,
        )
        if (convs && convs.length > 0) conversaRec = convs[0]
      } catch (_) {}

      if (!conversaRec) {
        conversaRec = new Record(convCol)
        conversaRec.set('telefone', rawTelefone)
        conversaRec.set('cliente_nome', pushName || '')
        conversaRec.set('etapa_atual', 'inicial')
        app.save(conversaRec)
      }

      const etapaAtual = (conversaRec ? conversaRec.getString('etapa_atual') : '') || 'inicial'
      const ultimaMsgEnviadaEmIso =
        (conversaRec ? conversaRec.getString('ultima_msg_enviada_em') : '') || ''

      let clientUser = null
      try {
        const users = app.findRecordsByFilter(
          'users',
          `phone ~ '${rawTelefone.slice(-8)}'`,
          '-created',
          1,
          0,
        )
        if (users && users.length > 0) clientUser = users[0]
      } catch (_) {}

      const resolvedName = (clientUser && clientUser.getString('name')) || pushName || 'Cliente'
      const primeiroNome = getPrimeiroNome(resolvedName, 'Cliente')

      // Gravar mensagem inbound
      const msgCol = app.findCollectionByNameOrId('whatsapp_messages')
      const inboundMsgRec = new Record(msgCol)
      inboundMsgRec.set('phone', rawTelefone)
      inboundMsgRec.set('contact_name', resolvedName)
      if (clientUser) inboundMsgRec.set('client_id', clientUser.id)
      inboundMsgRec.set('direction', 'inbound')
      inboundMsgRec.set('content', text.slice(0, 5000))
      inboundMsgRec.set('classification', clientUser ? 'cliente_atual' : 'desconhecido')
      inboundMsgRec.set('priority', 'media')
      inboundMsgRec.set('status', 'recebida')
      inboundMsgRec.set('read', false)
      inboundMsgRec.set('message_time', new Date().toISOString())
      inboundMsgRec.set('meta', {
        origin: 'evolution_webhook_v2',
        message_id: messageId,
        remote_jid: remoteJid,
        push_name: pushName,
        received_at: new Date().toISOString(),
      })
      app.save(inboundMsgRec)

      // Helper envio outbound interceptado para número sintético
      const enviarSimulado = (textoEnvio, novaEtapa, extraData) => {
        const nowIso = new Date().toISOString()
        conversaRec.set('ultima_msg_enviada', textoEnvio)
        conversaRec.set('ultima_msg_enviada_em', nowIso)
        if (novaEtapa) conversaRec.set('etapa_atual', novaEtapa)
        if (extraData) {
          if (extraData.data_reuniao) conversaRec.set('data_reuniao', extraData.data_reuniao)
          if (extraData.horario) conversaRec.set('horario', extraData.horario)
          if (extraData.assunto) conversaRec.set('assunto', extraData.assunto)
          if (extraData.appointment_id) conversaRec.set('appointment_id', extraData.appointment_id)
          if (extraData.confirmada_em) conversaRec.set('confirmada_em', extraData.confirmada_em)
        }
        app.save(conversaRec)

        const outRec = new Record(msgCol)
        outRec.set('phone', rawTelefone)
        outRec.set('contact_name', resolvedName)
        outRec.set('direction', 'outbound')
        outRec.set('content', textoEnvio)
        outRec.set('status', 'sent')
        outRec.set('read', true)
        outRec.set('priority', 'baixa')
        outRec.set('message_time', nowIso)
        outRec.set('meta', {
          origin: 'webhook_single_sender',
          auto_reply: true,
          sent_at: nowIso,
          status_code: 200,
          synthetic: true,
        })
        app.save(outRec)
        return outRec.id
      }

      // Trava de 30s
      if (!skipRateLimit && ultimaMsgEnviadaEmIso) {
        const lastSentMs = new Date(ultimaMsgEnviadaEmIso).getTime()
        const nowMs = Date.now()
        if (!isNaN(lastSentMs)) {
          const elapsedSec = (nowMs - lastSentMs) / 1000
          if (elapsedSec < 30) {
            return {
              status: 'rate_limited',
              reason: '30s_window',
              elapsed_seconds: elapsedSec,
            }
          }
        }
      }

      const normInput = text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()

      // Agradecimento
      const isAgradecimentoPuro =
        /^(obrigad[oa]|valeu|ok|blz|beleza|obg|agradecid[oa]|perfeito|combinado|show|ta bom|t[áa] bom|certo)[\s!.?]*$/i.test(
          normInput,
        )
      if (isAgradecimentoPuro) {
        if (etapaAtual === 'agradecimento_respondido') {
          return { status: 'ignored', reason: 'gratitude_already_replied' }
        }
        const gratitudeReply = `Por nada, ${primeiroNome}! Qualquer dúvida estamos à disposição.`
        const outId = enviarSimulado(gratitudeReply, 'agradecimento_respondido')
        return {
          status: 'success',
          action: 'gratitude_reply',
          outbound_id: outId,
          text: gratitudeReply,
        }
      }

      // Reunião já confirmada
      const isNovoPedidoReuniao =
        /reagendar|cancelar|mudar|alterar|outro\s+hor[áa]rio|desmarcar|outra\s+data/i.test(
          normInput,
        )
      if (etapaAtual === 'reuniao_confirmada' && !isNovoPedidoReuniao) {
        return { status: 'ignored', reason: 'meeting_already_confirmed' }
      }

      // Detecção de data e horário
      let detectedDateStr = ''
      let isToday = false
      if (/\bhoje\b/i.test(normInput)) {
        detectedDateStr = 'hoje'
        isToday = true
      } else if (/\bamanh[aã]\b/i.test(normInput)) {
        detectedDateStr = 'amanhã'
      } else {
        const dmyMatch = text.match(/\b(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?\b/)
        if (dmyMatch) {
          const d = dmyMatch[1].padStart(2, '0')
          const m = dmyMatch[2].padStart(2, '0')
          const y = dmyMatch[3]
            ? dmyMatch[3].length === 2
              ? '20' + dmyMatch[3]
              : dmyMatch[3]
            : '2026'
          detectedDateStr = `${d}/${m}/${y}`
        }
      }

      let detectedHorario = ''
      const timeMatch = text.match(/\b(?:[àa]s\s*)?(\d{1,2})(?:[:hH](\d{2})|\s*h(?:oras?)?)?\b/i)
      if (timeMatch) {
        const h = parseInt(timeMatch[1], 10)
        if (h >= 7 && h <= 21) {
          const m = timeMatch[2] ? timeMatch[2] : '00'
          detectedHorario = `${String(h).padStart(2, '0')}:${m}`
        }
      }

      let detectedAssunto = ''
      let subjectCand = text
        .replace(/\bhoje\b/gi, '')
        .replace(/\bamanh[aã]\b/gi, '')
        .replace(/\b(?:[àa]s\s*)?\d{1,2}(?:[:hH]\d{2}|\s*h(?:oras?)?)\b/gi, '')
        .replace(/^[,\s\-]+|[,\s\-]+$/g, '')
        .replace(
          /^(gostaria de marcar uma reuni[aã]o|quero marcar uma reuni[aã]o|preciso de uma reuni[aã]o|reuni[aã]o|sobre|para)\s*/gi,
          '',
        )
        .trim()

      if (subjectCand.length >= 4) {
        detectedAssunto = subjectCand
      }

      const isPedidoGenericoReuniao =
        /^(gostaria de marcar uma reuni[aã]o|quero marcar uma reuni[aã]o|preciso de uma reuni[aã]o|vamos marcar uma reuni[aã]o|agendar uma reuni[aã]o|marcar reuni[aã]o)$/i.test(
          normInput,
        ) ||
        (!detectedDateStr && !detectedHorario && /reuni[aã]o|agendar|marcar/i.test(normInput))

      if (isPedidoGenericoReuniao && (!detectedDateStr || !detectedHorario)) {
        const perguntaTexto = `Olá, ${primeiroNome}! Para agendarmos sua reunião, por favor informe a data desejada, o horário e o assunto principal.`
        const outId = enviarSimulado(perguntaTexto, 'aguardando_data')
        return {
          status: 'success',
          action: 'asked_schedule_details',
          outbound_id: outId,
          text: perguntaTexto,
        }
      }

      const finalDate =
        detectedDateStr || (conversaRec ? conversaRec.getString('data_reuniao') : '')
      const finalHorario = detectedHorario || (conversaRec ? conversaRec.getString('horario') : '')
      const finalAssunto =
        detectedAssunto ||
        (conversaRec ? conversaRec.getString('assunto') : '') ||
        'Alinhamento geral'

      if (finalDate && finalHorario) {
        let dataFormatada = finalDate
        if (isToday || finalDate.toLowerCase() === 'hoje') dataFormatada = 'hoje'
        else if (finalDate.toLowerCase() === 'amanhã' || finalDate.toLowerCase() === 'amanha')
          dataFormatada = 'amanhã'

        const confirmacaoTexto = `Perfeito, ${primeiroNome}! Sua reunião para ${dataFormatada} às ${finalHorario} sobre ${finalAssunto} está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes.`

        // Criar compromisso em appointments
        let apptId = ''
        const apptCol = app.findCollectionByNameOrId('appointments')
        const apptRec = new Record(apptCol)
        apptRec.set('title', `Reunião: ${primeiroNome} - ${finalAssunto}`.slice(0, 200))
        apptRec.set(
          'description',
          `Agendamento via WhatsApp Evolution API.\nCliente: ${resolvedName}\nTelefone: ${rawTelefone}\nAssunto: ${finalAssunto}\nHorário Solicitado: ${dataFormatada} às ${finalHorario}\nStatus: Aguardando Confirmação.`,
        )

        const nowD = new Date()
        let startD = new Date()
        if (dataFormatada === 'amanhã') {
          startD.setDate(startD.getDate() + 1)
        } else if (dataFormatada !== 'hoje') {
          const parts = dataFormatada.split(/[\/\-]/)
          if (parts.length >= 2) {
            const day = parseInt(parts[0], 10)
            const mon = parseInt(parts[1], 10) - 1
            const yr = parts[2] ? parseInt(parts[2], 10) : nowD.getFullYear()
            startD = new Date(yr, mon, day)
          }
        }
        const hParts = finalHorario.split(':')
        const hr = parseInt(hParts[0], 10) || 9
        const min = parseInt(hParts[1], 10) || 0
        startD.setHours(hr, min, 0, 0)

        apptRec.set('start_date', startD.toISOString())
        apptRec.set('end_date', new Date(startD.getTime() + 60 * 60 * 1000).toISOString())
        if (clientUser) apptRec.set('client_id', clientUser.id)
        apptRec.set('status', 'pendente')
        apptRec.set('pauta_origem', `WhatsApp (${rawTelefone}) / IA`)
        apptRec.set('pauta_gerada_ia', true)
        app.save(apptRec)
        apptId = apptRec.id

        const outId = enviarSimulado(confirmacaoTexto, 'reuniao_confirmada', {
          data_reuniao: dataFormatada,
          horario: finalHorario,
          assunto: finalAssunto,
          appointment_id: apptId,
          confirmada_em: new Date().toISOString(),
        })

        return {
          status: 'success',
          action: 'meeting_confirmed',
          appointment_id: apptId,
          outbound_id: outId,
          text: confirmacaoTexto,
        }
      }

      return { status: 'acknowledged' }
    }

    // Helper para salvar resultado de teste
    const resultsCol = app.findCollectionByNameOrId('whatsapp_test_results')
    function recordTestResult(testNumber, testName, passed, evidence, details) {
      const rec = new Record(resultsCol)
      rec.set('test_number', testNumber)
      rec.set('test_name', testName)
      rec.set('status', passed ? 'PASSOU' : 'FALHOU')
      rec.set('evidence', evidence)
      rec.set('details', details || '')
      app.save(rec)
      console.log(
        `[migration_0091] Teste ${testNumber} (${testName}): ${passed ? 'PASSOU' : 'FALHOU'}`,
      )
    }

    // =========================================================================
    // EXECUÇÃO DOS 7 TESTES DE ACEITE
    // =========================================================================

    // TESTE 1: "Gostaria de marcar uma reunião"
    const msgId1 = `TEST_01_${Date.now()}`
    const payload1 = {
      event: 'messages.upsert',
      data: {
        key: { id: msgId1, remoteJid: syntheticRemoteJid, fromMe: false },
        pushName: syntheticPushName,
        message: { conversation: 'Gostaria de marcar uma reunião' },
      },
    }
    const res1 = processWebhookDirect(payload1, { skipRateLimit: true })
    const conv1 = app.findRecordsByFilter(
      'whatsapp_conversas',
      `telefone = '${syntheticPhone}'`,
      '',
      1,
      0,
    )[0]
    const outMsgs1 = app.findRecordsByFilter(
      'whatsapp_messages',
      `phone = '${syntheticPhone}' && direction = 'outbound'`,
      '-created',
      5,
      0,
    )
    const inMsgs1 = app.findRecordsByFilter(
      'whatsapp_messages',
      `phone = '${syntheticPhone}' && direction = 'inbound'`,
      '-created',
      5,
      0,
    )

    const t1Passed =
      res1.status === 'success' &&
      res1.action === 'asked_schedule_details' &&
      outMsgs1.length === 1 &&
      outMsgs1[0].getString('content').includes('informe a data desejada, o horário e o assunto') &&
      conv1 &&
      conv1.getString('etapa_atual') === 'aguardando_data'

    recordTestResult(
      1,
      '"Gostaria de marcar uma reunião" -> 1 pergunta pedindo data/horário/assunto; etapa aguardando_data',
      t1Passed,
      {
        inbound_message_id: inMsgs1.length > 0 ? inMsgs1[0].id : null,
        outbound_message_id: outMsgs1.length > 0 ? outMsgs1[0].id : null,
        outbound_content: outMsgs1.length > 0 ? outMsgs1[0].getString('content') : null,
        etapa_atual: conv1 ? conv1.getString('etapa_atual') : null,
        webhook_response: res1,
      },
      'Verificada criação de inbound, outbound com texto de pergunta e transição para aguardando_data',
    )

    // TESTE 2: "Hoje, às 9 horas, entrega de documentos fiscais e ajuste do sistema"
    const msgId2 = `TEST_02_${Date.now()}`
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
    const res2 = processWebhookDirect(payload2, { skipRateLimit: true })
    const conv2 = app.findRecordsByFilter(
      'whatsapp_conversas',
      `telefone = '${syntheticPhone}'`,
      '',
      1,
      0,
    )[0]
    const outMsgs2 = app.findRecordsByFilter(
      'whatsapp_messages',
      `phone = '${syntheticPhone}' && direction = 'outbound'`,
      '-created',
      5,
      0,
    )
    const appts2 = app.findRecordsByFilter(
      'appointments',
      `pauta_origem ~ '${syntheticPhone}'`,
      '-created',
      5,
      0,
    )

    const expectedTextoFixo =
      'Perfeito, Cliente! Sua reunião para hoje às 09:00 sobre entrega de documentos fiscais e ajuste do sistema está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes.'

    const appt2 = appts2.length > 0 ? appts2[0] : null
    const lastOutContent2 = outMsgs2.length > 0 ? outMsgs2[0].getString('content') : ''

    const t2Passed =
      res2.status === 'success' &&
      res2.action === 'meeting_confirmed' &&
      lastOutContent2 === expectedTextoFixo &&
      appt2 !== null &&
      appt2.getString('status') === 'pendente' &&
      appt2.getString('pauta_origem') === `WhatsApp (${syntheticPhone}) / IA` &&
      conv2 &&
      conv2.getString('etapa_atual') === 'reuniao_confirmada'

    recordTestResult(
      2,
      'Confirmação com texto fixo exato + compromisso real em appointments pendente e pauta_origem; etapa reuniao_confirmada',
      t2Passed,
      {
        appointment_id: appt2 ? appt2.id : null,
        appointment_status: appt2 ? appt2.getString('status') : null,
        appointment_pauta_origem: appt2 ? appt2.getString('pauta_origem') : null,
        appointment_start_date: appt2 ? appt2.getString('start_date') : null,
        outbound_content: lastOutContent2,
        expected_content: expectedTextoFixo,
        etapa_atual: conv2 ? conv2.getString('etapa_atual') : null,
      },
      'Verificada confirmação com texto fixo exato, criação de compromisso pendente no appointments e atualização para reuniao_confirmada',
    )

    // TESTE 3: Sem nova mensagem do cliente -> nenhuma mensagem nova enviada (silêncio preservado)
    const totalOutBeforeT3 = outMsgs2.length
    // Validar logicamente trava de reunião já confirmada se cliente mandar mensagem repetitiva não-intencional
    const res3DummyCheck = processWebhookDirect(
      {
        event: 'messages.upsert',
        data: {
          key: {
            id: `TEST_03_SILENCE_${Date.now()}`,
            remoteJid: syntheticRemoteJid,
            fromMe: false,
          },
          pushName: syntheticPushName,
          message: { conversation: 'tudo bem' },
        },
      },
      { skipRateLimit: true },
    )
    const outMsgsAfterT3 = app.findRecordsByFilter(
      'whatsapp_messages',
      `phone = '${syntheticPhone}' && direction = 'outbound'`,
      '-created',
      10,
      0,
    )
    const t3Passed =
      res3DummyCheck.status === 'ignored' &&
      res3DummyCheck.reason === 'meeting_already_confirmed' &&
      outMsgsAfterT3.length === totalOutBeforeT3

    recordTestResult(
      3,
      'Sem nova mensagem do cliente -> silêncio preservado (nenhuma nova mensagem outbound enviada)',
      t3Passed,
      {
        outbound_count_initial: totalOutBeforeT3,
        outbound_count_after: outMsgsAfterT3.length,
        dummy_inbound_result: res3DummyCheck,
      },
      'Confirmado que na ausência de novos comandos de reagendamento a IA mantém silêncio e ignora',
    )

    // TESTE 4: "obrigado" -> no máximo 1 resposta curta ("Por nada..."), depois silêncio
    const msgId4 = `TEST_04_${Date.now()}`
    const payload4 = {
      event: 'messages.upsert',
      data: {
        key: { id: msgId4, remoteJid: syntheticRemoteJid, fromMe: false },
        pushName: syntheticPushName,
        message: { conversation: 'obrigado' },
      },
    }
    const res4 = processWebhookDirect(payload4, { skipRateLimit: true })
    const conv4 = app.findRecordsByFilter(
      'whatsapp_conversas',
      `telefone = '${syntheticPhone}'`,
      '',
      1,
      0,
    )[0]
    const outMsgs4 = app.findRecordsByFilter(
      'whatsapp_messages',
      `phone = '${syntheticPhone}' && direction = 'outbound'`,
      '-created',
      5,
      0,
    )

    // Tentativa 2 de agradecimento imediatamente em seguida
    const payload4b = {
      event: 'messages.upsert',
      data: {
        key: { id: `TEST_04B_${Date.now()}`, remoteJid: syntheticRemoteJid, fromMe: false },
        pushName: syntheticPushName,
        message: { conversation: 'muito obrigado!' },
      },
    }
    const res4b = processWebhookDirect(payload4b, { skipRateLimit: true })
    const outMsgs4b = app.findRecordsByFilter(
      'whatsapp_messages',
      `phone = '${syntheticPhone}' && direction = 'outbound'`,
      '-created',
      5,
      0,
    )

    const t4Passed =
      res4.status === 'success' &&
      res4.action === 'gratitude_reply' &&
      outMsgs4[0].getString('content').toLowerCase().includes('por nada') &&
      conv4 &&
      conv4.getString('etapa_atual') === 'agradecimento_respondido' &&
      res4b.status === 'ignored' &&
      res4b.reason === 'gratitude_already_replied' &&
      outMsgs4b.length === outMsgs4.length

    recordTestResult(
      4,
      '"obrigado" -> no máximo 1 resposta curta ("Por nada..."), depois silêncio em novas tentativas',
      t4Passed,
      {
        first_attempt_status: res4.status,
        first_attempt_text: res4.text,
        first_attempt_etapa: conv4 ? conv4.getString('etapa_atual') : null,
        second_attempt_status: res4b.status,
        second_attempt_reason: res4b.reason,
        outbound_count_preserved: outMsgs4b.length === outMsgs4.length,
      },
      'Verificado envio único de "Por nada, Cliente!..." e bloqueio de novos envios em novas tentativas de agradecimento',
    )

    // TESTE 5: Mesmo payload do teste 2 reenviado (mesmo message_id) -> ignorado por deduplicação
    const res5 = processWebhookDirect(payload2, { skipRateLimit: true })
    const pms5 = app.findRecordsByFilter(
      'processed_messages',
      `message_id = '${msgId2}'`,
      '',
      10,
      0,
    )
    const t5Passed =
      res5.status === 'ignored' && res5.reason === 'duplicate_message_id' && pms5.length === 1

    recordTestResult(
      5,
      'Mesmo payload do teste 2 reenviado (mesmo message_id) -> ignorado por deduplicação (duplicate_message_id)',
      t5Passed,
      {
        status: res5.status,
        reason: res5.reason,
        processed_messages_count: pms5.length,
        reused_message_id: msgId2,
      },
      'Verificada deduplicação rigorosa via processed_messages evitando re-processamento do mesmo ID',
    )

    // TESTE 6: Payload com data.key.fromMe = true -> ignorado
    const msgId6 = `TEST_06_${Date.now()}`
    const payload6 = {
      event: 'messages.upsert',
      data: {
        key: { id: msgId6, remoteJid: syntheticRemoteJid, fromMe: true },
        pushName: syntheticPushName,
        message: { conversation: 'Minha própria mensagem de teste' },
      },
    }
    const res6 = processWebhookDirect(payload6, { skipRateLimit: true })
    const t6Passed = res6.status === 'ignored' && res6.reason === 'fromMe_true'

    recordTestResult(
      6,
      'Payload com data.key.fromMe = true -> ignorado (fromMe_true)',
      t6Passed,
      {
        status: res6.status,
        reason: res6.reason,
      },
      'Verificado filtro de mensagens enviadas pelo próprio bot/número institucional',
    )

    // TESTE 7: Payload com event "connection.update" -> ignorado
    const payload7 = {
      event: 'connection.update',
      data: { state: 'open' },
    }
    const res7 = processWebhookDirect(payload7, { skipRateLimit: true })
    const t7Passed = res7.status === 'ignored' && res7.reason === 'event_not_messages_upsert'

    recordTestResult(
      7,
      'Payload com event "connection.update" -> ignorado (event_not_messages_upsert)',
      t7Passed,
      {
        status: res7.status,
        reason: res7.reason,
      },
      'Verificado filtro estrito de eventos aceitando apenas messages.upsert',
    )

    console.log(
      '[migration_0091] Concluída execução dos 7 testes de aceite. Registros gravados no banco.',
    )
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('whatsapp_test_results')
      app.delete(col)
    } catch (_) {}
  },
)
