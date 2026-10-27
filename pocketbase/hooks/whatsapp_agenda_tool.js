// pocketbase/hooks/whatsapp_agenda_tool.js
// Rota de backend para criação de compromisso / agendamento real solicitado pelo WhatsApp
// Rota: POST /backend/v1/whatsapp/agendar-reuniao
// Acessível com autenticação para chamadas da interface e operadores do sistema

routerAdd(
  'POST',
  '/backend/v1/whatsapp/agendar-reuniao',
  (e) => {
    try {
      const authUser = e.auth
      let body = {}
      try {
        body = e.requestInfo().body || {}
      } catch (_) {
        body = {}
      }

      const phone = (body.phone || body.telefone || '').toString().trim()
      const contactName = (body.nome || body.contact_name || '').toString().trim()
      const subject = (body.assunto || body.subject || 'Reunião de Alinhamento').toString().trim()
      const rawDate = (body.data || '').toString().trim()
      const rawTime = (body.horario || body.hora || '').toString().trim()
      let clientId = (body.client_id || '').toString().trim()
      let creatorId = authUser ? authUser.id : null

      if (!creatorId) {
        try {
          const admins = $app.findRecordsByFilter(
            'users',
            'role = "admin" || role = "contador"',
            '-created',
            1,
            0,
          )
          if (admins && admins.length > 0) creatorId = admins[0].id
        } catch (_) {}
      }

      if (!clientId && phone) {
        const cleanDigits = phone.replace(/\D/g, '')
        try {
          const matched = $app.findRecordsByFilter('users', 'phone ~ {:phone}', '-created', 1, 0, {
            phone: cleanDigits.slice(-8),
          })
          if (matched && matched.length > 0) clientId = matched[0].id
        } catch (_) {}
      }

      // Parser de data e horário
      let startIso = ''
      let endIso = ''
      const now = new Date()
      const lowerDate = (rawDate || '').toLowerCase()
      let targetDate = new Date()

      if (lowerDate.includes('amanhã') || lowerDate.includes('amanha')) {
        targetDate.setDate(targetDate.getDate() + 1)
      } else if (lowerDate.includes('hoje')) {
        // hoje
      } else if (rawDate) {
        const dmyMatch = rawDate.match(/(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?/)
        if (dmyMatch) {
          const day = parseInt(dmyMatch[1], 10)
          const month = parseInt(dmyMatch[2], 10) - 1
          const year = dmyMatch[3]
            ? dmyMatch[3].length === 2
              ? 2000 + parseInt(dmyMatch[3], 10)
              : parseInt(dmyMatch[3], 10)
            : now.getFullYear()
          targetDate = new Date(year, month, day)
        } else {
          const isoCandidate = new Date(rawDate)
          if (!isNaN(isoCandidate.getTime())) targetDate = isoCandidate
        }
      }

      let hour = 10
      let minute = 0
      const timeMatch = (rawTime || rawDate).match(/(\d{1,2})(?:[:hH](\d{2}))?/)
      if (timeMatch) {
        hour = parseInt(timeMatch[1], 10)
        minute = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0
      } else if (lowerDate.includes('manhã') || lowerDate.includes('manha')) {
        hour = 10
        minute = 0
      } else if (lowerDate.includes('tarde')) {
        hour = 15
        minute = 0
      }

      targetDate.setHours(hour, minute, 0, 0)
      startIso = targetDate.toISOString()
      const endDate = new Date(targetDate.getTime() + 60 * 60 * 1000)
      endIso = endDate.toISOString()

      const clientDisplayName = contactName || phone || 'Cliente WhatsApp'
      const title = `Reunião: ${clientDisplayName} - ${subject}`
      const description = `Agendamento automático via Agente WhatsApp ("Ô Vila").\nCliente/Contato: ${clientDisplayName}\nTelefone: ${phone}\nAssunto: ${subject}\nData/Horário solicitado: ${rawDate || 'A definir'} ${rawTime || ''}\nOrigem: WhatsApp / IA\nStatus: Aguardando confirmação da equipe.`

      const apptCol = $app.findCollectionByNameOrId('appointments')
      const rec = new Record(apptCol)
      rec.set('title', title.slice(0, 200))
      rec.set('description', description)
      rec.set('start_date', startIso)
      rec.set('end_date', endIso)
      if (clientId) rec.set('client_id', clientId)
      if (creatorId) rec.set('created_by', creatorId)
      rec.set('status', 'pendente')
      rec.set('pauta_origem', `WhatsApp (${phone || 'Chat'}) / IA`)
      rec.set('pauta_gerada_ia', true)
      $app.save(rec)

      return e.json(200, {
        success: true,
        appointment: {
          id: rec.id,
          title: title,
          start_date: startIso,
          end_date: endIso,
          status: 'pendente',
          client_id: clientId || null,
        },
        message: 'Compromisso gravado no banco de dados com sucesso.',
      })
    } catch (err) {
      console.error('[whatsapp_agenda_tool] Erro ao gravar compromisso:', err)
      return e.json(500, {
        success: false,
        error: (err && err.message) || String(err),
      })
    }
  },
  $apis.requireAuth(),
)
