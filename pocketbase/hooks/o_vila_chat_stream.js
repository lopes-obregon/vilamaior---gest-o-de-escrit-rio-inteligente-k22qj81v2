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
            // Tenta OpenAI compatible transcription endpoint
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
              // Tentativa alternativa com modelo fast / stt
              sttFailed = true
            }
          } catch (sttErr) {
            $app.logger().warn('Erro no gateway STT de áudio', 'error', sttErr.message)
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
            $app.logger().warn('Erro na visão multimodal do gateway', 'error', visionErr.message)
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
      // 3. DETECÇÃO DE LINKS E SITES (Extração de conteúdo web)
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
            // Limpeza básica de HTML: remover tags de script, style e tags html
            let cleanText = html
              .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
              .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
              .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
              .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, ' ')
              .replace(/<[^>]+>/g, ' ')
              .replace(/&nbsp;/g, ' ')
              .replace(/&amp;/g, '&')
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>')
              .replace(/&quot;/g, '"')
              .replace(/\s+/g, ' ')
              .trim()

            if (cleanText.length > 3500) {
              cleanText = cleanText.substring(0, 3500) + '...'
            }

            if (cleanText.length > 40) {
              webLinkNotice =
                '[CONTEÚDO EXTRAÍDO DA URL "' +
                targetUrl +
                '"]:\n' +
                cleanText +
                '\n\n(Instrução: Você acessou este site a pedido do gestor. Cite expressamente a fonte "' +
                targetUrl +
                '". Se o gestor desejar salvar este conteúdo ou se for relevante para a contabilidade do escritório, informe que o conteúdo foi analisado e que ele pode ser gravado na Base de Conhecimento.)\n\n'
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
          $app
            .logger()
            .warn(
              'Erro ao buscar link enviado no chat',
              'url',
              targetUrl,
              'error',
              fetchErr.message,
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
      // 4. DETECTAR INTENÇÃO EXPLÍCITA DE ENSINAR / GRAVAR CONHECIMENTO
      // -------------------------------------------------------------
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
          $app
            .logger()
            .error('Falha ao salvar conhecimento a partir do chat', 'error', saveErr.message)
        }
      }

      // -------------------------------------------------------------
      // 5. RETRIEVAL ATIVO DA KNOWLEDGE_BASE (e learning_sources)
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
              'category = "mei"',
              '-updated',
              4,
              0,
            )
          } catch (_) {}
        }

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
        $app
          .logger()
          .warn('Erro ao buscar knowledge_base para o Ô Vila', 'error', retrievalErr.message)
      }

      // -------------------------------------------------------------
      // 6. EXECUÇÃO DO AGENTE Ô VILA! EM STREAM
      // -------------------------------------------------------------
      const conv = $ai.agent('o-vila').getOrCreateConversation({
        user_id: userId,
        id: body.conversation_id || null,
      })

      // Monta mensagem agregada
      let finalAgentMessage = ''
      if (audioTranscriptionNotice) finalAgentMessage += audioTranscriptionNotice
      if (visionAnalysisNotice) finalAgentMessage += visionAnalysisNotice
      if (webLinkNotice) finalAgentMessage += webLinkNotice
      if (learnedNotice) finalAgentMessage += learnedNotice
      if (retrievedContext) finalAgentMessage += retrievedContext

      finalAgentMessage +=
        'Mensagem do interlocutor: ' + (rawMessage || '(Anexo enviado sem texto adicional)')

      const iter = $ai.agent('o-vila').chat({
        user_id: userId,
        conversation_id: conv.id,
        message: finalAgentMessage.trim(),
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
