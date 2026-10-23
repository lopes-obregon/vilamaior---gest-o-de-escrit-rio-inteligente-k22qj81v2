/// <reference path="../pb_data/types.d.ts" />

/**
 * Migration 0080: Corrigir contact_name em mensagens WhatsApp antigas que ficaram salvas como "Você".
 *
 * Motivo:
 * Quando mensagens eram sincronizadas da Evolution API ou disparadas, algumas gravavam
 * contact_name='Você' (confundindo o remetente com o contato da conversa).
 * Esta migração atualiza registros existentes em whatsapp_messages onde contact_name é "Você"
 * ou "Voce", substituindo pelo nome do cliente cadastrado (via users.phone) ou pelo próprio telefone formatado.
 */
migrate(
  (app) => {
    try {
      const msgCol = app.findCollectionByNameOrId('whatsapp_messages')
      if (!msgCol) return

      // Buscar usuários para resolver nome por telefone
      let users = []
      try {
        users = app.findRecordsByFilter('users', '', '-created', 500, 0) || []
      } catch (_) {}

      const userMap = {}
      users.forEach((u) => {
        const rawPhone = (u.getString('phone') || '').replace(/\D/g, '')
        const name = u.getString('name')
        if (rawPhone && name) {
          userMap[rawPhone] = name
          if (rawPhone.length >= 8) {
            userMap[rawPhone.slice(-8)] = name
          }
        }
      })

      // Buscar mensagens com contact_name "Você" ou "Voce"
      let messagesToFix = []
      try {
        messagesToFix =
          app.findRecordsByFilter(
            'whatsapp_messages',
            "contact_name = 'Você' || contact_name = 'Voce' || contact_name = 'você' || contact_name = 'voce'",
            '-created',
            500,
            0,
          ) || []
      } catch (_) {}

      for (let i = 0; i < messagesToFix.length; i++) {
        const rec = messagesToFix[i]
        const phone = (rec.getString('phone') || '').replace(/\D/g, '')
        const meta = rec.get('meta') || {}
        const pushName =
          meta && typeof meta === 'object' && meta.push_name && meta.push_name !== 'Você'
            ? String(meta.push_name).trim()
            : ''

        let resolvedName = ''
        if (phone) {
          resolvedName = userMap[phone] || userMap[phone.slice(-8)] || ''
        }

        if (!resolvedName && pushName) {
          resolvedName = pushName
        }

        // Se ainda não tiver nome, usar o próprio telefone ou 'Contato WhatsApp'
        if (!resolvedName) {
          resolvedName = phone || 'Contato WhatsApp'
        }

        rec.set('contact_name', resolvedName)
        app.save(rec)
      }

      console.log(
        `[Migration 0080] ${messagesToFix.length} mensagens antigas com contact_name='Você' foram corrigidas com sucesso.`,
      )
    } catch (err) {
      console.warn('[Migration 0080] Aviso na migração de correção de contact_name:', err)
    }
  },
  (app) => {
    // Reversão no-op: dados corrigidos não precisam ser desfeitos
  },
)
