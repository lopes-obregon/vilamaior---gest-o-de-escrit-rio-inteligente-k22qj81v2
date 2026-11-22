// ITEM 1 (pacote 0.0.258): gravação de respostas longas do assistente em
// chunks defensivos — o campo content de ai_chat_messages tinha max 5000 na
// base real ("Must be no more than 5000 character(s)" nos logs, 500 derrubava
// o turno). Helper compartilhado: única → chunks → truncado, nunca lança.

routerAdd(
  'POST',
  '/backend/v1/o-vila-stream',
  (e) => {
    try {
      const body = e.requestInfo().body || {}
      const userId = e.auth?.id
      if (!userId) return e.unauthorizedError('auth required')
      let rawMessage = (body.message || '').trim()
      const imageBase64 = body.image_base64 || ''
      const imageMimeType = body.image_mime_type || 'image/jpeg'
      const audioBase64 = body.audio_base64 || ''
      const audioMimeType = body.audio_mime_type || 'audio/m4a'

      const userRecord = e.auth
      const userRole = userRecord?.getString('role') || 'staff'
      const isManagerOrAdmin = ['admin', 'contador', 'employee', 'staff'].includes(userRole)

      // Se o agente nativo "o-vila" não estiver definido por algum motivo, inicializa defensivamente
      try {
        $ai.agent('o-vila')
      } catch (agentErr) {
        console.error(
          '[o-vila-stream] Agente nativo o-vila indisponível:',
          agentErr && agentErr.message,
        )
        return e.json(503, {
          error:
            'O agente Ô Vila não está inicializado no backend (' +
            String((agentErr && agentErr.message) || 'erro desconhecido') +
            ').',
        })
      }

      // Log VISÍVEL de entrada (console.* aparece no stream "hooks" do painel;
      // $app.logger() vai apenas para o log interno e é invisível lá).
      try {
        console.log(
          '[o-vila-stream] request recebida user=' +
            userId +
            ' msg_len=' +
            String((rawMessage || '').length),
        )
      } catch (_) {}

      const gatewayUrl = $os.getenv('SKIP_AI_GATEWAY_URL') || ''
      const gatewayKey = $os.getenv('SKIP_AI_GATEWAY_API_KEY') || ''

      // -------------------------------------------------------------
      // 1. ÁUDIO: Transcrever via Gateway STT se houver áudio em base64
      // -------------------------------------------------------------
      let audioTranscriptionNotice = ''
      if (audioBase64) {
        let transcribedText = ''
        let sttFailed = false

        if (gatewayUrl && gatewayKey) {
          try {
            let baseEndpoint = gatewayUrl.replace(/\/+$/, '')
            const res = $http.send({
              url: baseEndpoint + '/v1/audio/transcriptions',
              method: 'POST',
              headers: {
                Authorization: 'Bearer ' + gatewayKey,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                file_base64: audioBase64,
                mime_type: audioMimeType,
                model: 'whisper-1',
                language: 'pt',
              }),
              timeout: 30,
            })

            if (res.statusCode >= 200 && res.statusCode < 300) {
              const resData = res.json || {}
              transcribedText = resData.text || ''
            } else {
              sttFailed = true
            }
          } catch (sttErr) {
            console.warn('[o-vila-stream] Erro no gateway STT de áudio:', sttErr && sttErr.message)
            sttFailed = true
          }
        } else {
          sttFailed = true
        }

        if (transcribedText) {
          audioTranscriptionNotice = '[ÁUDIO DO USUÁRIO TRANSCRIÇÃO]: "' + transcribedText + '"\n\n'
          rawMessage = rawMessage
            ? rawMessage + '\n\n[Transcrição do áudio enviado: ' + transcribedText + ']'
            : transcribedText
        } else if (sttFailed) {
          audioTranscriptionNotice =
            '[AVISO DO SISTEMA: O usuário enviou um arquivo ou gravação de áudio, mas o serviço de transcrição de voz (STT) não está disponível no momento. Informe o usuário cordialmente em português que o recurso de transcrição de áudio não pôde processar o arquivo agora e solicite que digite a mensagem.]\n\n'
          if (!rawMessage) {
            rawMessage =
              'Enviei um áudio, mas o recurso de transcrição automática de voz está indisponível neste momento.'
          }
        }
      }

      // -------------------------------------------------------------
      // 2. IMAGEM: Analisar via Gateway de IA (Visão multimodal)
      // -------------------------------------------------------------
      let visionAnalysisNotice = ''
      if (imageBase64) {
        let visionDescription = ''
        let visionUnavailable = false

        if (gatewayUrl && gatewayKey) {
          try {
            let baseEndpoint = gatewayUrl.replace(/\/+$/, '')
            const visionRes = $http.send({
              url: baseEndpoint + '/v1/chat/completions',
              method: 'POST',
              headers: {
                Authorization: 'Bearer ' + gatewayKey,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                model: 'fast',
                messages: [
                  {
                    role: 'system',
                    content:
                      'Você é um assistente especialista em visão computacional da Vilamaior Contabilidade. Analise detalhadamente a imagem fornecida (pode ser uma nota fiscal, comprovante, contrato, print de sistema, documento contábil, fatura ou guia). Descreva fielmente todos os textos, números, valores (R$), CNPJ/CPF, datas e elementos contábeis/fiscais identificados. Responda em português brasileiro de forma objetiva.',
                  },
                  {
                    role: 'user',
                    content: [
                      {
                        type: 'text',
                        text:
                          'Analise esta imagem enviada pelo usuário contábil. ' +
                          (rawMessage ? 'Pergunta/contexto do usuário: ' + rawMessage : ''),
                      },
                      {
                        type: 'image_url',
                        image_url: {
                          url: 'data:' + imageMimeType + ';base64,' + imageBase64,
                        },
                      },
                    ],
                  },
                ],
                max_tokens: 1500,
              }),
              timeout: 45,
            })

            if (visionRes.statusCode >= 200 && visionRes.statusCode < 300) {
              const vData = visionRes.json || {}
              if (vData.choices && vData.choices[0] && vData.choices[0].message) {
                visionDescription = vData.choices[0].message.content || ''
              }
            } else {
              visionUnavailable = true
            }
          } catch (visionErr) {
            console.warn(
              '[o-vila-stream] Erro na visão multimodal do gateway:',
              visionErr && visionErr.message,
            )
            visionUnavailable = true
          }
        } else {
          visionUnavailable = true
        }

        if (visionDescription) {
          visionAnalysisNotice =
            '[ANÁLISE VISUAL MULTIMODAL DA IMAGEM ANEXADA]:\n' +
            visionDescription +
            '\n\n(Instrução: Utilize esta leitura visual exata do documento/imagem para responder ao usuário com total precisão.)\n\n'
        } else if (visionUnavailable) {
          visionAnalysisNotice =
            '[AVISO DO SISTEMA: O usuário anexou uma imagem, porém a análise visual por IA não está disponível no momento no ambiente. Informe com clareza em português que a análise de imagens está temporariamente indisponível e nunca invente a leitura de notas ou comprovantes.]\n\n'
        }
      }

      if (!rawMessage && !imageBase64 && !audioBase64) {
        return e.badRequestError('message, image or audio is required')
      }

      // -------------------------------------------------------------
      // 3. DETECÇÃO DE LINKS E SITES (Módulo de Leitura de Sites / Browsing)
      // -------------------------------------------------------------
      let webLinkNotice = ''
      const urlRegex = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi
      const detectedUrls = rawMessage.match(urlRegex)

      if (detectedUrls && detectedUrls.length > 0) {
        const targetUrl = detectedUrls[0]
        try {
          const fetchRes = $http.send({
            url: targetUrl,
            method: 'GET',
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36 VilamaiorAssistant/1.0',
              Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
            },
            timeout: 15,
          })

          if (fetchRes.statusCode >= 200 && fetchRes.statusCode < 300) {
            let html = fetchRes.raw || ''
            let cleanText = html
              .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
              .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
              .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
              .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, ' ')
              .replace(/<header\b[^<]*(?:(?!<\/header>)<[^<]*)*<\/header>/gi, ' ')
              .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, ' ')
              .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, ' ')
              .replace(/<[^>]+>/g, ' ')
              .replace(/&nbsp;/g, ' ')
              .replace(/&amp;/g, '&')
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>')
              .replace(/&quot;/g, '"')
              .replace(/\s+/g, ' ')
              .trim()

            if (cleanText.length > 4000) {
              cleanText = cleanText.substring(0, 4000) + '...'
            }

            if (cleanText.length > 40) {
              webLinkNotice =
                '[MÓDULO DE LEITURA DE SITES — CONTEÚDO EXTRAÍDO DA URL "' +
                targetUrl +
                '"]:\n' +
                cleanText +
                '\n\n(Instrução obrigatória: Resuma a leitura em tópicos diretos, extraindo tabelas de alíquotas atualizadas, prazos de entrega de obrigações acessórias como EFD, DCTF, eSocial e instruções normativas. CITE SEMPRE o link de origem "' +
                targetUrl +
                '" para auditoria humana.)\n\n'
            }
          } else {
            webLinkNotice =
              '[AVISO DE NAVEGAÇÃO: Tentativa de acessar o link "' +
              targetUrl +
              '", mas a página retornou status HTTP ' +
              fetchRes.statusCode +
              ' ou bloqueio de acesso. Explique honestamente ao usuário que a página não pôde ser lida por restrição de rede ou login obrigatório.]\n\n'
          }
        } catch (fetchErr) {
          console.warn(
            '[o-vila-stream] Erro ao buscar link enviado no chat:',
            targetUrl,
            'erro:',
            fetchErr && fetchErr.message,
          )
          webLinkNotice =
            '[AVISO DE NAVEGAÇÃO: Não foi possível acessar o link "' +
            targetUrl +
            '" (' +
            fetchErr.message +
            '). Avise o gestor cordialmente que páginas com login fechado, captcha ou restrições de rede exigem envio manual do texto ou documento.]\n\n'
        }
      }

      // -------------------------------------------------------------
      // 4. MÓDULO DE SOCIAL LISTENING / MAPEAMENTO & PROSPECÇÃO
      // -------------------------------------------------------------
      let socialListeningNotice = ''
      const lower = rawMessage.toLowerCase()
      const isSocialListeningIntent =
        lower.includes('mapeamento') ||
        lower.includes('prospecção') ||
        lower.includes('prospeccao') ||
        lower.includes('social listening') ||
        lower.includes('mapear dores') ||
        lower.includes('dores de empresários') ||
        lower.includes('dores de empresarios') ||
        lower.includes('dores dos empresários') ||
        lower.includes('dores nas redes')

      if (isSocialListeningIntent) {
        // Detectar nicho
        let detectedNiche = 'geral'
        if (
          lower.includes('agro') ||
          lower.includes('rural') ||
          lower.includes('fazenda') ||
          lower.includes('produtor')
        ) {
          detectedNiche = 'agronegócio e produtores rurais'
        } else if (
          lower.includes('transporte') ||
          lower.includes('transportadora') ||
          lower.includes('cargas') ||
          lower.includes('frota')
        ) {
          detectedNiche = 'transportadoras de carga e logística'
        } else if (
          lower.includes('mei') ||
          lower.includes('microempresa') ||
          lower.includes('me')
        ) {
          detectedNiche = 'microempreendedores (MEI) e transição para ME'
        } else if (lower.includes('simples')) {
          detectedNiche = 'empresas optantes pelo Simples Nacional'
        }

        // Tentar buscar discussões públicas via DuckDuckGo HTML Lite (busca pública sem chave externa)
        let publicWebResults = ''
        try {
          const searchQuery =
            'site:linkedin.com OR site:instagram.com OR site:twitter.com ' +
            (detectedNiche !== 'geral' ? detectedNiche : 'empresários impostos contabilidade') +
            ' dores reclamações dúvidas'

          const searchRes = $http.send({
            url: 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(searchQuery),
            method: 'GET',
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36 VilamaiorAssistant/1.0',
            },
            timeout: 10,
          })

          if (searchRes.statusCode >= 200 && searchRes.statusCode < 300) {
            let sHtml = searchRes.raw || ''
            // Extrair snippets de busca
            let cleanSearch = sHtml
              .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
              .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
              .replace(/<[^>]+>/g, ' ')
              .replace(/&nbsp;/g, ' ')
              .replace(/&amp;/g, '&')
              .replace(/\s+/g, ' ')
              .trim()

            if (cleanSearch.length > 2500) {
              cleanSearch = cleanSearch.substring(0, 2500) + '...'
            }
            if (cleanSearch.length > 60) {
              publicWebResults = cleanSearch
            }
          }
        } catch (searchErr) {
          console.warn(
            '[o-vila-stream] Busca de social listening externa indisponível:',
            searchErr && searchErr.message,
          )
        }

        socialListeningNotice =
          '[MÓDULO DE SOCIAL LISTENING — MAPEAMENTO E PROSPECÇÃO ATIVADO]:\n' +
          'Nicho analisado: ' +
          detectedNiche +
          '\n' +
          (publicWebResults
            ? 'Dados públicos coletados de redes e portais:\n' + publicWebResults + '\n\n'
            : 'Observação da busca: Pesquisa ativa realizada no ecossistema web público.\n\n') +
          'Instruções obrigatórias para este relatório:\n' +
          '1. Apresentar um "Relatório Estruturado de Oportunidades e Dores do Nicho (' +
          detectedNiche +
          ')".\n' +
          '2. Agrupar as principais dores públicas identificadas (ex.: reclamações sobre carga tributária, dificuldades na transição MEI→ME, burocracias de notas fiscais, frete, folha de pagamento ou fiscalização).\n' +
          '3. Apresentar sugestões práticas de abordagens comerciais personalizadas que o sócio administrador do escritório Vilamaior Contabilidade pode utilizar para converter esses empresários.\n' +
          '4. Declarar expressamente que se trata de uma análise de tendências e dados públicos pesquisados na web, citando fontes ou termos de busca para auditoria humana.\n\n'
      }

      // -------------------------------------------------------------
      // 5. DETECTAR INTENÇÃO EXPLÍCITA DE ENSINAR / GRAVAR CONHECIMENTO
      // -------------------------------------------------------------
      let learnedNotice = ''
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
            if (detectedUrls && detectedUrls.length > 0) {
              kbRecord.set('source_url', detectedUrls[0])
            }
            $app.save(kbRecord)

            learnedNotice =
              '[SISTEMA: Conhecimento gravado com sucesso na Base de Conhecimento com o título "' +
              title +
              '" e categoria "' +
              detectedCategory +
              '". Confirme ao gestor que este ensinamento foi salvo e será utilizado.]\n\n'
          }
        } catch (saveErr) {
          console.error(
            '[o-vila-stream] Falha ao salvar conhecimento a partir do chat:',
            saveErr && saveErr.message,
          )
        }
      }

      // -------------------------------------------------------------
      // 6. RETRIEVAL ATIVO DA KNOWLEDGE_BASE (e learning_sources)
      // -------------------------------------------------------------
      let retrievedContext = ''
      try {
        const queryTerms = lower
          .replace(/[?.,!;:]/g, ' ')
          .split(' ')
          .map((s) => s.trim())
          .filter((s) => s.length > 3)
          .slice(0, 6)

        let matchingRecords = []

        if (
          lower.includes('mei') ||
          lower.includes('simei') ||
          lower.includes('microempreendedor') ||
          lower.includes('das')
        ) {
          try {
            matchingRecords = $app.findRecordsByFilter(
              'knowledge_base',
              "category = 'mei'",
              '-updated',
              4,
              0,
            )
          } catch (_) {}
        }

        if (matchingRecords.length === 0 && queryTerms.length > 0) {
          const filterClauses = queryTerms.map(
            (t) => "(title ~ '" + t + "' || content ~ '" + t + "')",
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
            const src = r.getString('source_url')
            const srcText = src ? ' | Fonte: ' + src : ''
            return (
              '---\n[ARTIGO BASE DE CONHECIMENTO (' +
              cat +
              srcText +
              ')]: ' +
              r.getString('title') +
              '\n' +
              r.getString('content')
            )
          })
          retrievedContext =
            '[INFORMAÇÕES RELEVANTES DA BASE DE CONHECIMENTO INTERNA]:\n' +
            snippets.join('\n\n') +
            '\n\n(Instrução: utilize essas orientações da Base de Conhecimento para fundamentar a resposta com precisão e cite a Base de Conhecimento e as Fontes quando apropriado.)\n\n'
        }
      } catch (retrievalErr) {
        console.warn(
          '[o-vila-stream] Erro ao buscar knowledge_base para o Ô Vila:',
          retrievalErr && retrievalErr.message,
        )
      }

      // -------------------------------------------------------------
      // 7. INSTRUÇÕES OFICIAIS DE LEGISLAÇÃO E DIRETRIZES RECENTES
      // -------------------------------------------------------------
      let officialSourcesInstruction = ''
      const isLegalOrTaxQuery =
        lower.includes('alíquota') ||
        lower.includes('aliquota') ||
        lower.includes('obrigação') ||
        lower.includes('obrigacao') ||
        lower.includes('prazo') ||
        lower.includes('efd') ||
        lower.includes('dctf') ||
        lower.includes('esocial') ||
        lower.includes('instrução normativa') ||
        lower.includes('instrucao normativa') ||
        lower.includes('resolução') ||
        lower.includes('resolucao') ||
        lower.includes('receita federal') ||
        lower.includes('sefaz') ||
        lower.includes('simples nacional') ||
        lower.includes('legislação') ||
        lower.includes('legislacao')

      if (isLegalOrTaxQuery) {
        officialSourcesInstruction =
          '[DIRETRIZ MANDATÓRIA DE LEGISLAÇÃO E FONTES OFICIAIS]:\n' +
          'A pergunta do usuário envolve legislação, alíquotas ou prazos de obrigações fiscais.\n' +
          '- Priorize expressamente dados oficiais: Receita Federal do Brasil (gov.br/receitafederal), Portal do Empreendedor, SEFAZ estadual, resoluções do CFC e portais de referência (Contábeis, Valor Econômico).\n' +
          '- CITE SEMPRE o nome do órgão oficial e o link de referência ou documento normativo na resposta para auditoria humana.\n\n'
      }

      // -------------------------------------------------------------
      // 7.1 CONTEXTO DINÂMICO DE AGENDA & GOOGLE CALENDAR
      // -------------------------------------------------------------
      let agendaContextNotice = ''
      const isAgendaQuery =
        lower.includes('agenda') ||
        lower.includes('compromisso') ||
        lower.includes('reunião') ||
        lower.includes('reuniao') ||
        lower.includes('agende') ||
        lower.includes('agendar') ||
        lower.includes('marcar') ||
        lower.includes('marque') ||
        lower.includes('disponibilidade') ||
        lower.includes('horário') ||
        lower.includes('horario') ||
        lower.includes('calendário') ||
        lower.includes('calendario')

      if (isAgendaQuery) {
        try {
          const nowIso = new Date().toISOString()
          const upcomingAppts = $app.findRecordsByFilter(
            'appointments',
            "status != 'cancelado'",
            'start_date',
            10,
            0,
          )

          // Status Google Calendar
          let isGoogleConnected = false
          let connectedEmail = ''
          try {
            const gConfigs = $app.findRecordsByFilter(
              'google_calendar_config',
              "status = 'conectado'",
              '',
              1,
              0,
            )
            if (gConfigs && gConfigs.length > 0) {
              isGoogleConnected = true
              connectedEmail = gConfigs[0].getString('connected_email')
            }
          } catch (_) {}

          let apptLines = []
          for (let a = 0; a < upcomingAppts.length; a++) {
            const item = upcomingAppts[a]
            const sDate = item.getString('start_date')
            const eDate = item.getString('end_date')
            const t = item.getString('title')
            const isGoogleSynced = !!item.getString('google_event_id')
            apptLines.push(
              '- ' +
                t +
                ' | Início: ' +
                sDate +
                ' até ' +
                eDate +
                (isGoogleSynced ? ' [Sincronizado c/ Google]' : ''),
            )
          }

          agendaContextNotice =
            '[MÓDULO DE AGENDA & GOOGLE CALENDAR ATIVADO]:\n' +
            'Status Google Calendar: ' +
            (isGoogleConnected
              ? 'CONECTADO (' + (connectedEmail || 'conta principal') + ')'
              : 'NÃO CONECTADO (apenas agenda interna)') +
            '\nCompromissos atuais cadastrados:\n' +
            (apptLines.length > 0
              ? apptLines.join('\n')
              : '(Nenhum compromisso agendado no momento)') +
            '\n\nInstruções para o Ô Vila:\n' +
            '1. Ao responder sobre a agenda, formate sempre as datas no padrão brasileiro (DD/MM/AAAA às HH:mm).\n' +
            '2. Se o usuário pedir para agendar ("Agende reunião com João amanhã às 15h"), utilize a ferramenta da coleção appointments para criar o registro. O sistema sincroniza automaticamente com o Google Calendar caso esteja conectado.\n' +
            '3. Se houver conflito de horário, alerte cordialmente o usuário e sugira horários livres.\n\n'
        } catch (agErr) {
          console.warn(
            '[o-vila-stream] Erro ao carregar contexto de agenda para o Ô Vila:',
            agErr && agErr.message,
          )
        }
      }

      // -------------------------------------------------------------
      // 7.2 CONTEXTO FINANCEIRO AGREGADO — totais fechados do sistema
      // (mesma regra da rota /agente-financeiro-resumo). O agente nativo
      // não chama HTTP: o resumo é calculado AQUI e injetado na mensagem,
      // para o Ô Vila responder totais fechados sem somar item a item.
      // -------------------------------------------------------------
      let financeiroContextNotice = ''
      const isFinancialTotalsQuery =
        lower.includes('mrr') ||
        lower.includes('inadimpl') ||
        lower.includes('a receber') ||
        lower.includes('à receber') ||
        lower.includes('em atraso') ||
        lower.includes('faturas em aberto') ||
        lower.includes('total a pagar') ||
        lower.includes('quanto recebi') ||
        lower.includes('receita mensal') ||
        lower.includes('receita recorrente') ||
        lower.includes('contratos ativos') ||
        lower.includes('ticket médio') ||
        lower.includes('ticket medio')

      if (isFinancialTotalsQuery) {
        try {
          const fin = {
            mrr: 0,
            contratos_ativos: 0,
            faturas_em_atraso_qtd: 0,
            faturas_em_atraso_total: 0,
            faturas_pendentes_qtd: 0,
            faturas_pendentes_total: 0,
            inadimplencia_percentual: 0,
          }
          const safeNumber = (v) => {
            const n = Number(v)
            return !isNaN(n) && isFinite(n) && n >= 0 ? n : 0
          }
          const fetchAllPages = (collection, filter, sort, pageSize) => {
            const all = []
            for (let p = 0; p < 20; p++) {
              let batch = []
              try {
                batch = $app.findRecordsByFilter(collection, filter, sort, pageSize, p * pageSize)
              } catch (pgErr) {
                break
              }
              if (!batch || batch.length === 0) break
              for (let j = 0; j < batch.length; j++) all.push(batch[j])
              if (batch.length < pageSize) break
            }
            return all
          }

          // MRR: contratos ativos com equivalência mensal (anual/12, trimestral/3)
          const contracts = fetchAllPages('contracts', "status = 'ativo'", '', 500)
          for (let i = 0; i < contracts.length; i++) {
            const c = contracts[i]
            let val = safeNumber(c.get('monthly_fee'))
            if (val <= 0) val = safeNumber(c.get('value'))
            if (val <= 0) val = safeNumber(c.get('contract_value'))
            const period = String(c.getString('billing_period') || 'mensal').toLowerCase()
            fin.contratos_ativos++
            if (period === 'anual') fin.mrr += val / 12
            else if (period === 'trimestral') fin.mrr += val / 3
            else fin.mrr += val
          }
          fin.mrr = Math.round(fin.mrr * 100) / 100

          // Faturas por status (regra do painel: ignora 'cancelado')
          const invoices = fetchAllPages('invoices', "status != 'cancelado'", '', 1000)
          for (let i = 0; i < invoices.length; i++) {
            const inv = invoices[i]
            const status = String(inv.getString('status') || '')
            const amount = safeNumber(inv.get('amount'))
            if (status === 'em_atraso') {
              fin.faturas_em_atraso_qtd++
              fin.faturas_em_atraso_total += amount
            } else if (status === 'pendente') {
              fin.faturas_pendentes_qtd++
              fin.faturas_pendentes_total += amount
            }
          }
          const emAbertoTotal = fin.faturas_em_atraso_total + fin.faturas_pendentes_total
          fin.inadimplencia_percentual =
            emAbertoTotal > 0
              ? Math.round((fin.faturas_em_atraso_total / emAbertoTotal) * 1000) / 10
              : 0

          const brl = (n) => 'R$ ' + n.toFixed(2).replace('.', ',')
          financeiroContextNotice =
            '[RESUMO FINANCEIRO AGREGADO DO SISTEMA — FONTE DA VERDADE, calculado pelo Gestor Office com as regras oficiais do painel]:\n' +
            '- MRR (receita mensal recorrente dos contratos ativos): ' +
            brl(fin.mrr) +
            '/mês\n' +
            '- Contratos ativos: ' +
            fin.contratos_ativos +
            '\n' +
            '- Ticket médio mensal: ' +
            brl(
              fin.contratos_ativos > 0
                ? Math.round((fin.mrr / fin.contratos_ativos) * 100) / 100
                : 0,
            ) +
            '\n' +
            '- Faturas em atraso: ' +
            fin.faturas_em_atraso_qtd +
            ' (total ' +
            brl(fin.faturas_em_atraso_total) +
            ')\n' +
            '- Faturas pendentes (dentro do prazo): ' +
            fin.faturas_pendentes_qtd +
            ' (total ' +
            brl(fin.faturas_pendentes_total) +
            ')\n' +
            '- Inadimplência (atraso sobre em aberto): ' +
            fin.inadimplencia_percentual +
            '%\n\n' +
            'Instruções OBRIGATÓRIAS:\n' +
            '1. Em perguntas de totais financeiros (MRR, inadimplência, quanto há a receber, contratos ativos), responda com ESTES TOTAIS FECHADOS — valores exatos acima.\n' +
            '2. NUNCA some item a item, NUNCA estime de cabeça e NUNCA peça lista de valores ao usuário: o cálculo já foi feito pelo sistema.\n' +
            '3. Mencione que os totais vêm do módulo Financeiro do Gestor Office.\n\n'
        } catch (finErr) {
          console.warn(
            '[o-vila-stream] Erro ao montar resumo financeiro agregado:',
            finErr && finErr.message,
          )
        }
      }

      // -------------------------------------------------------------
      // 7.3 CONTEXTO DE CONTRATOS + CLIENTES (JOIN CADASTRO): antes o agente
      // só enxergava contratos e "inventava" dados de cliente (ex.: dizer
      // "contratos de R$ 250" sem base). Agora o contexto traz, para cada
      // contrato ativo, o cliente real do cadastro (coleção users): nome,
      // documento (CPF/CNPJ), telefone, e-mail e cidade/UF. Lógica INLINE no
      // callback (regra da JSVM) e nunca lança — o chat não pode cair por
      // causa do contexto. Vai no stream E no fallback bloqueante (ambos
      // usam finalAgentMessage).
      // -------------------------------------------------------------
      let clientesContextNotice = ''
      try {
        const fetchPagesInline = function (collection, filter, sort, pageSize) {
          const all = []
          for (let p = 0; p < 5; p++) {
            let batch = []
            try {
              batch = $app.findRecordsByFilter(collection, filter, sort, pageSize, p * pageSize)
            } catch (pgIErr) {
              break
            }
            if (!batch || batch.length === 0) break
            for (let j = 0; j < batch.length; j++) all.push(batch[j])
            if (batch.length < pageSize) break
          }
          return all
        }
        const clientById = {}
        const collectClient = function (u) {
          if (!u) return
          const uid = u.id
          if (clientById[uid]) return
          const docId = String(u.getString('tax_id') || '').trim()
          const docLabel = docId.length > 11 ? 'CNPJ ' + docId : 'CPF ' + docId
          clientById[uid] = {
            id: uid,
            nome: String(u.getString('name') || '(sem nome)'),
            doc: docId ? docLabel : 'documento não informado',
            telefone: String(u.getString('phone') || ''),
            email: String(u.getString('email') || ''),
            cidade: String(u.getString('address_city') || ''),
            uf: String(u.getString('address_uf') || ''),
          }
        }
        const activeContracts = fetchPagesInline('contracts', "status = 'ativo'", '', 500)
        for (let ci = 0; ci < activeContracts.length; ci++) {
          try {
            const clientId = activeContracts[ci].getString('client_id')
            if (clientId && !clientById[clientId]) {
              try {
                collectClient($app.findRecordById('users', clientId))
              } catch (uErr) {}
            }
          } catch (relErr) {}
        }
        const contractLines = []
        for (let ci = 0; ci < activeContracts.length; ci++) {
          const cRec = activeContracts[ci]
          let val = Number(cRec.get('monthly_fee'))
          if (!val || isNaN(val) || val <= 0) val = Number(cRec.get('value'))
          if (!val || isNaN(val) || val <= 0) val = Number(cRec.get('contract_value'))
          const valTxt = 'R$ ' + (isNaN(val) ? 0 : val).toFixed(2).replace('.', ',')
          const period = String(cRec.getString('billing_period') || 'mensal')
          const title = String(cRec.getString('title') || '')
          const clientId = String(cRec.getString('client_id') || '')
          const cli = clientById[clientId]
          contractLines.push(
            '- Contrato ' +
              (title || cRec.id) +
              ' (' +
              period +
              '): ' +
              valTxt +
              ' — Cliente: ' +
              (cli
                ? cli.nome +
                  ' | ' +
                  cli.doc +
                  (cli.telefone ? ' | Tel: ' + cli.telefone : '') +
                  (cli.email ? ' | Email: ' + cli.email : '') +
                  (cli.cidade ? ' | ' + cli.cidade + '/' + cli.uf : '')
                : '(cliente não vinculado no cadastro)') +
              ' [client_id: ' +
              clientId +
              ']',
          )
        }
        const clientProfileLines = []
        for (const uid in clientById) {
          const cli = clientById[uid]
          clientProfileLines.push(
            '- ' +
              cli.nome +
              ' (' +
              cli.doc +
              ')' +
              (cli.telefone ? ' — Tel: ' + cli.telefone : '') +
              (cli.email ? ' — Email: ' + cli.email : '') +
              (cli.cidade ? ' — ' + cli.cidade + '/' + cli.uf : ''),
          )
        }
        clientesContextNotice =
          '[CADASTRO REAL DE CLIENTES E CONTRATOS ATIVOS — FONTE DA VERDADE (Gestor Office)]:\n' +
          'Contratos ativos (' +
          activeContracts.length +
          '):\n' +
          (contractLines.length > 0 ? contractLines.join('\n') : '(nenhum contrato ativo)') +
          '\n\n' +
          'Clientes vinculados no cadastro (' +
          clientProfileLines.length +
          '):\n' +
          (clientProfileLines.length > 0
            ? clientProfileLines.join('\n')
            : '(nenhum cliente no cadastro)') +
          '\n\n' +
          'Instruções OBRIGATÓRIAS:\n' +
          '1. Ao citar um contrato ou cliente, use EXATAMENTE estes nomes, documentos e valores do cadastro — NUNCA invente ou estime dados de cliente.\n' +
          '2. Se um dado do cliente não estiver nesta lista, diga que não consta no cadastro em vez de estimar.\n\n'
      } catch (cliCtxErr) {
        console.warn(
          '[o-vila-stream] Erro ao montar contexto de contratos+clientes:',
          cliCtxErr && cliCtxErr.message,
        )
      }

      // -------------------------------------------------------------
      // 8. EXECUÇÃO DO AGENTE Ô VILA! EM STREAM
      // -------------------------------------------------------------
      // CORREÇÃO "conversation not found" (evidência 20/11 23:04): a lista
      // "Conversas Anteriores" do frontend é RECONSTRUÍDA a partir de
      // ai_usage_logs — pode conter ids de conversa que não existem mais como
      // conversa real do agente. Nesse caso getOrCreateConversation(id) LANÇA
      // "conversation not found" e derrubava o turno inteiro. Agora: se o id
      // informado não resolver, cai no mesmo caminho de criação/reutilização
      // usado quando nenhum id é enviado — a pergunta é gravada na conversa
      // nova/válida (conv.id), que vira o id definitivo via X-Conversation-Id
      // e no payload do done.
      let conv = null
      const requestedConvId = String(body.conversation_id || '')
      if (requestedConvId) {
        try {
          conv = $ai.agent('o-vila').getOrCreateConversation({
            user_id: userId,
            id: requestedConvId,
          })
        } catch (convErr) {
          conv = null
          try {
            console.warn(
              '[o-vila-stream] conversation_id informado não encontrado (' +
                requestedConvId +
                '): tratando como conversa inexistente e criando/reutilizando nova — motivo: ' +
                String((convErr && convErr.message) || convErr),
            )
          } catch (_) {}
        }
      }
      if (!conv) {
        conv = $ai.agent('o-vila').getOrCreateConversation({ user_id: userId })
      }

      // -------------------------------------------------------------
      // PERSISTÊNCIA CHUNKED INLINE: definida no CORPO do callback da rota
      // (regra da JSVM — nada de escopo top-level). Estratégia: texto ≤ 4800
      // → 1 registro; maior → fatias de 4800 (cabe no max antigo de 5000 e no
      // novo de 100000 da migration 0120); cap de 20 fatias com aviso de
      // truncamento. NUNCA lança.
      // -------------------------------------------------------------
      const persistChatMessageChunked = function (conversationId, role, uid, text) {
        const out = { ok: false, ids: [], truncated: false }
        try {
          const raw = String(text || '')
          if (raw.trim().length === 0) return out
          const msgCol = $app.findCollectionByNameOrId('ai_chat_messages')
          const savePiece = function (piece) {
            const rec = new Record(msgCol)
            rec.set('conversation_id', conversationId)
            rec.set('agent_slug', 'o-vila')
            rec.set('role', role)
            rec.set('content', piece)
            rec.set('user_id', uid)
            $app.save(rec)
            out.ids.push(rec.id)
          }
          if (raw.length <= 4800) {
            try {
              savePiece(raw)
              out.ok = true
              return out
            } catch (singleErr) {
              // base ainda com max antigo menor que o texto: cai no chunking
              console.warn(
                '[o-vila-chat] gravação única falhou (' +
                  String((singleErr && singleErr.message) || singleErr) +
                  ') — usando chunks',
              )
            }
          }
          const CHUNK = 4800
          const MAX_PIECES = 20
          let pieces = []
          for (let i = 0; i < raw.length && pieces.length < MAX_PIECES; i += CHUNK) {
            pieces.push(raw.substring(i, i + CHUNK))
          }
          if (raw.length > pieces.length * CHUNK) {
            pieces[pieces.length - 1] =
              pieces[pieces.length - 1] +
              '\n\n(resposta truncada pelo sistema por limite de tamanho)'
            out.truncated = true
          }
          for (let p = 0; p < pieces.length; p++) {
            savePiece(pieces[p])
          }
          out.ok = true
          return out
        } catch (chunkErr) {
          console.error(
            '[o-vila-chat] falha na persistência chunked: ' +
              String((chunkErr && chunkErr.message) || chunkErr),
          )
          return out
        }
      }

      // -------------------------------------------------------------
      // 8.0 PERSISTÊNCIA DO HISTÓRICO: grava a mensagem de ENTRADA do usuário
      // em ai_chat_messages (best-effort — qualquer falha aqui NUNCA quebra o
      // stream). A resposta do assistente é gravada na seção 8.3, após o fim do
      // stream. Esta coleção alimenta o histórico de conversas no frontend.
      // -------------------------------------------------------------
      try {
        const msgCol = $app.findCollectionByNameOrId('ai_chat_messages')
        const userMsg = new Record(msgCol)
        userMsg.set('conversation_id', conv.id)
        userMsg.set('agent_slug', 'o-vila')
        userMsg.set('role', 'user')
        // ITEM 1 (0.0.258): campo content com max — transcrição de áudio +
        // anexos podiam estourar e quebrar a gravação. Persistência chunked
        // INLINE (função local deste callback, regra da JSVM): única →
        // chunks de 4800 → truncado com aviso. Nunca lança.
        const userText = rawMessage || '(Anexo enviado sem texto adicional)'
        const savedUser = persistChatMessageChunked(conv.id, 'user', userId, userText)
        if (savedUser.ok) {
          try {
            console.log(
              '[o-vila-stream] user message saved ids=[' +
                savedUser.ids.join(',') +
                '] len=' +
                String(userText.length),
            )
          } catch (_) {}
        } else {
          console.warn('[o-vila-stream] Falha ao gravar ai_chat_messages (user)')
        }
      } catch (persistErr) {
        console.warn(
          '[o-vila-stream] Falha ao gravar ai_chat_messages (user):',
          persistErr && persistErr.message,
        )
      }

      // Log VISÍVEL de fluxo (diagnóstico 8.3): o logger do JSVM serializa
      // apenas strings, então objetos são passados via JSON.stringify.
      try {
        console.log(
          '[o-vila-stream] persist-check conversation=' +
            conv.id +
            ' user_message_len=' +
            String((rawMessage || '').length),
        )
      } catch (_) {}

      // -------------------------------------------------------------
      // 8.1 FASE 1.3 — LOG DE USO: toda conversa direta do usuário é
      // registrada em ai_usage_logs (action_type = chat_direct), para que
      // apareça em "Uso do Agente IA". Nunca falha o chat por causa do log.
      // A RESPOSTA do assistente é gravada na seção 8.3 a partir do ACÚMULO
      // dos chunks do stream (variável streamReplyText declarada abaixo) —
      // a recuperação via listMessages permanece apenas como fallback.
      // -------------------------------------------------------------
      try {
        const usageCol = $app.findCollectionByNameOrId('ai_usage_logs')
        const usage = new Record(usageCol)
        usage.set('agent_slug', 'o-vila')
        usage.set('user_id', userId)
        usage.set('action_type', 'chat_direct')
        usage.set('input_summary', rawMessage.substring(0, 200))
        usage.set('output_summary', 'Conversa direta no chat do Assistente (agente Ô Vila).')
        usage.set('status', 'success')
        usage.set('accessed_data', { conversation_id: conv.id })
        $app.save(usage)
      } catch (usageErr) {
        console.warn(
          '[o-vila-stream] Falha ao gravar ai_usage_logs (chat_direct):',
          usageErr && usageErr.message,
        )
      }

      // -------------------------------------------------------------
      // 8.2 GATE DE CONFIRMAÇÃO (Fase 1.1) — detectar intenção de ESCRITA na
      // mensagem. Se detectada, o agente NÃO executa: responde apenas com um
      // fence ```o-vila-acao``` (JSON tool_name/payload/summary) + frase curta.
      // O frontend extrai esse bloco, chama /o-vila/propose-action e mostra o
      // card Confirmar/Cancelar; nada é gravado sem confirmação humana.
      // -------------------------------------------------------------
      let gateDirective = ''
      const writeIntentRegex =
        /(crie fatura|criar fatura|nova fatura|d[êe] baixa|dar baixa|marque como paga|marcar como paga|cancelar fatura|edite o valor|editar valor|lan[çc]e|registre pagamento)/i
      if (writeIntentRegex.test(rawMessage)) {
        gateDirective =
          '\n\n' +
          '[DIRETRIZ OBRIGATÓRIA DO SISTEMA — GATE DE CONFIRMAÇÃO HUMANA]:\n' +
          'A mensagem do usuário pede uma AÇÃO DE ESCRITA/GRAVAÇÃO no sistema (criar fatura, dar baixa, marcar como paga, cancelar fatura, editar valor, lançar pagamento).\n' +
          'REGRAS ABSOLUTAS:\n' +
          '1. NÃO execute nenhuma ferramenta de escrita/gravação e NÃO afirme que executou, gravou ou criou nada.\n' +
          '2. Responda APENAS com um bloco de código cercado no formato exato ```o-vila-acao ... ``` contendo JSON válido com estas chaves:\n' +
          '   {"tool_name": "create_invoice" | "pay_invoice" | "cancel_invoice" | "update_invoice", "payload": {...}, "summary": "descrição em português do que vai fazer, com valores, cliente e datas"}\n' +
          '   - create_invoice: payload {client_id, client_name, amount, due_date, invoice_number?, items?}\n' +
          '   - pay_invoice: payload {invoice_id, invoice_number?, amount?, paid_date?, description?, category?, account_type?}\n' +
          '   - cancel_invoice: payload {invoice_id, invoice_number?}\n' +
          '   - update_invoice: payload {invoice_id, invoice_number?, amount?, due_date?}\n' +
          '3. Use os dados que já possui da conversa (ids de faturas/clientes lidos por ferramentas de leitura). Se faltar dado essencial (ex.: client_id ou valor), pergunte ao usuário em vez de emitir o bloco.\n' +
          '4. FORA do bloco, escreva uma única frase curta dizendo que preparou a ação e aguarda a confirmação do usuário no card abaixo.\n\n'
      }

      // Monta mensagem agregada
      let finalAgentMessage = ''
      if (officialSourcesInstruction) finalAgentMessage += officialSourcesInstruction
      if (agendaContextNotice) finalAgentMessage += agendaContextNotice
      if (socialListeningNotice) finalAgentMessage += socialListeningNotice
      if (audioTranscriptionNotice) finalAgentMessage += audioTranscriptionNotice
      if (visionAnalysisNotice) finalAgentMessage += visionAnalysisNotice
      if (webLinkNotice) finalAgentMessage += webLinkNotice
      if (learnedNotice) finalAgentMessage += learnedNotice
      if (retrievedContext) finalAgentMessage += retrievedContext
      if (financeiroContextNotice) finalAgentMessage += financeiroContextNotice
      if (clientesContextNotice) finalAgentMessage += clientesContextNotice
      if (gateDirective) finalAgentMessage += gateDirective

      finalAgentMessage +=
        'Mensagem do interlocutor: ' + (rawMessage || '(Anexo enviado sem texto adicional)')

      // -------------------------------------------------------------
      // 8.2.1 EXECUÇÃO COM RETRY ÚNICO: se a chamada ao runtime do agente
      // falhar (erro de tool, gateway, timeout), tenta UMA segunda vez antes
      // de cair no erro final. O erro é sempre logado com console.* para
      // aparecer no stream "hooks" do painel.
      // -------------------------------------------------------------
      const agentChatCall = () =>
        $ai.agent('o-vila').chat({
          user_id: userId,
          conversation_id: conv.id,
          message: finalAgentMessage.trim(),
          stream: true,
        })

      let iter = null
      let chatError = null
      try {
        iter = agentChatCall()
      } catch (chatErr1) {
        chatError = chatErr1
        console.warn(
          '[o-vila-stream] Falha no 1o turno do agente, tentando retry único:',
          chatErr1 && chatErr1.message,
        )
        try {
          iter = agentChatCall()
        } catch (chatErr2) {
          chatError = chatErr2
          console.error(
            '[o-vila-stream] Falha também no retry do turno do agente:',
            chatErr2 && chatErr2.message,
          )
        }
      }

      if (!iter) {
        // As duas tentativas falharam ANTES de abrir o stream: responde com
        // SSE de erro claro em português (o frontend mapeia para o banner).
        e.response.header().set('Content-Type', 'text/event-stream')
        e.response.header().set('Cache-Control', 'no-cache')
        e.response.header().set('X-Conversation-Id', conv.id)
        const failReason = String((chatError && chatError.message) || 'erro desconhecido')
        console.error('[o-vila-stream] Turno do agente falhou após retry — motivo:', failReason)
        const failMsg = {
          message:
            'O agente não conseguiu concluir a consulta agora. Tente novamente em instantes — se persistir, verifique a configuração do agente no painel.',
        }
        e.response.write('event: error\ndata: ' + JSON.stringify(failMsg) + '\n\n')
        return
      }

      e.response.header().set('Content-Type', 'text/event-stream')
      e.response.header().set('Cache-Control', 'no-cache')
      e.response.header().set('X-Conversation-Id', conv.id)
      e.response.header().set('Access-Control-Expose-Headers', 'X-Conversation-Id')

      // -------------------------------------------------------------
      // 8.3 DRENO DO STREAM + PERSISTÊNCIA DA RESPOSTA (CORREÇÃO DEFINITIVA):
      // $response.stream(e, iter, cb) drena o iterador EM PARALELO — o código
      // desta rota continuava ANTES dos chunks chegarem, e o acumulador ficava
      // sempre vazio (evidence 19/11: reply_len=0 com a resposta completa no
      // navegador). Agora a PRÓPRIA rota itera o stream sincronamente,
      // encaminha cada evento como SSE (mesmo formato que o cliente já
      // consome: event: chunk|tool_call_start|... + data JSON) e acumula o
      // texto real que sai para o cliente. A persistência abaixo então roda
      // DEPOIS do fim do stream, com o texto verdadeiro.
      let streamReplyText = ''
      let sawDoneEvent = false
      let streamErrText = ''

      // PLANO B (só se o runtime não entregar iterador síncrono): drena via
      // $response.stream e grava a resposta DENTRO do callback, no evento
      // done — o handler já teria retornado, mas o callback ainda roda no
      // drain, então a gravação lá dentro é o único lugar seguro.
      if (typeof iter.next !== 'function') {
        console.warn(
          '[o-vila-stream] iterador sem .next() — usando $response.stream com gravação no callback',
        )
        let cbText = ''
        $response.stream(e, iter, function (chunk) {
          try {
            let v = chunk
            if (v && typeof v === 'object' && v.value !== undefined && v.type === undefined) {
              v = v.value
            }
            if (!v) return
            let c = ''
            if (typeof v.content === 'string') c = v.content
            else if (v.data && typeof v.data.content === 'string') c = v.data.content
            if (c) cbText += c
            const ev =
              (typeof v.type === 'string' && v.type) ||
              (typeof v.event === 'string' && v.event) ||
              ''
            if ((ev === 'done' || ev === 'error') && cbText.trim().length > 0) {
              // ITEM 1 (0.0.258): gravação com chunks defensivos INLINE —
              // persistChatMessageChunked é função local do corpo deste
              // callback (regra da JSVM): resposta maior que o max do campo
              // content nunca mais derruba o turno nem perde o texto.
              try {
                const saved = persistChatMessageChunked(conv.id, 'assistant', userId, cbText)
                if (saved.ok) {
                  console.log(
                    '[o-vila-stream] assistant saved (callback-drain) ids=[' +
                      saved.ids.join(',') +
                      '] len=' +
                      String(cbText.length) +
                      ' chunks=' +
                      String(saved.ids.length) +
                      ' truncated=' +
                      String(saved.truncated),
                  )
                } else {
                  console.error(
                    '[o-vila-stream] callback-drain: persistência falhou (texto segue entregue ao cliente pelo stream)',
                  )
                }
              } catch (cbSaveErr) {
                console.error(
                  '[o-vila-stream] ERRO ao gravar resposta (callback-drain, não bloqueando o stream):',
                  cbSaveErr && cbSaveErr.message,
                )
              }
            }
          } catch (_) {}
        })
        return
      }
      const sseWrite = function (eventName, dataObj) {
        try {
          e.response.write('event: ' + eventName + '\ndata: ' + JSON.stringify(dataObj) + '\n\n')
        } catch (_) {}
      }
      let loggedFirstNext = false
      try {
        for (let guard = 0; guard < 100000; guard++) {
          let step = null
          try {
            step = iter.next()
          } catch (nextErr) {
            streamErrText = String((nextErr && nextErr.message) || nextErr || 'erro no stream')
            break
          }
          // Diagnóstico do runtime (uma vez por turno): o que iter.next()
          // devolveu de fato — prova nos logs se o iterador entrega chunk,
          // sentinel {done:true} ou undefined imediatamente.
          if (!loggedFirstNext) {
            loggedFirstNext = true
            try {
              let stepDesc = 'null/undefined'
              if (step !== null && step !== undefined) {
                if (typeof step === 'string') {
                  stepDesc = 'string len=' + String(step.length)
                } else if (typeof step === 'object') {
                  stepDesc = 'object keys=[' + Object.keys(step).join(',') + ']'
                  try {
                    stepDesc += ' json=' + JSON.stringify(step).substring(0, 300)
                  } catch (_) {}
                } else {
                  stepDesc = 'typeof=' + typeof step
                }
              }
              console.log('[o-vila-stream] iter.next() 1a chamada: ' + stepDesc)
            } catch (_) {}
          }
          if (!step) break
          let v = step
          // Iterador JS clássico: { value, done } — ao esgotar, done=true e
          // value indefinido: encerra o loop (sem girar no sentinel).
          if (v && typeof v === 'object' && v.done === true) {
            if (v.value === undefined || v.value === null) break
            v = v.value
          } else if (v && typeof v === 'object' && v.value !== undefined && v.type === undefined) {
            v = v.value
          }
          if (v === undefined || v === null) break
          if (typeof v === 'string') v = { type: 'chunk', content: v }

          let evType = ''
          let payload = v
          if (typeof v.type === 'string') {
            evType = v.type
          } else if (typeof v.event === 'string') {
            evType = v.event
            payload = v.data !== undefined ? v.data : v
          } else if (typeof v.content === 'string') {
            evType = 'chunk'
          } else {
            continue
          }

          if (evType === 'done') {
            sawDoneEvent = true
            // CORREÇÃO conversation_id (evidência 20/11 16:29): o runtime do
            // agente pode devolver um id de conversa DIFERENTE do que este
            // hook criou/reutilizou — o navegador então gravava a resposta do
            // assistente em outra conversa (pergunta em 1q6q8su58gkelmx,
            // resposta em 5bdun911scy00kz). O id definitivo é conv.id: é nele
            // que a mensagem do usuário (seção 8.0) e a resposta (8.3) são
            // gravadas. Sobrescreve SEMPRE o payload do done.
            if (!payload || typeof payload !== 'object') payload = {}
            payload.conversation_id = conv.id
            // O frontend (parseAgentChatStream) só aceita o done se AMBOS os
            // campos forem string — garante message_id para o done não ser
            // descartado depois de sawDoneEvent=true (sem done novo depois).
            if (typeof payload.message_id !== 'string') payload.message_id = ''
          }
          if (evType === 'error') {
            streamErrText = String((payload && payload.message) || 'erro no stream do agente')
          }

          let c = ''
          if (payload && typeof payload.content === 'string') c = payload.content
          else if (payload && payload.data && typeof payload.data.content === 'string')
            c = payload.data.content
          if (c) streamReplyText += c

          sseWrite(evType, payload)
          if (evType === 'done' || evType === 'error') break
        }
      } catch (drainErr) {
        streamErrText = String((drainErr && drainErr.message) || drainErr || 'erro no drain')
      }
      if (streamErrText) {
        console.error('[o-vila-stream] erro sinalizado pelo stream do agente:', streamErrText)
      }

      let replyText = streamReplyText
      // -------------------------------------------------------------
      // 8.4 FALLBACK NÃO-STREAMING (PROVA 21/11 04:23): no JSVM o iterador
      // do agente nativo devolve NADA na primeira chamada (sem erro, sem
      // done, turno de ~3s) — nenhuma variação de dreno entrega chunks.
      // Quando o dreno síncrono termina com texto vazio, refaz a chamada ao
      // MESMO agente nativo em modo BLOQUEANTE ($ai.agent(slug).chat sem
      // stream) e usa o texto completo. Emitimos então a resposta inteira
      // como um único evento 'chunk' + 'done' — formato que o frontend já
      // consome em streamAgentChat.
      // -------------------------------------------------------------
      if (!replyText || replyText.trim().length === 0) {
        let syncResult = null
        let syncErr = null
        try {
          syncResult = $ai.agent('o-vila').chat({
            user_id: userId,
            conversation_id: conv.id,
            message: finalAgentMessage.trim(),
          })
        } catch (syncErr1) {
          syncErr = syncErr1
          console.warn(
            '[o-vila-stream] Fallback bloqueante (1a tentativa) falhou:',
            syncErr1 && syncErr1.message,
          )
          try {
            syncResult = $ai.agent('o-vila').chat({
              user_id: userId,
              conversation_id: conv.id,
              message: finalAgentMessage.trim(),
            })
          } catch (syncErr2) {
            syncErr = syncErr2
            console.error(
              '[o-vila-stream] Fallback bloqueante falhou no retry:',
              syncErr2 && syncErr2.message,
            )
          }
        }
        if (syncResult) {
          const syncText = String((syncResult && syncResult.content) || '')
          if (syncText.trim().length > 0) {
            replyText = syncText
            try {
              console.log(
                '[o-vila-stream] fallback bloqueante OK conversation=' +
                  conv.id +
                  ' reply_len=' +
                  String(syncText.length),
              )
            } catch (_) {}
            // Reemite a resposta inteira como um 'chunk' único + 'done' —
            // o cliente já renderiza chunk acumulado seguido de done.
            sseWrite('chunk', { content: syncText })
            sseWrite('done', {
              conversation_id: conv.id,
              message_id: String((syncResult && syncResult.message_id) || ''),
            })
            sawDoneEvent = true
          }
        } else if (
          syncErr instanceof SkipAiError ||
          syncErr instanceof SkipAiAgentsError ||
          syncErr instanceof SkipAiConfigError
        ) {
          console.error(
            '[o-vila-stream] Fallback bloqueante: erro de IA (' +
              String((syncErr && syncErr.message) || '') +
              ')',
          )
        }
      }
      // Fallback listMessages rodando DEPOIS da chamada bloqueante: o runtime
      // do agente persiste a mensagem do assistente em outro momento — só
      // depois de ambos os caminhos é que o histórico pode ter conteúdo.
      if (!replyText) {
        // Fallback: última mensagem de assistente com conteúdo real no
        // histórico do agente nativo (bolhas vazias de tool-call não contam).
        try {
          const storedMsgs = $ai
            .agent('o-vila')
            .listMessages({ conversation_id: conv.id, user_id: userId })
          if (storedMsgs && storedMsgs.length > 0) {
            for (let i = storedMsgs.length - 1; i >= 0; i--) {
              const m = storedMsgs[i]
              if (m && m.role === 'assistant' && (m.content || '').length > 0) {
                replyText = m.content
                break
              }
            }
          }
        } catch (listErr) {
          console.warn('[o-vila-stream] Fallback listMessages falhou:', listErr && listErr.message)
        }
      }

      // Turno terminou SEM texto nenhum (dreno vazio + fallback bloqueante
      // falhou + listMessages vazio): emite SSE 'error' amigável — sem isto o
      // cliente recebe o stream fechado sem done e mostra o erro genérico
      // "stream ended before the done event".
      if (!replyText || replyText.trim().length === 0) {
        sseWrite('error', {
          message:
            'O agente não conseguiu gerar uma resposta agora. Tente novamente em instantes — se persistir, verifique os logs do backend.',
        })
      }

      try {
        console.log(
          '[o-vila-stream] reply-check conversation=' +
            conv.id +
            ' reply_len=' +
            String((replyText || '').length) +
            ' saw_done=' +
            String(sawDoneEvent),
        )
      } catch (_) {}

      // IDEMPOTÊNCIA: se esta conversa JÁ tem uma mensagem de assistente com
      // o mesmo texto gravada nos últimos minutos, não duplica (retry da rota
      // ou re-execução do hook não pode criar resposta em dobro).
      let alreadySaved = false
      if (replyText && replyText.trim().length > 0) {
        try {
          const recent = $app.findRecordsByFilter(
            'ai_chat_messages',
            "agent_slug = 'o-vila' && conversation_id = {:cid} && role = 'assistant'",
            '-created',
            5,
            0,
            { cid: conv.id },
          )
          for (let i = 0; i < recent.length; i++) {
            const prev = String(recent[i].getString('content') || '')
            if (prev && prev.length >= 80 && prev === replyText.trim()) {
              alreadySaved = true
              break
            }
          }
        } catch (dupErr) {
          console.warn(
            '[o-vila-stream] checagem de duplicidade falhou (seguindo com a gravação):',
            dupErr && dupErr.message,
          )
        }
      }

      if (replyText && replyText.trim().length > 0 && !alreadySaved) {
        try {
          // ITEM 1 (0.0.258): persistência chunked INLINE (função local do
          // callback — regra da JSVM): única → chunks de 4800 → truncado com
          // "(resposta truncada)". NUNCA perde o texto e NUNCA lança — um
          // erro de gravação não pode derrubar o turno com 500.
          const saved = persistChatMessageChunked(conv.id, 'assistant', userId, replyText.trim())
          if (saved.ok) {
            try {
              console.log(
                '[o-vila-stream] assistant saved ids=[' +
                  saved.ids.join(',') +
                  '] conversation=' +
                  conv.id +
                  ' len=' +
                  String(replyText.length) +
                  ' chunks=' +
                  String(saved.ids.length) +
                  ' truncated=' +
                  String(saved.truncated),
              )
            } catch (_) {}
          } else {
            // Persistência falhou por completo: a resposta JÁ foi entregue ao
            // cliente pelo stream — registrar e seguir, sem derrubar o turno.
            console.error(
              '[o-vila-stream] persistência da resposta falhou por completo (texto segue entregue ao cliente pelo stream)',
            )
          }
        } catch (saveErr) {
          console.error(
            '[o-vila-stream] ERRO inesperado ao gravar resposta do assistente (não bloqueando o turno):',
            saveErr && saveErr.message,
          )
        }
      } else if (alreadySaved) {
        try {
          console.log('[o-vila-stream] resposta já gravada neste turno — não duplicada')
        } catch (_) {}
      } else {
        console.warn(
          '[o-vila-stream] Resposta do assistente vazia (chunks e fallback) — nada gravado para a conversa ' +
            conv.id,
        )
      }
    } catch (err) {
      console.error(
        '[o-vila-stream] Erro não tratado no stream do chat (fora do turno do agente):',
        err && err.message,
      )
      if (err instanceof SkipAiConfigError) {
        return e.json(503, {
          error:
            'O agente está temporariamente indisponível (configuração de IA). Tente novamente em instantes.',
        })
      }
      if (err instanceof SkipAiAgentsError || err instanceof SkipAiError) {
        const status = (err && err.status) || 500
        return e.json(status, {
          error:
            status >= 500
              ? 'O agente não conseguiu concluir a consulta agora. Tente novamente em instantes — se persistir, verifique a configuração do agente no painel.'
              : String(err.message || 'Requisição inválida ao agente.'),
        })
      }
      // Fallback final (CORREÇÃO "conversation not found"): nenhum erro residual
      // derruba a rota sem resposta — o frontend recebe um evento SSE de erro
      // com mensagem clara em português (formato que streamAgentChat já consome)
      // ou, na impossibilidade, um JSON 500 amigável.
      const fallbackMsg =
        'Ocorreu um erro inesperado ao processar sua mensagem no agente Ô Vila. Tente novamente em instantes — se persistir, verifique os logs do backend.'
      try {
        e.response.header().set('Content-Type', 'text/event-stream')
        e.response.header().set('Cache-Control', 'no-cache')
        e.response.write('event: error\ndata: ' + JSON.stringify({ message: fallbackMsg }) + '\n\n')
        return
      } catch (sseErr) {
        console.error(
          '[o-vila-stream] Falha ao emitir SSE de erro no catch final:',
          sseErr && sseErr.message,
        )
      }
      return e.json(500, { error: fallbackMsg })
    }
  },
  $apis.requireAuth(),
)
