// pocketbase/hooks/agenda_pauta.js
// Endpoint backend para Geração Automática de Pauta de Reunião com IA Nativa (Ô Vila! / Agente Operacional)
// a partir do histórico completo do cliente (WhatsApp, faturas, tarefas Kanban, documentos e contratos)
// Rota: POST /backend/v1/agenda/gerar-pauta

routerAdd(
  'POST',
  '/backend/v1/agenda/gerar-pauta',
  (e) => {
    try {
      const user = e.auth
      const userId = user && user.id
      if (!userId) {
        return e.unauthorizedError('Autenticação necessária para gerar pauta com IA.')
      }

      // Gate de segurança (LGPD): a pauta/dossiê agrega dados privados do cliente
      // (nome, CPF/CNPJ, mensagens de WhatsApp, faturas, tarefas e documentos).
      // É ferramenta operacional do escritório: somente cargos privilegiados podem
      // gerá-la, ANTES de qualquer busca de cliente, mensagem ou documento.
      const cargo = user.getString('role') || ''
      const cargosPermitidos = ['admin', 'contador', 'desenvolvedor']
      if (cargosPermitidos.indexOf(cargo) === -1) {
        console.warn('[agenda_pauta] Acesso negado a usuário sem cargo privilegiado:', {
          user_id: userId,
          cargo: cargo,
        })
        return e.forbiddenError('Você não tem permissão para gerar a pauta de clientes.')
      }

      const body = e.requestInfo().body || {}
      const clientId = (body.client_id || '').trim()
      const phone = (body.phone || '').trim()
      const appointmentId = (body.appointment_id || '').trim()
      const customTopic = (body.custom_topic || '').trim()

      if (!clientId && !phone && !appointmentId) {
        return e.badRequestError('Informe client_id, phone ou appointment_id para gerar a pauta.')
      }

      // 1. Identificar o cliente
      let clientRecord = null
      let targetClientId = clientId

      if (appointmentId) {
        try {
          const appt = $app.findRecordById('appointments', appointmentId)
          // Segurança: somente o dono do compromisso (created_by) pode gerar a pauta dele
          const apptOwnerId = String(appt.getString('created_by') || '')
          if (apptOwnerId !== String(userId)) {
            return e.forbiddenError('Você não tem permissão para gerar a pauta deste compromisso.')
          }
          if (!targetClientId) {
            targetClientId = appt.getString('client_id')
          }
        } catch (apptErr) {
          console.warn('[agenda_pauta] Compromisso não localizado:', appointmentId)
        }
      }

      if (targetClientId) {
        try {
          clientRecord = $app.findRecordById('users', targetClientId)
        } catch (_) {}
      }

      if (!clientRecord && phone) {
        const cleanPhone = phone.replace(/\D/g, '')
        try {
          const users = $app.findRecordsByFilter('users', 'phone ~ {:phone}', '-created', 5, 0, {
            phone: cleanPhone.slice(-8),
          })
          if (users.length > 0) {
            clientRecord = users[0]
            targetClientId = clientRecord.id
          }
        } catch (_) {}
      }

      const clientName = clientRecord
        ? clientRecord.getString('name')
        : body.contact_name || phone || 'Cliente'
      const clientTaxId = clientRecord ? clientRecord.getString('tax_id') : ''
      const clientClassification = clientRecord ? clientRecord.getString('classification') : ''
      const clientContractVal = clientRecord ? clientRecord.getFloat('contract_value') : 0

      // 2. Coletar Histórico do Cliente:
      // a) Mensagens recentes do WhatsApp (whatsapp_messages)
      let waMessagesText = 'Nenhuma conversa recente registrada.'
      let waCount = 0
      const recentMessages = []

      try {
        let filterMsg = ''
        let filterParams = {}
        if (targetClientId) {
          filterMsg = 'client_id = {:client_id}'
          filterParams = { client_id: targetClientId }
        } else if (phone) {
          const cleanPhone = phone.replace(/\D/g, '')
          filterMsg = 'phone ~ {:phone_suffix}'
          filterParams = { phone_suffix: cleanPhone.slice(-8) }
        }

        if (filterMsg) {
          const msgs = $app.findRecordsByFilter(
            'whatsapp_messages',
            filterMsg,
            '-created',
            15,
            0,
            filterParams,
          )
          // Ordenar do mais antigo para o mais recente para coerência de diálogo
          msgs.reverse()
          waCount = msgs.length

          if (msgs.length > 0) {
            const formatted = []
            for (let i = 0; i < msgs.length; i++) {
              const m = msgs[i]
              const dir = m.getString('direction') === 'inbound' ? 'Cliente' : 'Escritório'
              const content = (m.getString('content') || '').trim()
              const created = (m.getString('created') || '').slice(0, 16)
              if (content) {
                formatted.push(`[${created}] ${dir}: ${content}`)
                recentMessages.push({
                  direction: m.getString('direction'),
                  content: content,
                  created: created,
                })
              }
            }
            if (formatted.length > 0) {
              waMessagesText = formatted.join('\n')
            }
          }
        }
      } catch (waErr) {
        console.warn('[agenda_pauta] Erro ao buscar WhatsApp:', waErr)
      }

      // b) Faturas em aberto ou vencidas (invoices)
      let faturasText = 'Nenhuma pendência financeira ou fatura em aberto.'
      const pendingInvoices = []
      if (targetClientId) {
        try {
          const invs = $app.findRecordsByFilter(
            'invoices',
            `client_id = {:cid} && (status = 'pendente' || status = 'em_atraso')`,
            'due_date',
            5,
            0,
            { cid: targetClientId },
          )
          if (invs.length > 0) {
            const lines = []
            for (let i = 0; i < invs.length; i++) {
              const inv = invs[i]
              const num = inv.getString('invoice_number') || inv.id
              const val = inv.getFloat('amount')
              const due = inv.getString('due_date')
              const st = inv.getString('status')
              lines.push(
                `- Fatura #${num}: R$ ${val.toFixed(2)} (Vencimento: ${due}, Status: ${st})`,
              )
              pendingInvoices.push({ number: num, amount: val, due_date: due, status: st })
            }
            faturasText = lines.join('\n')
          }
        } catch (invErr) {
          console.warn('[agenda_pauta] Erro ao buscar faturas:', invErr)
        }
      }

      // c) Tarefas do Kanban / Pendências operacionais (tasks)
      let tarefasText = 'Nenhuma tarefa pendente no Kanban.'
      const pendingTasks = []
      if (targetClientId) {
        try {
          const tasks = $app.findRecordsByFilter(
            'tasks',
            `client_id = {:cid} && status != 'concluido'`,
            'due_date',
            6,
            0,
            { cid: targetClientId },
          )
          if (tasks.length > 0) {
            const lines = []
            for (let i = 0; i < tasks.length; i++) {
              const t = tasks[i]
              const title = t.getString('title')
              const desc = t.getString('description')
              const due = t.getString('due_date')
              const st = t.getString('status')
              lines.push(
                `- Tarefa: "${title}" (Status: ${st}${due ? `, Prazo: ${due}` : ''})${desc ? ` - ${desc}` : ''}`,
              )
              pendingTasks.push({ title: title, due_date: due, status: st })
            }
            tarefasText = lines.join('\n')
          }
        } catch (tErr) {
          console.warn('[agenda_pauta] Erro ao buscar tarefas:', tErr)
        }
      }

      // d) Documentos com vencimento ou status ativo (documents)
      let docsText = 'Nenhum documento crítico pendente.'
      if (targetClientId) {
        try {
          const docs = $app.findRecordsByFilter(
            'documents',
            'client_id = {:cid}',
            '-created',
            5,
            0,
            { cid: targetClientId },
          )
          if (docs.length > 0) {
            const lines = []
            for (let i = 0; i < docs.length; i++) {
              const d = docs[i]
              const name = d.getString('name')
              const exp = d.getString('expiry_date')
              const st = d.getString('status')
              lines.push(`- Doc: ${name} (Status: ${st}${exp ? `, Validade: ${exp}` : ''})`)
            }
            docsText = lines.join('\n')
          }
        } catch (_) {}
      }

      // 3. Montar Prompt Estruturado para o Agente Nativo
      // Regras estritas de governança: Validação humana obrigatória para atos fiscais.
      const prompt = `Você é o Agente Operacional do Escritório Vilamaior Contabilidade.
Sua missão é gerar a PAUTA AUTOMÁTICA ESTRUTURADA para uma reunião/compromisso com o cliente abaixo, baseando-se estritamente no histórico e pendências reais dele.

DADOS DO CLIENTE:
- Nome/Razão Social: ${clientName}
${clientTaxId ? `- CPF/CNPJ: ${clientTaxId}` : ''}
${clientClassification ? `- Regime/Classificação: ${clientClassification}` : ''}
${clientContractVal > 0 ? `- Honorário Padrão: R$ ${clientContractVal.toFixed(2)}` : ''}
${customTopic ? `- Tópico solicitado pelo contador: ${customTopic}` : ''}

HISTÓRICO DE MENSAGENS NO WHATSAPP (Últimas interações):
${waMessagesText}

PENDÊNCIAS FINANCEIRAS / FATURAS:
${faturasText}

TAREFAS E OBRIGAÇÕES NO KANBAN:
${tarefasText}

DOCUMENTOS RELEVANTES:
${docsText}

REGRAS OBRIGATÓRIAS DE GOVERNANÇA:
1. Validação humana obrigatória para atos fiscais: a pauta pode e deve citar obrigações fiscais e prazos a alinhar, mas NADA é homologado, emitido ou protocolado automaticamente.
2. Cada item da pauta DEVE conter explicitamente o "Contexto de Origem" explicando de onde veio aquele tópico (ex: "Originado da mensagem de WhatsApp do cliente em DD/MM solicitando...", "Originado da Fatura #X em atraso", "Originado de obrigação no Kanban").
3. Apresente 3 a 5 itens numerados claros, objetivos e de alta relevância prática para a reunião.
4. Responda em formato JSON válido contendo exatamente esta estrutura:
{
  "titulo_sugerido": "Título conciso para a reunião (ex: Alinhamento de Obrigações Fiscais e Pendências - Nome)",
  "objetivo_geral": "1 frase resumindo o propósito da reunião",
  "itens": [
    {
      "numero": 1,
      "topico": "Título do item da pauta",
      "descricao": "O que será tratado ou decidido nesta pauta",
      "origem": "WhatsApp" | "Financeiro" | "Kanban/Obrigações" | "Documentos" | "Geral",
      "contexto_origem": "Explicação exata do histórico do cliente que gerou este item"
    }
  ],
  "pontos_atencao_fiscal": "Observações fiscais preventivas (lembrando que atos fiscais dependem de conferência humana do contador)",
  "texto_formatado": "Versão completa em texto com marcadores e numeração legível para leitura rápida"
}

Apenas JSON válido, sem comentários adicionais fora do JSON.`

      // 4. Chamar Agente Nativo Skip Cloud ($ai.agent)
      let aiResult = null
      let rawContent = ''

      try {
        aiResult = $ai.agent('o-vila').chat({
          user_id: userId,
          message: prompt,
        })
        rawContent = (aiResult && aiResult.content) || ''
      } catch (agentErr) {
        console.warn(
          '[agenda_pauta] Falha ao chamar agente o-vila, tentando agente-atendimento:',
          agentErr,
        )
        try {
          aiResult = $ai.agent('agente-atendimento').chat({
            user_id: userId,
            message: prompt,
          })
          rawContent = (aiResult && aiResult.content) || ''
        } catch (fallbackErr) {
          console.error('[agenda_pauta] Erro geral nos agentes IA:', fallbackErr)
          return e.json(500, {
            success: false,
            error: 'Não foi possível acionar o agente de IA para gerar a pauta. Tente novamente.',
            details: fallbackErr.message || String(fallbackErr),
          })
        }
      }

      // 5. Tratar retorno (extrair JSON mesmo se envolto em markdown ```json ... ```)
      let parsedPauta = null
      try {
        let jsonStr = rawContent.trim()
        if (jsonStr.startsWith('```')) {
          jsonStr = jsonStr
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/```\s*$/, '')
            .trim()
        }
        parsedPauta = JSON.parse(jsonStr)
      } catch (jsonErr) {
        console.warn(
          '[agenda_pauta] Retorno não é JSON estrito, montando estrutura fallback:',
          jsonErr,
        )
        // Fallback: usar o texto puro retornado pelo agente
        parsedPauta = {
          titulo_sugerido: `Reunião de Alinhamento - ${clientName}`,
          objetivo_geral: 'Alinhamento geral de demandas e pendências contábeis.',
          itens: [
            {
              numero: 1,
              topico: 'Demandas Recentes e Histórico WhatsApp',
              descricao:
                'Tratar dúvidas e solicitações enviadas recentemente pelo cliente via WhatsApp.',
              origem: 'WhatsApp',
              contexto_origem: `${waCount} mensagens analisadas no histórico recente do WhatsApp.`,
            },
            {
              numero: 2,
              topico: 'Obrigações e Pendências Operacionais',
              descricao: 'Acompanhar prazos, documentos e tarefas abertas no sistema contábil.',
              origem: 'Kanban/Obrigações',
              contexto_origem: `${pendingTasks.length} tarefas pendentes mapeadas no Kanban.`,
            },
            {
              numero: 3,
              topico: 'Situação Financeira e Honorários',
              descricao: 'Alinhar conciliação, faturas pendentes e fluxo de pagamentos.',
              origem: 'Financeiro',
              contexto_origem: `${pendingInvoices.length} faturas abertas localizadas.`,
            },
          ],
          pontos_atencao_fiscal:
            'Validação humana obrigatória: qualquer cálculo ou ato fiscal citado deve ser conferido e aprovado pelo contador responsável.',
          texto_formatado:
            rawContent || 'Pauta gerada automaticamente com base no histórico do cliente.',
        }
      }

      // Garantir texto_formatado legível caso o modelo não tenha preenchido
      if (!parsedPauta.texto_formatado && Array.isArray(parsedPauta.itens)) {
        const lines = []
        lines.push(`PAUTA: ${parsedPauta.titulo_sugerido || 'Reunião com ' + clientName}`)
        if (parsedPauta.objetivo_geral) {
          lines.push(`Objetivo: ${parsedPauta.objetivo_geral}\n`)
        }
        for (let i = 0; i < parsedPauta.itens.length; i++) {
          const it = parsedPauta.itens[i]
          lines.push(`${it.numero || i + 1}. ${it.topico}`)
          lines.push(`   - Descrição: ${it.descricao}`)
          lines.push(`   - Origem: [${it.origem || 'Histórico'}] ${it.contexto_origem || ''}\n`)
        }
        if (parsedPauta.pontos_atencao_fiscal) {
          lines.push(`Atenção Fiscal: ${parsedPauta.pontos_atencao_fiscal}`)
        }
        parsedPauta.texto_formatado = lines.join('\n')
      }

      // 6. Atualizar o compromisso se appointmentId foi informado
      let updatedAppointment = null
      if (appointmentId) {
        try {
          const apptRec = $app.findRecordById('appointments', appointmentId)
          apptRec.set('pauta', parsedPauta.texto_formatado || '')
          apptRec.set('pauta_gerada_ia', true)
          apptRec.set(
            'pauta_origem',
            `WhatsApp (${waCount} msgs), ${pendingInvoices.length} faturas, ${pendingTasks.length} tarefas`,
          )
          apptRec.set('pauta_itens', JSON.stringify(parsedPauta.itens || []))
          if (targetClientId && !apptRec.getString('client_id')) {
            apptRec.set('client_id', targetClientId)
          }
          $app.save(apptRec)
          updatedAppointment = {
            id: apptRec.id,
            title: apptRec.getString('title'),
            pauta: apptRec.getString('pauta'),
            pauta_gerada_ia: true,
          }
        } catch (saveApptErr) {
          console.warn('[agenda_pauta] Erro ao atualizar appointment com a pauta:', saveApptErr)
        }
      }

      // 7. Registrar em Auditoria e Governança (ai_usage_logs)
      try {
        const usageCol = $app.findCollectionByNameOrId('ai_usage_logs')
        const logRec = new Record(usageCol)
        logRec.set('agent_slug', 'o-vila')
        logRec.set('user_id', userId)
        if (targetClientId) {
          logRec.set('client_id', targetClientId)
        }
        logRec.set('action_type', 'conversation_summary')
        logRec.set(
          'accessed_data',
          JSON.stringify({
            client_id: targetClientId,
            client_name: clientName,
            whatsapp_messages_analyzed: waCount,
            pending_invoices_count: pendingInvoices.length,
            pending_tasks_count: pendingTasks.length,
            appointment_id: appointmentId || null,
          }),
        )
        logRec.set(
          'input_summary',
          `Geração de pauta de reunião para ${clientName} a partir do histórico do WhatsApp e pendências`,
        )
        logRec.set('output_summary', (parsedPauta.texto_formatado || '').slice(0, 1000))
        logRec.set('status', 'success')
        $app.save(logRec)
      } catch (logErr) {
        console.warn('[agenda_pauta] Erro ao registrar ai_usage_log:', logErr)
      }

      return e.json(200, {
        success: true,
        client: {
          id: targetClientId,
          name: clientName,
          tax_id: clientTaxId,
          classification: clientClassification,
        },
        pauta: parsedPauta,
        stats: {
          whatsapp_messages_analyzed: waCount,
          pending_invoices_count: pendingInvoices.length,
          pending_tasks_count: pendingTasks.length,
        },
        appointment: updatedAppointment,
      })
    } catch (err) {
      console.error('[agenda_pauta] Erro não tratado:', err)
      return e.json(500, {
        success: false,
        error: 'Erro interno ao processar pauta: ' + (err.message || String(err)),
      })
    }
  },
  $apis.requireAuth(),
)
