routerAdd(
  'POST',
  '/backend/v1/google-calendar/sync',
  (e) => {
    try {
      const user = e.auth
      if (!user) return e.unauthorizedError('auth required')

      // Carregar configuração
      let configRec = null
      try {
        const configs = $app.findRecordsByFilter('google_calendar_config', '', '-created', 1, 0)
        if (configs && configs.length > 0) configRec = configs[0]
      } catch (_) {}

      if (!configRec || !configRec.getString('access_token')) {
        return e.badRequestError('Google Calendar não está conectado.')
      }

      let envClientId = $os.getenv('GOOGLE_CLIENT_ID') || ''
      let envClientSecret = $os.getenv('GOOGLE_CLIENT_SECRET') || ''
      let clientId = envClientId || configRec.getString('client_id')
      let clientSecret = envClientSecret || configRec.getString('client_secret')
      let accessToken = configRec.getString('access_token')
      const refreshToken = configRec.getString('refresh_token')
      const expiryDate = configRec.getString('expiry_date')
      const calendarId = configRec.getString('calendar_id') || 'primary'

      // Checar se token precisa de refresh
      if (expiryDate) {
        const expTime = new Date(expiryDate).getTime()
        if (Date.now() > expTime - 60000) {
          if (refreshToken && clientId && clientSecret) {
            try {
              const refreshRes = $http.send({
                url: 'https://oauth2.googleapis.com/token',
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body:
                  'client_id=' +
                  encodeURIComponent(clientId) +
                  '&client_secret=' +
                  encodeURIComponent(clientSecret) +
                  '&refresh_token=' +
                  encodeURIComponent(refreshToken) +
                  '&grant_type=refresh_token',
                timeout: 20,
              })

              if (refreshRes.statusCode >= 200 && refreshRes.statusCode < 300) {
                const rData = refreshRes.json || {}
                accessToken = rData.access_token
                const newExp = new Date(
                  Date.now() + (rData.expires_in || 3600) * 1000,
                ).toISOString()
                configRec.set('access_token', accessToken)
                configRec.set('expiry_date', newExp)
                configRec.set('status', 'conectado')
                configRec.set('last_error', '')
                $app.save(configRec)
              } else {
                configRec.set('status', 'expirado')
                configRec.set(
                  'last_error',
                  'Falha ao renovar token. Reconexão necessária: ' + refreshRes.raw,
                )
                $app.save(configRec)
                return e.json(401, {
                  error:
                    'Token do Google expirado e não foi possível renovar automaticamente. Por favor, reconecte.',
                })
              }
            } catch (rErr) {
              configRec.set('status', 'erro')
              configRec.set('last_error', rErr.message)
              $app.save(configRec)
              return e.json(500, { error: 'Erro ao renovar token: ' + rErr.message })
            }
          } else {
            configRec.set('status', 'expirado')
            configRec.set('last_error', 'Token expirado e refresh_token indisponível')
            $app.save(configRec)
            return e.json(401, {
              error: 'Sessão do Google expirada. Por favor, conecte novamente.',
            })
          }
        }
      }

      let pushedCount = 0
      let pulledCount = 0
      const errors = []

      // -------------------------------------------------------------
      // 1. OUTBOUND: Enviar appointments locais pendentes para o Google
      // -------------------------------------------------------------
      try {
        const localUnsynced = $app.findRecordsByFilter(
          'appointments',
          'google_event_id = "" && status != "cancelado"',
          '-created',
          25,
          0,
        )

        for (let i = 0; i < localUnsynced.length; i++) {
          const appt = localUnsynced[i]
          const title = appt.getString('title') || 'Compromisso Vilamaior'
          const description = appt.getString('description') || ''
          const startDate = appt.getString('start_date')
          const endDate = appt.getString('end_date')

          if (!startDate || !endDate) continue

          const eventBody = {
            summary: title,
            description:
              (description ? description + '\n\n' : '') +
              '— Compromisso sincronizado via Sistema Vilamaior Contabilidade',
            start: {
              dateTime: startDate.indexOf('T') !== -1 ? startDate : startDate + 'T09:00:00Z',
            },
            end: {
              dateTime: endDate.indexOf('T') !== -1 ? endDate : endDate + 'T10:00:00Z',
            },
          }

          const createRes = $http.send({
            url:
              'https://www.googleapis.com/calendar/v3/calendars/' +
              encodeURIComponent(calendarId) +
              '/events',
            method: 'POST',
            headers: {
              Authorization: 'Bearer ' + accessToken,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(eventBody),
            timeout: 20,
          })

          if (createRes.statusCode >= 200 && createRes.statusCode < 300) {
            const gEvent = createRes.json || {}
            appt.set('google_event_id', gEvent.id || '')
            appt.set('google_synced_at', new Date().toISOString())
            if (gEvent.htmlLink) {
              appt.set('google_html_link', gEvent.htmlLink)
            }
            $app.save(appt)
            pushedCount++
          } else {
            errors.push('Falha ao enviar evento "' + title + '": ' + createRes.raw)
          }
        }
      } catch (outErr) {
        $app.logger().warn('Erro no outbound Google Calendar sync', 'error', outErr.message)
        errors.push('Outbound: ' + outErr.message)
      }

      // -------------------------------------------------------------
      // 2. INBOUND: Puxar eventos recentes e futuros do Google Calendar
      // -------------------------------------------------------------
      try {
        const timeMin = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
        const timeMax = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()

        const listUrl =
          'https://www.googleapis.com/calendar/v3/calendars/' +
          encodeURIComponent(calendarId) +
          '/events?' +
          'timeMin=' +
          encodeURIComponent(timeMin) +
          '&timeMax=' +
          encodeURIComponent(timeMax) +
          '&singleEvents=true&orderBy=startTime&maxResults=100'

        const listRes = $http.send({
          url: listUrl,
          method: 'GET',
          headers: {
            Authorization: 'Bearer ' + accessToken,
          },
          timeout: 25,
        })

        if (listRes.statusCode >= 200 && listRes.statusCode < 300) {
          const listData = listRes.json || {}
          const items = listData.items || []
          const apptCol = $app.findCollectionByNameOrId('appointments')

          for (let j = 0; j < items.length; j++) {
            const ev = items[j]
            const gId = ev.id
            if (!gId || ev.status === 'cancelled') {
              // Se evento foi cancelado no Google, atualizar local se existir
              if (gId) {
                try {
                  const existingList = $app.findRecordsByFilter(
                    'appointments',
                    'google_event_id = "' + gId + '"',
                    '',
                    1,
                    0,
                  )
                  if (existingList && existingList.length > 0) {
                    const localRec = existingList[0]
                    if (localRec.getString('status') !== 'cancelado') {
                      localRec.set('status', 'cancelado')
                      $app.save(localRec)
                    }
                  }
                } catch (_) {}
              }
              continue
            }

            // Início e fim
            let startIso = ''
            let endIso = ''
            if (ev.start?.dateTime) {
              startIso = new Date(ev.start.dateTime).toISOString()
            } else if (ev.start?.date) {
              startIso = new Date(ev.start.date + 'T08:00:00Z').toISOString()
            }

            if (ev.end?.dateTime) {
              endIso = new Date(ev.end.dateTime).toISOString()
            } else if (ev.end?.date) {
              endIso = new Date(ev.end.date + 'T18:00:00Z').toISOString()
            }

            if (!startIso) startIso = new Date().toISOString()
            if (!endIso) endIso = new Date(Date.now() + 3600000).toISOString()

            const summary = ev.summary || '(Sem título - Google)'
            const desc = ev.description || ''
            const htmlLink = ev.htmlLink || ''

            // Verificar se já existe localmente
            let existingRecord = null
            try {
              const matches = $app.findRecordsByFilter(
                'appointments',
                'google_event_id = "' + gId + '"',
                '',
                1,
                0,
              )
              if (matches && matches.length > 0) {
                existingRecord = matches[0]
              }
            } catch (_) {}

            if (existingRecord) {
              // Atualiza dados caso tenham mudado no Google
              let updated = false
              if (existingRecord.getString('title') !== summary) {
                existingRecord.set('title', summary)
                updated = true
              }
              if (existingRecord.getString('start_date') !== startIso) {
                existingRecord.set('start_date', startIso)
                updated = true
              }
              if (existingRecord.getString('end_date') !== endIso) {
                existingRecord.set('end_date', endIso)
                updated = true
              }
              if (htmlLink && existingRecord.getString('google_html_link') !== htmlLink) {
                existingRecord.set('google_html_link', htmlLink)
                updated = true
              }
              existingRecord.set('google_synced_at', new Date().toISOString())
              if (updated) {
                $app.save(existingRecord)
                pulledCount++
              }
            } else {
              // Criar novo appointment importado do Google
              const newAppt = new Record(apptCol)
              newAppt.set('title', summary)
              newAppt.set('description', desc)
              newAppt.set('start_date', startIso)
              newAppt.set('end_date', endIso)
              newAppt.set('status', 'agendado')
              newAppt.set('google_event_id', gId)
              newAppt.set('google_synced_at', new Date().toISOString())
              if (htmlLink) {
                newAppt.set('google_html_link', htmlLink)
              }
              if (user.id) {
                newAppt.set('created_by', user.id)
              }
              $app.save(newAppt)
              pulledCount++
            }
          }
        } else {
          errors.push('Inbound Google Events status ' + listRes.statusCode + ': ' + listRes.raw)
        }
      } catch (inErr) {
        $app.logger().warn('Erro no inbound Google Calendar sync', 'error', inErr.message)
        errors.push('Inbound: ' + inErr.message)
      }

      // Atualizar status e último sync da config
      const nowIso = new Date().toISOString()
      configRec.set('last_sync', nowIso)
      if (errors.length > 0) {
        configRec.set('last_error', errors.join('; '))
      } else {
        configRec.set('last_error', '')
        configRec.set('status', 'conectado')
      }
      $app.save(configRec)

      // Salvar registro de auditoria
      try {
        const logsCol = $app.findCollectionByNameOrId('google_calendar_sync_logs')
        const logRec = new Record(logsCol)
        logRec.set('direction', 'bidirectional')
        logRec.set('status', errors.length > 0 ? 'aviso' : 'sucesso')
        logRec.set('events_pushed', pushedCount)
        logRec.set('events_pulled', pulledCount)
        logRec.set(
          'details',
          'Sincronização manual concluída: ' +
            pushedCount +
            ' enviados para o Google, ' +
            pulledCount +
            ' importados/atualizados do Google.',
        )
        if (errors.length > 0) {
          logRec.set('error_message', errors.join(' | '))
        }
        $app.save(logRec)
      } catch (_) {}

      return e.json(200, {
        success: true,
        events_pushed: pushedCount,
        events_pulled: pulledCount,
        last_sync: nowIso,
        errors: errors,
        message:
          'Sincronização concluída: ' +
          pushedCount +
          ' enviados ao Google, ' +
          pulledCount +
          ' recebidos/atualizados do Google.',
      })
    } catch (err) {
      $app.logger().error('Erro geral na rota de sync Google Calendar', 'error', err.message)
      return e.json(500, { error: err.message || 'Falha ao sincronizar' })
    }
  },
  $apis.requireAuth(),
)
