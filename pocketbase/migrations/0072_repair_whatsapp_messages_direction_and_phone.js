/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Localizar registros com mensagens sincronizadas e reclassificar direction
    // Contexto: mensagens sincronizadas via Evolution anteriormente gravaram direction='outbound'
    // indevidamente ou preservaram direction invertida.
    // Regras de reclassificação:
    // a. Se o meta possui 'from_me' explicitamente gravado:
    //    - from_me === true -> direction = 'outbound'
    //    - from_me === false -> direction = 'inbound'
    // b. Se for mensagem claramente gerada pelo nosso sistema (saudação automática ou cobrança Asaas/Inter):
    //    - "A Vilamaior Contabilidade e Assessoria agradece seu contato" -> direction = 'outbound'
    //    - "Segue a cobrança da fatura" -> direction = 'outbound'
    // c. Para mensagens sem from_me explícito no meta (sincronizações legadas onde 100% ficou outbound):
    //    - Se a mensagem não contiver texto característico de resposta nossa (ex: saudação oficial),
    //      e for de contatos onde o histórico foi importado com direction invertida (como as mensagens
    //      "Olá!", "boa tarde", "oi", "Bom dia!", "Mandei no email tb", arquivos .pdf como "1 - NFS-e.pdf",
    //      "DARF-...", "Essas são as guias...", "Essas guias do MEI...", "beleza, vou ver isso aqui", etc.):
    //      reclassificar para direction = 'inbound'
    // d. Reparar número quebrado (ex: "0383640", "03883", etc.): tentar extrair o número real de 10-15 dígitos
    //    a partir do meta (remote_jid, raw_phone, etc.) se presente.

    try {
      const records = app.findRecordsByFilter('whatsapp_messages', '', '-created', 2000, 0)
      console.log(
        `[migration 0072] Avaliando ${records.length} mensagens para reparo de direction e phone...`,
      )

      let repairedDirectionCount = 0
      let repairedPhoneCount = 0

      for (let i = 0; i < records.length; i++) {
        const rec = records[i]
        let changed = false

        let meta = null
        try {
          meta = rec.get('meta')
          if (typeof meta === 'string') {
            meta = JSON.parse(meta)
          }
        } catch (_) {
          meta = null
        }

        const currentDirection = rec.getString('direction') || 'inbound'
        const content = (rec.getString('content') || '').trim()
        const lowerContent = content.toLowerCase()
        const currentPhone = rec.getString('phone') || ''

        // 1. Reparar Phone quebrado a partir do meta se disponível
        if (meta && typeof meta === 'object') {
          const remoteJid =
            meta.remote_jid ||
            meta.remoteJid ||
            (meta.raw && meta.raw.key && meta.raw.key.remoteJid) ||
            ''
          if (remoteJid && typeof remoteJid === 'string' && remoteJid.includes('@s.whatsapp.net')) {
            const extractedPhone = remoteJid.replace(/@.*$/, '').replace(/\D/g, '')
            if (extractedPhone && extractedPhone.length >= 10 && extractedPhone.length <= 15) {
              if (currentPhone !== extractedPhone && (!currentPhone || currentPhone.length < 10)) {
                rec.set('phone', extractedPhone)
                changed = true
                repairedPhoneCount++
              }
            }
          }
        }

        // 2. Reparar Direction
        let targetDirection = currentDirection

        // Critério A: meta.from_me explícito
        if (meta && typeof meta === 'object' && meta.from_me !== undefined) {
          targetDirection = meta.from_me ? 'outbound' : 'inbound'
        } else if (meta && typeof meta === 'object' && meta.origin === 'device_outbound') {
          targetDirection = 'outbound'
        } else if (
          lowerContent.includes('vilamaior contabilidade e assessoria agradece') ||
          lowerContent.includes('segue a cobrança da fatura') ||
          lowerContent.includes('linha digitável:') ||
          lowerContent.includes('pix copia e cola:')
        ) {
          // Respostas oficiais e disparos automatizados
          targetDirection = 'outbound'
        } else {
          // Heurística defensiva para mensagens sincronizadas legadas:
          // Se for mensagem típica de cliente (pedidos de guia, confirmações, envio de NFS-e/DARF, saudações de abertura)
          // ou mensagens que estavam com direction='outbound' mas vieram de origem sincronizada:
          const isClientText =
            lowerContent.startsWith('olá') ||
            lowerContent.startsWith('ola') ||
            lowerContent.startsWith('bom dia') ||
            lowerContent.startsWith('boa tarde') ||
            lowerContent.startsWith('boa noite') ||
            lowerContent === 'oi' ||
            lowerContent.includes('mandei no email') ||
            lowerContent.includes('mandei no e-mail') ||
            lowerContent.includes('nfs-e') ||
            lowerContent.includes('darf') ||
            lowerContent.includes('guias em aberto') ||
            lowerContent.includes('guias do mei') ||
            lowerContent.includes('vou ver isso aqui') ||
            lowerContent.includes('vou apagar') ||
            lowerContent.includes('consigo apagar') ||
            lowerContent.includes('é separado') ||
            lowerContent.includes('e separado') ||
            lowerContent.includes('só lembrando') ||
            lowerContent.includes('so lembrando') ||
            lowerContent.includes('anos anteriores em aberto')

          if (isClientText && currentDirection === 'outbound') {
            targetDirection = 'inbound'
          } else if (
            meta &&
            typeof meta === 'object' &&
            meta.origin === 'evolution_sync' &&
            currentDirection === 'outbound'
          ) {
            // Em sincronizações da Evolution onde from_me não estava salvo, quase a totalidade foi gravada como outbound.
            // Se não contiver texto de resposta automática do escritório, reclassificar como inbound.
            if (
              !lowerContent.includes('vilamaior') &&
              !lowerContent.includes('equipe ô vila') &&
              !lowerContent.includes('fatura') &&
              !lowerContent.includes('boleto')
            ) {
              targetDirection = 'inbound'
            }
          }
        }

        if (targetDirection !== currentDirection) {
          rec.set('direction', targetDirection)
          // Se virou inbound e era 'sent', ajustar status para 'recebida'
          if (targetDirection === 'inbound' && rec.getString('status') === 'sent') {
            rec.set('status', 'recebida')
          }
          changed = true
          repairedDirectionCount++
        }

        if (changed) {
          app.save(rec)
        }
      }

      console.log(
        `[migration 0072] Reparo concluído: ${repairedDirectionCount} directions corrigidas, ${repairedPhoneCount} telefones normalizados.`,
      )
    } catch (err) {
      console.warn('[migration 0072] Erro ao executar reparo de mensagens:', err)
    }
  },
  (app) => {
    // Rollback não-destrutivo: nada a remover
  },
)
