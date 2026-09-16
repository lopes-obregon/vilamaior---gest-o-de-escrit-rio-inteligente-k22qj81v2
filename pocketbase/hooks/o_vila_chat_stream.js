routerAdd(
  'POST',
  '/backend/v1/o-vila-stream',
  (e) => {
    try {
      const body = e.requestInfo().body || {}
      const userId = e.auth?.id
      if (!userId) return e.unauthorizedError('auth required')
      const rawMessage = (body.message || '').trim()
      if (!rawMessage) return e.badRequestError('message is required')

      const userRecord = e.auth
      const userRole = userRecord?.getString('role') || 'staff'
      const isManagerOrAdmin = ['admin', 'contador', 'employee', 'staff'].includes(userRole)

      // 1. Detectar intenção explícita de ensinar/gravar na base de conhecimento
      // Ex.: "aprenda:", "gravar conhecimento:", "gravar:", "lembrar que", "lembre-se que", "atualize a base:"
      let learnedNotice = ''
      const lower = rawMessage.toLowerCase()
      const teachTriggers = [
        'aprenda:',
        'aprenda que:',
        'aprenda que',
        'aprenda',
        'gravar conhecimento:',
        'gravar na base:',
        'gravar:',
        'lembrar que:',
        'lembrar que',
        'lembre-se que:',
        'lembre-se que',
        'atualize a base:',
        'atualizar a base:',
        'ensinar:',
      ]

      let matchedTrigger = null
      for (let i = 0; i < teachTriggers.length; i++) {
        const trig = teachTriggers[i]
        if (lower.startsWith(trig)) {
          matchedTrigger = trig
          break
        }
      }

      if (matchedTrigger && isManagerOrAdmin) {
        try {
          let knowledgeText = rawMessage.substring(matchedTrigger.length).trim()
          if (knowledgeText.length > 5) {
            // Detectar categoria plausível
            let detectedCategory = 'geral'
            const lowerContent = knowledgeText.toLowerCase()
            if (
              lowerContent.includes('mei') ||
              lowerContent.includes('simei') ||
              lowerContent.includes('das ') ||
              lowerContent.includes('pgmei')
            ) {
              detectedCategory = 'mei'
            } else if (
              lowerContent.includes('rural') ||
              lowerContent.includes('fazenda') ||
              lowerContent.includes('produtor') ||
              lowerContent.includes('itr') ||
              lowerContent.includes('lcdpr')
            ) {
              detectedCategory = 'rural'
            } else if (
              lowerContent.includes('transporte') ||
              lowerContent.includes('transportadora') ||
              lowerContent.includes('cte') ||
              lowerContent.includes('mdfe') ||
              lowerContent.includes('antt') ||
              lowerContent.includes('frota')
            ) {
              detectedCategory = 'transporte'
            } else if (
              lowerContent.includes('honorário') ||
              lowerContent.includes('honorario') ||
              lowerContent.includes('cobrança') ||
              lowerContent.includes('cobranca') ||
              lowerContent.includes('preço') ||
              lowerContent.includes('preco')
            ) {
              detectedCategory = 'honorarios'
            }

            // Gerar título resumido
            let title = knowledgeText.split(/[.\n]/)[0].trim()
            if (title.length > 60) {
              title = title.substring(0, 57) + '...'
            }
            if (!title) {
              title = 'Orientação do Gestor (' + new Date().toLocaleDateString('pt-BR') + ')'
            }

            const kbCol = $app.findCollectionByNameOrId('knowledge_base')
            const kbRecord = new Record(kbCol)
            kbRecord.set('title', title)
            kbRecord.set('content', knowledgeText)
            kbRecord.set('category', detectedCategory)
            kbRecord.set('tags', 'orientacao_gestor,' + detectedCategory)
            $app.save(kbRecord)

            learnedNotice =
              '[SISTEMA: Conhecimento gravado com sucesso na Base de Conhecimento com o título "' +
              title +
              '" e categoria "' +
              detectedCategory +
              '". Confirme ao gestor que este ensinamento foi salvo e será utilizado.]\n\n'
          }
        } catch (saveErr) {
          $app
            .logger()
            .error('Falha ao salvar conhecimento a partir do chat', 'error', saveErr.message)
        }
      }

      // 2. Retrieval ativo da knowledge_base por similaridade ou palavras-chave
      let retrievedContext = ''
      try {
        const queryTerms = lower
          .replace(/[?.,!;:]/g, ' ')
          .split(' ')
          .map((s) => s.trim())
          .filter((s) => s.length > 3)
          .slice(0, 6)

        let matchingRecords = []

        // Se tiver menção a MEI, prioriza a categoria mei
        if (
          lower.includes('mei') ||
          lower.includes('simei') ||
          lower.includes('microempreendedor') ||
          lower.includes('das')
        ) {
          try {
            matchingRecords = $app.findRecordsByFilter(
              'knowledge_base',
              'category = "mei"',
              '-updated',
              4,
              0,
            )
          } catch (_) {}
        }

        // Se não pegou por categoria ou termos adicionais, faz busca textual
        if (matchingRecords.length === 0 && queryTerms.length > 0) {
          const filterClauses = queryTerms.map(
            (t) => '(title ~ "' + t + '" || content ~ "' + t + '")',
          )
          const filterExpr = filterClauses.join(' || ')
          try {
            matchingRecords = $app.findRecordsByFilter(
              'knowledge_base',
              filterExpr,
              '-updated',
              3,
              0,
            )
          } catch (_) {}
        }

        if (matchingRecords.length > 0) {
          const snippets = matchingRecords.map((r) => {
            const cat = r.getString('category') || 'geral'
            return (
              '---\n[ARTIGO BASE DE CONHECIMENTO (' +
              cat +
              ')]: ' +
              r.getString('title') +
              '\n' +
              r.getString('content')
            )
          })
          retrievedContext =
            '[INFORMAÇÕES RELEVANTES DA BASE DE CONHECIMENTO INTERNA]:\n' +
            snippets.join('\n\n') +
            '\n\n(Instrução: utilize essas orientações da Base de Conhecimento para fundamentar a resposta com precisão e cite a Base de Conhecimento quando apropriado.)\n\n'
        }
      } catch (retrievalErr) {
        $app
          .logger()
          .warn('Erro ao buscar knowledge_base para o Ô Vila', 'error', retrievalErr.message)
      }

      const conv = $ai.agent('o-vila').getOrCreateConversation({
        user_id: userId,
        id: body.conversation_id || null,
      })

      // Monta mensagem final injetando o contexto recuperado e confirmação de aprendizado se houver
      let finalAgentMessage = rawMessage
      if (learnedNotice || retrievedContext) {
        finalAgentMessage = (
          learnedNotice +
          retrievedContext +
          'Mensagem do interlocutor: ' +
          rawMessage
        ).trim()
      }

      const iter = $ai.agent('o-vila').chat({
        user_id: userId,
        conversation_id: conv.id,
        message: finalAgentMessage,
        stream: true,
      })

      e.response.header().set('Content-Type', 'text/event-stream')
      e.response.header().set('Cache-Control', 'no-cache')
      e.response.header().set('X-Conversation-Id', conv.id)
      $response.stream(e, iter)
    } catch (err) {
      if (err instanceof SkipAiConfigError)
        return e.json(503, { error: 'AI temporarily unavailable' })
      if (err instanceof SkipAiAgentsError) {
        const status = err.status || 500
        return e.json(status, { error: status >= 500 ? 'agent request failed' : err.message })
      }
      if (err instanceof SkipAiError) {
        const status = err.status || 502
        return e.json(status, { error: status >= 500 ? 'AI temporarily unavailable' : err.message })
      }
      throw err
    }
  },
  $apis.requireAuth(),
)
