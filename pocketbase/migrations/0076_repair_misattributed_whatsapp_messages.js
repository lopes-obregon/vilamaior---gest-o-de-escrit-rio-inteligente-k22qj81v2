/// <reference path="../pb_data/types.d.ts" />

/**
 * Migration 0076: Reparar mensagens do WhatsApp associadas incorretamente a outro chat.
 *
 * Causa raiz identificada:
 * Na sincronização do histórico via Evolution API (whatsapp_sync.js), quando a API retornou
 * a listagem de mensagens gerais ou de chats, as mensagens recebidas gravavam o `cleanDigits`
 * do alvo do loop ou do cliente no momento da sincronização, sobrescrevendo o remoteJid real da mensagem
 * (ex: mensagens enviadas por Renan 556798707059 foram gravadas com phone='556798303102' /
 * client_id='5zcyj272k20p9ox').
 *
 * Correção:
 * 1. Para cada registro em `whatsapp_messages`, examina `meta.remote_jid` ou `meta.gateway_payload.key.remoteJid`.
 * 2. Se o remoteJid for de um contato real (@s.whatsapp.net) e não for grupo (@g.us) nem broadcast (@broadcast):
 *    - Extrai os dígitos reais do remoteJid (ex: 556798707059).
 *    - Se for diferente do campo `phone` atual da mensagem, atualiza `phone` para os dígitos reais.
 *    - Reavalia se o novo `phone` bate com algum cliente da coleção `users` (via DDD + número normalizado).
 *      Se bater, associa o `client_id` correto; se não bater, limpa o `client_id` indevido para não poluir outro chat.
 * 3. Se `meta.push_name` ou payload contiver o nome real (ex: "Renan"), atualiza `contact_name`.
 * 4. Remove ou desassocia mensagens de grupos (@g.us) e status broadcast que tenham caído em chats de clientes.
 */

migrate(
  (app) => {
    try {
      const msgCol = app.findCollectionByNameOrId('whatsapp_messages')
      const userCol = app.findCollectionByNameOrId('users')
      if (!msgCol || !userCol) return

      // Obter lista de usuários com telefone para mapeamento canônico
      const allUsers = app.findRecordsByFilter('users', 'phone != ""', '-created', 500, 0)
      const userList = []

      function normalizeBrPhone(raw) {
        if (!raw) return ''
        let d = String(raw).replace(/\D/g, '')
        if (!d) return ''
        if (d.startsWith('55') && d.length >= 12) {
          d = d.slice(2)
        }
        if (d.length === 11) return d
        if (d.length === 10) {
          return d.slice(0, 2) + '9' + d.slice(2)
        }
        return d
      }

      for (let i = 0; i < allUsers.length; i++) {
        const u = allUsers[i]
        const p = u.getString('phone') || ''
        const norm = normalizeBrPhone(p)
        const rawDigits = p.replace(/\D/g, '')
        userList.push({
          id: u.id,
          name: u.getString('name') || '',
          phone: p,
          canon: norm,
          rawDigits: rawDigits,
        })
      }

      function findMatchingClient(digits) {
        if (!digits) return null
        const norm = normalizeBrPhone(digits)
        const plain = String(digits).replace(/\D/g, '')

        for (let i = 0; i < userList.length; i++) {
          const u = userList[i]
          // Match canônico (mínimo DDD + número, ex: 10/11 dígitos)
          if (norm && u.canon && norm.length >= 10 && norm === u.canon) {
            return u
          }
          if (plain && u.rawDigits && plain === u.rawDigits) {
            return u
          }
          if (norm.length >= 10 && u.canon.length >= 10 && norm.slice(-10) === u.canon.slice(-10)) {
            return u
          }
        }
        return null
      }

      // Buscar mensagens cadastradas
      const allMsgs = app.findRecordsByFilter('whatsapp_messages', '', '-created', 2000, 0)
      let repairedCount = 0

      for (let i = 0; i < allMsgs.length; i++) {
        const msg = allMsgs[i]
        let changed = false

        let meta = null
        try {
          meta = msg.get('meta')
          if (typeof meta === 'string') {
            meta = JSON.parse(meta)
          }
        } catch (_) {
          meta = null
        }

        if (!meta) continue

        // Extrair o remoteJid real da mensagem
        let realJid = (meta.remote_jid || '').toString().trim()
        if (!realJid && meta.gateway_payload && meta.gateway_payload.key) {
          realJid = (meta.gateway_payload.key.remoteJid || '').toString().trim()
        }

        // 1. Mensagens de grupos ou transmissões não pertencem a chat individual
        if (
          realJid.includes('@g.us') ||
          realJid.includes('@broadcast') ||
          realJid.includes('status@broadcast')
        ) {
          // Se estava vinculada a um cliente específico, desvincula
          if (msg.getString('client_id')) {
            msg.set('client_id', '')
            msg.set('classification', 'desconhecido')
            changed = true
          }
          if (changed) {
            app.save(msg)
            repairedCount++
          }
          continue
        }

        // 2. Extrair os dígitos reais do remoteJid se presente
        if (realJid && realJid.includes('@s.whatsapp.net')) {
          const realDigits = realJid.replace(/@.*$/, '').replace(/\D/g, '')
          const currentPhone = (msg.getString('phone') || '').replace(/\D/g, '')

          // Se o telefone gravado divergir do remoteJid real (ex: phone era 556798303102 mas realJid era 556798707059)
          if (realDigits && realDigits.length >= 10 && realDigits !== currentPhone) {
            msg.set('phone', realDigits)
            changed = true

            // Reavaliar cliente correto
            const matchedUser = findMatchingClient(realDigits)
            const oldClientId = msg.getString('client_id')
            const newClientId = matchedUser ? matchedUser.id : ''

            if (oldClientId !== newClientId) {
              msg.set('client_id', newClientId)
              msg.set('classification', newClientId ? 'cliente_atual' : 'desconhecido')
            }

            // Atualizar contact_name se tiver push_name real ou nome do novo cliente
            const pushName =
              meta.push_name || (meta.gateway_payload && meta.gateway_payload.pushName)
            if (matchedUser && matchedUser.name) {
              msg.set('contact_name', matchedUser.name)
            } else if (pushName) {
              msg.set('contact_name', pushName)
            }
            changed = true
          } else {
            // Mesmo se o phone for igual, verificar se o client_id associado bate com este número
            const currentClientId = msg.getString('client_id')
            if (currentClientId) {
              const matchedUser = findMatchingClient(currentPhone)
              if (!matchedUser || matchedUser.id !== currentClientId) {
                // client_id estava incorretamente atribuído a outro cliente!
                msg.set('client_id', matchedUser ? matchedUser.id : '')
                msg.set('classification', matchedUser ? 'cliente_atual' : 'desconhecido')
                if (matchedUser) {
                  msg.set('contact_name', matchedUser.name)
                }
                changed = true
              }
            }
          }
        }

        if (changed) {
          try {
            app.save(msg)
            repairedCount++
          } catch (saveErr) {
            console.warn(
              '[0076_repair_whatsapp_messages] Falha ao salvar mensagem ' + msg.id + ':',
              saveErr,
            )
          }
        }
      }

      console.log(
        `[0076_repair_whatsapp_messages] Reparadas ${repairedCount} mensagens com telefone ou chat incorretos.`,
      )
    } catch (err) {
      console.warn('[0076_repair_whatsapp_messages] Erro durante migração:', err)
    }
  },
  (app) => {
    // Reversão não necessária (reparação de dados)
  },
)
