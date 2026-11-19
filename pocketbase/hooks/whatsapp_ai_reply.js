// Hook backend para disparo MANUAL de resposta do Agente de IA do WhatsApp
// Rota: POST /backend/v1/whatsapp/ai-reply
// Recebe: { contact_id?: string, client_id?: string, phone?: string }
// Reutiliza a lógica de montagem de contexto, invocação do agente 'agente-atendimento' (com fallback para 'o-vila'),
// envio real via Evolution API (Gateway) ou Meta Cloud, gravação de mensagem outbound com meta.origin = 'ai_agent'
// e atualização do horário message_time.
// Pula checagem de alreadyReplied (disparo explicitamente solicitado pelo operador),
// mas não envia se a instância Evolution não estiver configurada ou se não houver histórico/contexto.

routerAdd(
  'POST',
  '/backend/v1/whatsapp/ai-reply',
  (e) => {
    try {
      const authUser = e.auth
      if (!authUser) {
        return e.json(401, { success: false, error: 'Autenticação obrigatória.' })
      }

      let body = {}
      try {
        body = e.requestInfo().body || {}
      } catch (_) {
        body = {}
      }

      const rawPhone = (body.phone || body.number || '').toString().trim()
      const reqClientId = (body.client_id || body.contact_id || '').toString().trim()

      // Buscar configuração ativa de WhatsApp
      let config = null
      try {
        const configs = $app.findRecordsByFilter(
          'whatsapp_config',
          'is_active = true',
          '-created',
          1,
          0,
        )
        if (configs && configs.length > 0) {
          config = configs[0]
        } else {
          const anyConfigs = $app.findRecordsByFilter('whatsapp_config', '', '-created', 1, 0)
          if (anyConfigs && anyConfigs.length > 0) config = anyConfigs[0]
        }
      } catch (cfgErr) {
        console.warn('[whatsapp_ai_reply] Erro ao consultar whatsapp_config:', cfgErr)
      }

      if (!config) {
        console.warn('[whatsapp_ai_reply] Nenhuma configuração de WhatsApp encontrada.')
        return e.json(400, {
          success: false,
          error: 'WhatsApp não configurado. Acesse Configurações > WhatsApp para configurar.',
        })
      }

      const provider = config.getString('provider') || 'gateway'
      const apiUrl = (config.getString('api_url') || '').trim()
      const instanceName = (config.getString('instance_name') || '').trim()
      const apiToken = (config.getString('api_token') || '').trim()
      const phoneId = (config.getString('phone_number_id') || '').trim()

      if (provider === 'gateway') {
        const missing = []
        if (!apiUrl) missing.push('URL da API')
        if (!instanceName) missing.push('Nome da Instância')
        if (!apiToken) missing.push('API Token')
        if (missing.length > 0) {
          const errMsg = `Instância da Evolution API incompleta (${missing.join(', ')} ausente). Configure em Configurações > WhatsApp.`
          console.warn(`[whatsapp_ai_reply] ${errMsg}`)
          return e.json(400, { success: false, error: errMsg })
        }
      } else if (provider === 'meta_cloud') {
        if (!phoneId || !apiToken) {
          return e.json(400, {
            success: false,
            error: 'Configuração da Meta Cloud API incompleta (Phone Number ID ou Token ausente).',
          })
        }
      } else {
        return e.json(400, {
          success: false,
          error: `Provedor de WhatsApp inválido ou desativado ('${provider}'). Configure a Evolution API em Configurações > WhatsApp.`,
        })
      }

      // Função canônica para sanitizar telefone (E.164 com 55 e DDD)
      const sanitizePhoneDigits = (raw) => {
        if (!raw) return ''
        let digits = String(raw).replace(/\D/g, '')
        while (digits.startsWith('0')) {
          digits = digits.slice(1)
        }
        if (!digits) return ''
        if (digits.startsWith('55')) {
          if (digits.length === 12 || digits.length === 13) return digits
          if (digits.startsWith('5555') && (digits.length === 14 || digits.length === 15)) {
            return digits.slice(2)
          }
        }
        if (digits.length === 10 || digits.length === 11) {
          return '55' + digits
        }
        return digits
      }

      // Resolver cliente e telefone
      let resolvedPhone = sanitizePhoneDigits(rawPhone)
      let resolvedClient = null
      let contactDisplayName = ''

      if (reqClientId) {
        try {
          const cRec = $app.findRecordById('users', reqClientId)
          if (cRec) {
            resolvedClient = cRec
            contactDisplayName = cRec.getString('name') || ''
            if (!resolvedPhone) {
              resolvedPhone = (cRec.getString('phone') || '').replace(/\D/g, '')
            }
          }
        } catch (_) {}
      }

      // Se ainda não temos telefone, tentar buscar pela última mensagem da conversa ou id de mensagem
      if (!resolvedPhone && body.message_id) {
        try {
          const mRec = $app.findRecordById('whatsapp_messages', String(body.message_id))
          if (mRec) {
            resolvedPhone = (mRec.getString('phone') || '').replace(/\D/g, '')
            if (!contactDisplayName) contactDisplayName = mRec.getString('contact_name') || ''
            if (!resolvedClient && mRec.getString('client_id')) {
              try {
                resolvedClient = $app.findRecordById('users', mRec.getString('client_id'))
              } catch (_) {}
            }
          }
        } catch (_) {}
      }

      if (!resolvedPhone || resolvedPhone.length < 8) {
        return e.json(400, {
          success: false,
          error: 'Telefone do contato não informado ou inválido para envio de resposta.',
        })
      }

      // Buscar histórico recente da conversa (até 20 mensagens) para montar o contexto
      let historyRecords = []
      try {
        // Buscar por correspondência estrita ou variações de telefone
        const filterStr = 'phone ~ {:phone_suffix}'
        historyRecords =
          $app.findRecordsByFilter('whatsapp_messages', filterStr, '-created', 20, 0, {
            phone_suffix: resolvedPhone.slice(-8),
          }) || []
      } catch (histErr) {
        console.warn('[whatsapp_ai_reply] Erro ao buscar histórico de mensagens:', histErr)
      }

      // Ordenar cronologicamente para a IA
      historyRecords.sort((a, b) => {
        const timeA = new Date(a.getString('message_time') || a.getString('created') || 0).getTime()
        const timeB = new Date(b.getString('message_time') || b.getString('created') || 0).getTime()
        return timeA - timeB
      })

      // Se o nome de contato ainda não estiver definido, pegar do histórico
      if (!contactDisplayName && historyRecords.length > 0) {
        for (let i = historyRecords.length - 1; i >= 0; i--) {
          const n = historyRecords[i].getString('contact_name')
          if (n && n.toLowerCase() !== 'você' && n.toLowerCase() !== 'voce') {
            contactDisplayName = n
            break
          }
        }
      }
      if (!contactDisplayName && resolvedClient) {
        contactDisplayName = resolvedClient.getString('name') || ''
      }
      if (!contactDisplayName) {
        contactDisplayName = 'Contato WhatsApp'
      }

      // Identificar última mensagem inbound (se houver)
      let lastInboundMsg = null
      for (let i = historyRecords.length - 1; i >= 0; i--) {
        if (historyRecords[i].getString('direction') === 'inbound') {
          lastInboundMsg = historyRecords[i]
          break
        }
      }

      // Montar resumo do histórico textual
      const historyLines = []
      for (let i = 0; i < historyRecords.length; i++) {
        const r = historyRecords[i]
        const dir = r.getString('direction') === 'outbound' ? 'Escritório/IA' : contactDisplayName
        const content = (r.getString('content') || '').trim()
        if (content) {
          historyLines.push(`${dir}: ${content}`)
        }
      }

      const historyFormatted =
        historyLines.length > 0
          ? historyLines.slice(-10).join('\n')
          : `(Nenhum histórico anterior registrado na base para o telefone ${resolvedPhone})`

      const latestUserQuery =
        (lastInboundMsg && lastInboundMsg.getString('content')) ||
        (historyRecords.length > 0 &&
          historyRecords[historyRecords.length - 1].getString('content')) ||
        'Olá, gostaria de um retorno.'

      // Buscar admin ou user para atribuir à chamada de agente
      let callerUserId = authUser.id
      if (!callerUserId) {
        try {
          const admins = $app.findRecordsByFilter(
            'users',
            "role = 'admin' || role = 'contador'",
            '-created',
            1,
            0,
          )
          if (admins && admins.length > 0) callerUserId = admins[0].id
        } catch (_) {}
      }

      // 4. LIMITE DE TAXA: um mesmo contato não pode receber resposta da IA a intervalos
      // menores que 120 segundos desde a última mensagem outbound do bot para esse contato.
      try {
        const recentBotOutbounds = $app.findRecordsByFilter(
          'whatsapp_messages',
          `(phone = '${resolvedPhone}' || phone ~ '${resolvedPhone.slice(-8)}') && direction = 'outbound'`,
          '-created',
          5,
          0,
        )
        if (recentBotOutbounds && recentBotOutbounds.length > 0) {
          recentBotOutbounds.sort((a, b) => {
            const tA = new Date(
              a.getString('message_time') || a.getString('created') || 0,
            ).getTime()
            const tB = new Date(
              b.getString('message_time') || b.getString('created') || 0,
            ).getTime()
            return tB - tA
          })
          const lastBotOut = recentBotOutbounds[0]
          const lastBotOutTimeMs = new Date(
            lastBotOut.getString('message_time') || lastBotOut.getString('created') || 0,
          ).getTime()
          const elapsedSec = (Date.now() - lastBotOutTimeMs) / 1000
          if (elapsedSec < 120) {
            console.log(
              `[whatsapp_ai_reply] disparo bloqueado: intervalo mínimo de 120s para ${resolvedPhone} (passaram-se apenas ${Math.round(elapsedSec)}s).`,
            )
            return e.json(429, {
              success: false,
              error: `Disparo bloqueado: intervalo mínimo de 120s entre respostas para o mesmo contato (${Math.round(elapsedSec)}s decorridos).`,
              blocked_reason: 'intervalo mínimo de 120s',
            })
          }
        }
      } catch (rlErr) {
        console.warn('[whatsapp_ai_reply] Erro ao checar limite de taxa:', rlErr)
      }

      // 2. TRAVA DE DIREÇÃO: o pipeline de resposta só pode rodar quando a última mensagem REAL da conversa
      // for do cliente. Se a última mensagem registrada for outbound (bot/IA/humano do escritório),
      // bloquear o disparo com log nomeado ("disparo bloqueado: última mensagem é do bot").
      let isLastMsgOutboundManual = false
      try {
        if (historyRecords && historyRecords.length > 0) {
          const sortedHistory = historyRecords.slice().sort((a, b) => {
            const tA = new Date(
              a.getString('message_time') || a.getString('created') || 0,
            ).getTime()
            const tB = new Date(
              b.getString('message_time') || b.getString('created') || 0,
            ).getTime()
            return tB - tA
          })
          const lastRecInHistory = sortedHistory[0]
          if (lastRecInHistory) {
            const dirH = lastRecInHistory.getString('direction')
            if (dirH === 'outbound') {
              isLastMsgOutboundManual = true
            }
          }
        }
      } catch (chkHBotErr) {
        console.warn('[whatsapp_ai_reply] Erro ao checar última mensagem no histórico:', chkHBotErr)
      }

      if (isLastMsgOutboundManual) {
        console.log(
          `[whatsapp_ai_reply] disparo bloqueado: última mensagem é do bot (número ${resolvedPhone}).`,
        )
        return e.json(400, {
          success: false,
          error:
            'A última mensagem desta conversa já foi enviada pelo assistente/IA. Aguarde uma nova mensagem do cliente antes de disparar.',
          blocked_reason: 'última mensagem é do bot',
        })
      }

      const isClientAuthenticated = Boolean(resolvedClient)
      const clientId = resolvedClient ? resolvedClient.id : ''
      const classification = isClientAuthenticated ? 'cliente_atual' : 'desconhecido'

      // Deduplicação e identificação de cliente
      const lowerLastQuery = (latestUserQuery || '').toLowerCase()
      const cpfCnpjRegexReply =
        /\b(\d{3}\.?\d{3}\.?\d{3}-?\d{2}|\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})\b/
      const phoneRegexReply = /\b(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?(?:9\s?)?\d{4}[-\s]?\d{4}\b/
      const hasProvidedIdentityDataReply =
        cpfCnpjRegexReply.test(latestUserQuery || '') ||
        phoneRegexReply.test(latestUserQuery || '') ||
        lowerLastQuery.includes('meu nome é') ||
        lowerLastQuery.includes('me chamo') ||
        lowerLastQuery.includes('sou o ') ||
        lowerLastQuery.includes('sou a ')

      let hasPreviousIdentificationReply = false
      try {
        if (historyRecords && historyRecords.length > 0) {
          for (let hi = 0; hi < historyRecords.length; hi++) {
            const hr = historyRecords[hi]
            if (hr.getString('status') === 'identificado') {
              hasPreviousIdentificationReply = true
              break
            }
            const hrMeta = hr.get('meta') || {}
            if (hrMeta.client_identified === true || hrMeta.validation_status === 'IDENTIFICADO') {
              hasPreviousIdentificationReply = true
              break
            }
          }
        }
      } catch (_) {}

      const isIdentifiedNowReply =
        isClientAuthenticated || hasPreviousIdentificationReply || hasProvidedIdentityDataReply

      // Checar se já existem mensagens na conversa (para guard de re-saudação)
      const isConversationInProgressReply = historyRecords && historyRecords.length > 1
      const statusValidationStrReply = isIdentifiedNowReply ? 'IDENTIFICADO' : 'NÃO_IDENTIFICADO'

      // Prompt para o agente nativo de atendimento
      const triagePrompt = `[DISPARO DE RESPOSTA VIA WHATSAPP - SOLICITADO PELO OPERADOR DO SISTEMA]
Remetente: ${contactDisplayName} (${resolvedPhone})
Classificação da Base: ${classification.toUpperCase()}
Status de Validação Cadastral: ${statusValidationStrReply}
Cliente Cadastrado no Sistema: ${isClientAuthenticated ? 'SIM (' + contactDisplayName + ')' : 'NÃO'}
Conversa em Andamento: ${isConversationInProgressReply ? 'SIM (PROIBIDO RE-SAUDAR / PROIBIDO DIZER OLÁ OU BOAS-VINDAS)' : 'NÃO (PRIMEIRA MENSAGEM DO CHAT)'}
Última mensagem do interlocutor: "${latestUserQuery}"

HISTÓRICO RECENTE DA CONVERSA:
${historyFormatted}

DIRETRIZES DO AGENTE DE ATENDIMENTO E TRIAGEM (VILAMAIOR CONTABILIDADE - Ô VILA!):
1. REGRA ABSOLUTA DE NÃO RE-SAUDAÇÃO:
   ${isConversationInProgressReply ? '- ATENÇÃO: CONVERSA EM ANDAMENTO! NUNCA repita a saudação inicial ("Olá", "Aqui é o Ô Vila", "Como posso ajudar hoje?"). Prossiga DIRETO ao assunto respondendo o que o cliente disse.' : '- Esta é a PRIMEIRA mensagem: acolha cordialmente e pergunte o objetivo.'}
2. MEMÓRIA DE ESTADO E FLUXO DE CONCLUSÃO DE AGENDAMENTO (REUNIÃO):
   - Passo 1 (Captura): O cliente informa que quer reunião / data / horário (ex: "amanhã às 8:30" ou "revisão de documentos").
   - Passo 2 (Confirmação Direta): Se o cliente já informou data, horário ou objetivo, NÃO torne a perguntar o que ele já disse.
   - Passo 3 (Fechamento e Escalamento): Assim que o cliente fornecer a preferência (ex: "Manhã"), CONSOLIDE IMEDIATAMENTE, dispare a tag [ESCALONAR: REUNIAO] e envie a mensagem de confirmação final exata:
     "Perfeito, [Nome]! Sua reunião para [Data/Horário e Assunto] está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes."
3. STATUS IDENTIFICADO E LGPD:
   - Status atual: ${statusValidationStrReply}. Se o cliente forneceu Nome, CPF/CNPJ ou Telefone, considere-o IDENTIFICADO e avance direto sem pedir cadastro.
   - Proibido loop de LGPD ou re-perguntas desnecessárias se o dado já foi entregue. Validação rígida LGPD apenas para dados fiscais confidenciais pedidos sem identificação.
4. REGRAS RÍGIDAS:
   - Responda apenas com o texto da mensagem que será enviada diretamente no WhatsApp do cliente (sem aspas, sem meta-explicações).`

      let agentReply = ''
      let usedAgentSlug = 'agente-atendimento'

      console.log(
        `[whatsapp_ai_reply] Disparo manual solicitado por ${authUser.id} para ${resolvedPhone}...`,
      )

      // 1. Chamar agente principal 'agente-atendimento'
      try {
        console.log(
          `[whatsapp_ai_reply] Invocando agente '${usedAgentSlug}' para ${resolvedPhone}...`,
        )
        const agentRes = $ai.agent(usedAgentSlug).chat({
          user_id: callerUserId,
          message: triagePrompt,
        })
        agentReply = (agentRes && agentRes.content ? agentRes.content : '').trim()
        if (agentReply) {
          console.log(
            `[whatsapp_ai_reply] Agente '${usedAgentSlug}' respondeu com sucesso (${agentReply.length} chars).`,
          )
        }
      } catch (agentErr) {
        console.warn(`[whatsapp_ai_reply] Falha no agente principal '${usedAgentSlug}':`, agentErr)
        // 2. Fallback para 'o-vila'
        try {
          console.log(
            `[whatsapp_ai_reply] Tentando fallback para agente 'o-vila' para ${resolvedPhone}...`,
          )
          const fallbackRes = $ai.agent('o-vila').chat({
            user_id: callerUserId,
            message: triagePrompt,
          })
          agentReply = (fallbackRes && fallbackRes.content ? fallbackRes.content : '').trim()
          if (agentReply) {
            usedAgentSlug = 'o-vila'
            console.log(
              `[whatsapp_ai_reply] Agente fallback 'o-vila' respondeu com sucesso para ${resolvedPhone}.`,
            )
          }
        } catch (fbErr) {
          console.error(
            `[whatsapp_ai_reply] Fallback 'o-vila' também falhou para ${resolvedPhone}:`,
            fbErr,
          )
        }
      }

      if (!agentReply) {
        const greeting = config.getString('default_greeting') || ''
        if (greeting) {
          agentReply = greeting
          console.log(
            `[whatsapp_ai_reply] Usando saudação padrão configurada para ${resolvedPhone}.`,
          )
        } else {
          return e.json(500, {
            success: false,
            error: 'O agente de IA não retornou resposta no momento. Tente novamente em instantes.',
          })
        }
      }

      // Detectar agendamento de reunião no Disparo Manual do Operador / ai-reply
      const isMeetingScheduledManual =
        agentReply.includes('[ESCALONAR: REUNIAO]') ||
        /\[DADOS_AGENDAMENTO:.*?\]/i.test(agentReply) ||
        (agentReply.includes('está anotada') &&
          (agentReply.includes('reunião') || agentReply.includes('reuniao')))

      if (isMeetingScheduledManual) {
        let mName = contactDisplayName || resolvedPhone
        let mSubject = 'Reunião com Cliente'
        let mDate = 'amanhã'
        let mTime = '10:00'

        const tagMatch = agentReply.match(/\[DADOS_AGENDAMENTO:\s*(\{.*?\})\]/i)
        if (tagMatch) {
          try {
            const parsed = JSON.parse(tagMatch[1])
            if (parsed.nome) mName = parsed.nome
            if (parsed.assunto) mSubject = parsed.assunto
            if (parsed.data) mDate = parsed.data
            if (parsed.horario) mTime = parsed.horario
          } catch (_) {}
        }

        const fullManualText = latestUserQuery + ' ' + agentReply
        if (fullManualText.match(/(\d{1,2}:\d{2})/)) {
          mTime = fullManualText.match(/(\d{1,2}:\d{2})/)[1]
        }
        if (
          fullManualText.match(
            /(abertura|imposto|fiscal|declaracao|declaração|contrato|revisão|revisao|duvida|dúvida|alinhamento)/i,
          )
        ) {
          const sm = fullManualText.match(/(?:sobre|de|assunto:?)\s+([^.,\n]{3,40})/i)
          if (sm) mSubject = sm[1].trim()
        }

        let apptSavedManual = false
        try {
          const nowD = new Date()
          let targetD = new Date()
          const lowerD = mDate.toLowerCase()
          if (lowerD.includes('amanhã') || lowerD.includes('amanha')) {
            targetD.setDate(targetD.getDate() + 1)
          } else {
            const dmy = mDate.match(/(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?/)
            if (dmy) {
              const day = parseInt(dmy[1], 10)
              const month = parseInt(dmy[2], 10) - 1
              const year = dmy[3]
                ? dmy[3].length === 2
                  ? 2000 + parseInt(dmy[3], 10)
                  : parseInt(dmy[3], 10)
                : nowD.getFullYear()
              targetD = new Date(year, month, day)
            }
          }

          let hour = 10
          let minute = 0
          const tm = mTime.match(/(\d{1,2})(?:[:hH](\d{2}))?/)
          if (tm) {
            hour = parseInt(tm[1], 10)
            minute = tm[2] ? parseInt(tm[2], 10) : 0
          }
          targetD.setHours(hour, minute, 0, 0)
          const startIso = targetD.toISOString()
          const endIso = new Date(targetD.getTime() + 60 * 60 * 1000).toISOString()

          const apptCol = $app.findCollectionByNameOrId('appointments')
          const apptRec = new Record(apptCol)
          apptRec.set('title', `Reunião: ${mName} - ${mSubject}`.slice(0, 200))
          apptRec.set(
            'description',
            `Agendamento via Agente WhatsApp ("Ô Vila").\nCliente: ${mName}\nTelefone: ${resolvedPhone}\nAssunto: ${mSubject}\nHorário Solicitado: ${mDate} às ${mTime}\nOrigem: WhatsApp / IA\nStatus: Aguardando confirmação da equipe.`,
          )
          apptRec.set('start_date', startIso)
          apptRec.set('end_date', endIso)
          if (clientId) apptRec.set('client_id', clientId)
          if (callerUserId) apptRec.set('created_by', callerUserId)
          apptRec.set('status', 'pendente')
          apptRec.set('pauta_origem', `WhatsApp (${resolvedPhone}) / IA`)
          apptRec.set('pauta_gerada_ia', true)
          $app.save(apptRec)
          apptSavedManual = true
          console.log('[whatsapp_ai_reply] Agendamento REAL gravado no banco! ID:', apptRec.id)
        } catch (mApptErr) {
          console.error('[whatsapp_ai_reply] FALHA ao gravar compromisso:', mApptErr)
          apptSavedManual = false
        }

        if (!apptSavedManual) {
          agentReply = `Olá, ${mName || 'tudo bem'}! Tivemos uma oscilação técnica ao registrar sua reunião no sistema neste momento. Nossa equipe foi notificada e entrará em contato com você em instantes para confirmar o agendamento.`
        } else {
          if (!agentReply.includes('está anotada') && !agentReply.includes('esta anotada')) {
            agentReply = `Perfeito, ${mName}! Sua reunião para ${mDate} às ${mTime} sobre ${mSubject} está anotada. Nossa equipe vai confirmar e te enviar o convite em instantes.`
          }
        }
      }

      // Detectar se o agente classificou encerramento definitivo
      const hasCloseTag = /\[INTENCAO:\s*ENCERRADO\]/i.test(agentReply)
      const lowerReply = agentReply.toLowerCase()
      const isClosingReply =
        hasCloseTag ||
        lowerReply.includes('por nada! fico à disposição') ||
        lowerReply.includes('por nada! fico a disposicao') ||
        lowerReply.includes('disponha! qualquer dúvida') ||
        lowerReply.includes('disponha! qualquer duvida') ||
        lowerReply.includes('fico à disposição. um abraço')

      // Limpar marcadores internos se houver
      const cleanReply = agentReply
        .replace(/\[INTENCAO:\s*ENCERRADO\]/gi, '')
        .replace(/\[DADOS_AGENDAMENTO:.*?\]/gi, '')
        .replace(/\[ESCALONAR:.*?\]/gi, '')
        .trim()
      const nowIso = new Date().toISOString()

      // Gravar mensagem outbound no PocketBase com meta origin = 'ai_agent'
      const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
      const outRec = new Record(msgCol)
      const initialMeta = {
        origin: 'ai_agent',
        auto_reply: true,
        manual_trigger: true,
        triggered_by: authUser.id,
        via: 'manual_ai_reply',
        agent: usedAgentSlug,
        sent_at: nowIso,
        chat_intent: isClosingReply ? 'ENCERRADO' : 'EM_ANDAMENTO',
        conversation_closed: isClosingReply,
        closing_reason: isClosingReply ? 'satisfacao_agradecimento' : undefined,
      }
      outRec.set('phone', resolvedPhone)
      outRec.set('contact_name', contactDisplayName)
      if (clientId) outRec.set('client_id', clientId)
      outRec.set('direction', 'outbound')
      outRec.set('content', cleanReply)
      outRec.set('classification', classification)
      outRec.set('priority', 'media')
      outRec.set('status', 'pending')
      outRec.set('read', true)
      outRec.set('message_time', nowIso)
      outRec.set('meta', initialMeta)
      $app.save(outRec)

      // Enviar via Gateway Evolution API ou Meta Cloud API
      let sendSuccess = false
      let sendErrorDetail = ''
      let evoStatus = 0

      if (provider === 'gateway') {
        try {
          const baseUrl = apiUrl.replace(/\/+$/, '')
          // Especificação técnica Evolution API:
          // Rota: POST /message/sendText/{instancia}
          // Header: apikey
          // Payload: { "number": "55XX9XXXXXXXX", "text": "Conteúdo..." }
          const sendUrl = `${baseUrl}/message/sendText/${encodeURIComponent(instanceName)}`
          console.log(
            `[whatsapp_ai_reply] Enviando texto via Evolution API para ${sendUrl} (número: ${resolvedPhone}, tamanho: ${cleanReply.length} chars)...`,
          )
          const evoPayload = {
            number: resolvedPhone,
            text: cleanReply,
          }
          const gRes = $http.send({
            url: sendUrl,
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: apiToken,
            },
            body: JSON.stringify(evoPayload),
            timeout: 25,
          })

          evoStatus = gRes.statusCode || 0
          const rawBody = (gRes.raw || '').toString()
          console.log(
            `[whatsapp_ai_reply] Resposta HTTP Evolution API: ${evoStatus}. Body: ${rawBody.slice(0, 500)}`,
          )

          if (evoStatus >= 200 && evoStatus < 300) {
            sendSuccess = true
          } else {
            console.error(
              `[whatsapp_ai_reply] FALHA Evolution API ao enviar para ${resolvedPhone}: HTTP ${evoStatus}. Resposta JSON detalhada: ${rawBody.slice(0, 500)}`,
            )
            sendErrorDetail = `HTTP ${evoStatus}: ${rawBody.slice(0, 500)}`
          }
        } catch (httpErr) {
          console.error(`[whatsapp_ai_reply] Erro de rede ao conectar à Evolution API:`, httpErr)
          sendErrorDetail = (httpErr && httpErr.message) || String(httpErr)
        }
      } else if (provider === 'meta_cloud') {
        try {
          const mRes = $http.send({
            url: `https://graph.facebook.com/v19.0/${phoneId}/messages`,
            method: 'POST',
            headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: resolvedPhone,
              type: 'text',
              text: { preview_url: false, body: cleanReply },
            }),
            timeout: 25,
          })
          if (mRes.statusCode >= 200 && mRes.statusCode < 300) {
            sendSuccess = true
          } else {
            sendErrorDetail = `HTTP ${mRes.statusCode}`
          }
        } catch (metaErr) {
          sendErrorDetail = (metaErr && metaErr.message) || String(metaErr)
        }
      }

      // Atualizar status final da mensagem
      outRec.set('status', sendSuccess ? 'sent' : 'failed')
      let currentMeta = Object.assign({}, initialMeta, {
        status_code: evoStatus,
      })

      if (!sendSuccess && sendErrorDetail) {
        currentMeta.gateway_error = sendErrorDetail.slice(0, 500)
        currentMeta.failed_at = new Date().toISOString()
      }
      outRec.set('meta', currentMeta)
      $app.save(outRec)

      // Atualizar status da mensagem recebida mais recente para 'concluido' (se encerramento) ou 'identificado' / 'respondida'
      if (lastInboundMsg) {
        try {
          const finalInboundStatus = isClosingReply
            ? 'concluido'
            : isIdentifiedNowReply
              ? 'identificado'
              : 'respondida'
          lastInboundMsg.set('status', finalInboundStatus)
          const inMeta = lastInboundMsg.get('meta') || {}
          if (isClosingReply) {
            inMeta.conversation_closed = true
            inMeta.chat_intent = 'ENCERRADO'
            inMeta.closing_reason = 'satisfacao_agradecimento'
            lastInboundMsg.set('meta', inMeta)
          }
          $app.save(lastInboundMsg)
        } catch (_) {}
      }

      // Registrar no ai_usage_logs
      try {
        const aiUsageCol = $app.findCollectionByNameOrId('ai_usage_logs')
        const usageRec = new Record(aiUsageCol)
        usageRec.set('agent_slug', usedAgentSlug)
        usageRec.set('user_id', callerUserId)
        if (clientId) usageRec.set('client_id', clientId)
        usageRec.set('action_type', 'whatsapp_auto_reply')
        usageRec.set('accessed_data', {
          phone: resolvedPhone,
          name: contactDisplayName,
          manual_trigger: true,
          via: 'manual_ai_reply',
          agent: usedAgentSlug,
        })
        usageRec.set('input_summary', latestUserQuery.slice(0, 500))
        usageRec.set('output_summary', cleanReply.slice(0, 500))
        usageRec.set('status', sendSuccess ? 'success' : 'error')
        $app.save(usageRec)
      } catch (uErr) {
        console.warn('[whatsapp_ai_reply] Erro ao gravar ai_usage_logs:', uErr)
      }

      if (sendSuccess) {
        console.log(`[whatsapp_ai_reply] Resposta manual gerada e enviada para ${resolvedPhone}`)
        return e.json(200, {
          success: true,
          message_id: outRec.id,
          phone: resolvedPhone,
          contact_name: contactDisplayName,
          reply_text: cleanReply,
          agent: usedAgentSlug,
          status: 'sent',
          message: `Resposta do agente (${usedAgentSlug === 'agente-atendimento' ? 'Ô Vila!' : 'Assistente'}) enviada com sucesso!`,
        })
      } else {
        const failMsg = `[whatsapp_ai_reply] Falha ao enviar para ${resolvedPhone}: ${sendErrorDetail || 'erro no gateway'}`
        console.warn(failMsg)
        return e.json(502, {
          success: false,
          message_id: outRec.id,
          reply_text: cleanReply,
          error: `A resposta foi gerada pela IA, mas o envio pelo WhatsApp falhou: ${sendErrorDetail || 'Verifique a conexão da instância com a Evolution API.'}`,
        })
      }
    } catch (unhandledErr) {
      console.error('[whatsapp_ai_reply] Exceção crítica:', unhandledErr)
      return e.json(500, {
        success: false,
        error: (unhandledErr && unhandledErr.message) || String(unhandledErr),
      })
    }
  },
  $apis.requireAuth(),
)
