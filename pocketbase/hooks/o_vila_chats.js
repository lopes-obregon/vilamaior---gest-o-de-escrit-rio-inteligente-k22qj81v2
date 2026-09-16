routerAdd(
  'GET',
  '/backend/v1/o-vila-chats',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('auth required')
    const limit = parseInt(e.requestInfo().query?.limit || '30', 10) || 30
    return e.json(200, $ai.agent('o-vila').listConversations({ user_id: userId, limit }))
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/o-vila-chats/{conversationId}/messages',
  (e) => {
    try {
      const userId = e.auth?.id
      if (!userId) return e.unauthorizedError('auth required')
      return e.json(
        200,
        $ai.agent('o-vila').listMessages({
          conversation_id: e.request.pathValue('conversationId'),
          user_id: userId,
        }),
      )
    } catch (err) {
      if (err instanceof SkipAiAgentsError) {
        const status = err.status || 500
        return e.json(status, { error: status >= 500 ? 'conversation lookup failed' : err.message })
      }
      return e.json(500, { error: 'conversation lookup failed' })
    }
  },
  $apis.requireAuth(),
)

/**
 * Endpoint para buscar conteúdo de URL e extrair texto para pré-preenchimento
 * da Base de Conhecimento ou consulta imediata
 */
routerAdd(
  'POST',
  '/backend/v1/o-vila/fetch-url',
  (e) => {
    try {
      const body = e.requestInfo().body || {}
      const targetUrl = (body.url || '').trim()
      if (!targetUrl) return e.badRequestError('URL é obrigatória')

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

      if (fetchRes.statusCode < 200 || fetchRes.statusCode >= 300) {
        return e.json(400, {
          success: false,
          error:
            'A página retornou status HTTP ' +
            fetchRes.statusCode +
            '. Páginas fechadas com login ou proteção anti-bot não podem ser lidas diretamente.',
        })
      }

      let rawHtml = fetchRes.raw || ''

      // Extrair título da página (<title>...</title>)
      let extractedTitle = ''
      const titleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
      if (titleMatch && titleMatch[1]) {
        extractedTitle = titleMatch[1].replace(/\s+/g, ' ').trim()
      }

      // Limpar HTML
      let cleanText = rawHtml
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

      if (cleanText.length > 5000) {
        cleanText = cleanText.substring(0, 5000) + '...'
      }

      if (cleanText.length < 30) {
        return e.json(400, {
          success: false,
          error:
            'Não foi possível extrair texto relevante da URL. O conteúdo pode ser gerado dinamicamente via JavaScript ou exigir autenticação.',
        })
      }

      // Sugerir categoria
      let detectedCategory = 'geral'
      const lower = (extractedTitle + ' ' + cleanText).toLowerCase()
      if (lower.includes('mei') || lower.includes('simei') || lower.includes('pgmei')) {
        detectedCategory = 'mei'
      } else if (
        lower.includes('rural') ||
        lower.includes('fazenda') ||
        lower.includes('itr') ||
        lower.includes('lcdpr')
      ) {
        detectedCategory = 'rural'
      } else if (
        lower.includes('transporte') ||
        lower.includes('cte') ||
        lower.includes('antt') ||
        lower.includes('frota')
      ) {
        detectedCategory = 'transporte'
      } else if (
        lower.includes('honorário') ||
        lower.includes('tributo') ||
        lower.includes('imposto')
      ) {
        detectedCategory = 'honorarios'
      }

      return e.json(200, {
        success: true,
        data: {
          title: extractedTitle || 'Conteúdo obtido via link',
          content: cleanText,
          category: detectedCategory,
          url: targetUrl,
        },
      })
    } catch (err) {
      $app.logger().warn('Erro ao processar fetch-url', 'error', err.message)
      return e.json(500, {
        success: false,
        error: 'Falha ao acessar o link: ' + err.message,
      })
    }
  },
  $apis.requireAuth(),
)

/**
 * Endpoint para Sincronizar Fontes de Aprendizado (learning_sources)
 * Busca conteúdo web de uma fonte ativa ou de todas as ativas
 */
routerAdd(
  'POST',
  '/backend/v1/o-vila/sync-sources',
  (e) => {
    try {
      const user = e.auth
      const role = user?.getString('role') || ''
      if (!['admin', 'contador'].includes(role)) {
        return e.forbiddenError('Apenas gestores podem sincronizar fontes de aprendizado')
      }

      const body = e.requestInfo().body || {}
      const sourceId = body.source_id

      let sourcesToSync = []
      if (sourceId) {
        try {
          const rec = $app.findRecordById('learning_sources', sourceId)
          sourcesToSync.push(rec)
        } catch (_) {
          return e.notFoundError('Fonte de aprendizado não encontrada')
        }
      } else {
        try {
          sourcesToSync = $app.findRecordsByFilter(
            'learning_sources',
            'is_active = true',
            '-created',
            10,
            0,
          )
        } catch (_) {}
      }

      if (sourcesToSync.length === 0) {
        return e.json(200, {
          success: true,
          message: 'Nenhuma fonte ativa para sincronizar.',
          synced: 0,
        })
      }

      let syncResults = []
      const kbCol = $app.findCollectionByNameOrId('knowledge_base')

      for (let i = 0; i < sourcesToSync.length; i++) {
        const srcRec = sourcesToSync[i]
        const srcUrl = srcRec.getString('url')
        const srcTitle = srcRec.getString('title')
        const srcType = srcRec.getString('type')
        const accessKey = srcRec.getString('access_key')

        let statusDesc = ''
        let isSuccess = false

        try {
          const headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) VilamaiorAssistant/1.0',
            Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
          }
          if (accessKey) {
            headers['Authorization'] = accessKey.startsWith('Bearer ')
              ? accessKey
              : 'Bearer ' + accessKey
          }

          const fetchRes = $http.send({
            url: srcUrl,
            method: 'GET',
            headers: headers,
            timeout: 15,
          })

          if (fetchRes.statusCode >= 200 && fetchRes.statusCode < 300) {
            let html = fetchRes.raw || ''
            let cleanText = html
              .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
              .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
              .replace(/<[^>]+>/g, ' ')
              .replace(/&nbsp;/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()

            if (cleanText.length > 4000) {
              cleanText = cleanText.substring(0, 4000) + '...'
            }

            if (cleanText.length > 50) {
              // Verifica se já existe um artigo da KB com essa source_url
              let existingKb = null
              try {
                existingKb = $app.findFirstRecordByData('knowledge_base', 'source_url', srcUrl)
              } catch (_) {}

              if (existingKb) {
                existingKb.set('title', 'Fonte [' + srcType.toUpperCase() + ']: ' + srcTitle)
                existingKb.set('content', cleanText)
                existingKb.set('tags', 'fonte_aprendizado,' + srcType)
                $app.save(existingKb)
              } else {
                const newKb = new Record(kbCol)
                newKb.set('title', 'Fonte [' + srcType.toUpperCase() + ']: ' + srcTitle)
                newKb.set('content', cleanText)
                newKb.set('category', 'geral')
                newKb.set('tags', 'fonte_aprendizado,' + srcType)
                newKb.set('source_url', srcUrl)
                $app.save(newKb)
              }

              isSuccess = true
              statusDesc =
                'Sincronizado com sucesso (' + cleanText.length + ' caracteres extraídos).'
            } else {
              statusDesc =
                'Pouco conteúdo público extraível. Se o curso exige login fechado, envie os materiais/PDFs manualmente.'
            }
          } else {
            statusDesc =
              'Falha ao acessar: HTTP ' +
              fetchRes.statusCode +
              '. Se a plataforma tiver login fechado, a leitura automática pode ser bloqueada.'
          }
        } catch (fetchErr) {
          statusDesc =
            'Erro de conexão: ' +
            fetchErr.message +
            '. Se a plataforma tiver login obrigatório, envie o material em texto/PDF.'
        }

        const nowStr = new Date().toISOString()
        srcRec.set('last_sync', nowStr)
        srcRec.set('last_status', statusDesc)
        $app.save(srcRec)

        syncResults.push({
          id: srcRec.id,
          title: srcTitle,
          success: isSuccess,
          status: statusDesc,
        })
      }

      return e.json(200, {
        success: true,
        message: 'Sincronização concluída.',
        results: syncResults,
      })
    } catch (err) {
      $app.logger().error('Erro ao sincronizar learning_sources', 'error', err.message)
      return e.json(500, {
        success: false,
        error: 'Erro no processo de sincronização: ' + err.message,
      })
    }
  },
  $apis.requireAuth(),
)
