/// <reference path="../pb_data/types.d.ts" />

/**
 * Migration 0094: Deduplicação de compromissos duplicados na agenda (WhatsApp / IA)
 *
 * Contexto: A migration 0093 utilizava uma janela restrita de até 60 segundos entre criações,
 * o que deixou de fora múltiplos agendamentos duplicados gerados pelo agente WhatsApp
 * minutos apartados durante loops/repetições de mensagens de teste do mesmo cliente.
 *
 * Critérios desta migration:
 * 1. Origem WhatsApp / IA:
 *    - pauta_origem ou description indicando WhatsApp ou IA
 * 2. Agrupamento por:
 *    - Telefone do cliente extraído de pauta_origem ou description
 *    - Assunto normalizado (case-insensitive, sem acentos, sem prefixos "reunião:", pontuação limpa)
 *    - Horário Solicitado extraído de description:
 *      * "hoje às 09:00" e "2026-10-27 às 09:00" representam o MESMO horário/pedido (ambos referem-se às 09:00 da mesma data).
 *      * Normaliza para comparação ("09:00").
 * 3. Preservação:
 *    - Compromissos que não sejam de origem WhatsApp/IA (ex: agendamentos manuais) permanecem intactos.
 *    - Compromissos de clientes diferentes não colidem (ex: Cliente Teste 55999999999999 fica preservado).
 *    - Mantém o registro mais antigo de cada grupo (menor data de criação / created ASC).
 *    - Exclui os demais registros duplicados.
 * 4. Consistência relacional:
 *    - Se whatsapp_conversas.appointment_id apontar para algum ID excluído, redireciona para o ID mantido do grupo.
 * 5. Idempotência e segurança:
 *    - Em banco limpo ou sem duplicados, executa como no-op seguro sem falhas.
 *    - Loga detalhadamente todos os IDs mantidos e removidos.
 */
migrate(
  (app) => {
    console.log('[migration_0094] Iniciando deduplicação robusta de appointments WhatsApp...')

    let records = []
    try {
      records = app.findRecordsByFilter('appointments', '', 'created', 2000, 0)
    } catch (err) {
      console.warn('[migration_0094] Erro ao buscar appointments:', err)
      return
    }

    if (!records || records.length === 0) {
      console.log('[migration_0094] Nenhum compromisso encontrado. No-op.')
      return
    }

    console.log(`[migration_0094] Total de compromissos carregados para análise: ${records.length}`)

    function extractPhone(rec) {
      const pautaOrigem = (rec.getString('pauta_origem') || '').trim()
      const desc = (rec.getString('description') || '').trim()

      const matchOrigem = pautaOrigem.match(/WhatsApp\s*\((\d+)\)/i)
      if (matchOrigem && matchOrigem[1]) {
        return matchOrigem[1]
      }

      const matchDesc = desc.match(/Telefone:\s*(\d+)/i)
      if (matchDesc && matchDesc[1]) {
        return matchDesc[1]
      }

      const clientId = (rec.getString('client_id') || '').trim()
      if (clientId) {
        return `client:${clientId}`
      }

      return ''
    }

    function isWhatsAppOrigin(rec) {
      const pautaOrigem = (rec.getString('pauta_origem') || '').toLowerCase()
      const desc = (rec.getString('description') || '').toLowerCase()
      return (
        pautaOrigem.includes('whatsapp') ||
        pautaOrigem.includes('/ ia') ||
        desc.includes('whatsapp') ||
        desc.includes('agendamento via')
      )
    }

    function normalizeSubject(rec) {
      const desc = rec.getString('description') || ''
      const title = rec.getString('title') || ''

      // Tenta extrair primeiro do campo description "Assunto: ..."
      let subjectRaw = ''
      const matchDesc = desc.match(/Assunto:\s*([^\n\r]+)/i)
      if (matchDesc && matchDesc[1]) {
        subjectRaw = matchDesc[1]
      } else {
        subjectRaw = title
      }

      return subjectRaw
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/^reuni[aã]o:\s*/i, '')
        .replace(/^.*?\s*-\s*/, '') // remove prefixos como "renan obregon - "
        .replace(/[^a-z0-9]/g, '')
        .trim()
    }

    function extractRequestedTime(rec) {
      const desc = rec.getString('description') || ''
      // Horário Solicitado pode ser:
      // "hoje às 09:00" ou "2026-10-27 às 09:00" ou "amanhã às 14:30"
      const match = desc.match(/Hor[aá]rio\s+Solicitado:\s*([^\n\r]+)/i)
      if (match && match[1]) {
        const raw = match[1].toLowerCase().trim()
        // Extrai hora no formato HH:MM
        const timeMatch = raw.match(/(\d{1,2}:\d{2})/)
        if (timeMatch && timeMatch[1]) {
          const parts = timeMatch[1].split(':')
          const hh = parts[0].padStart(2, '0')
          const mm = parts[1]
          return `${hh}:${mm}`
        }
        return raw.replace(/[^a-z0-9]/g, '')
      }

      // Se não tiver "Horário Solicitado" na description, usa hora da start_date
      const start = rec.getString('start_date') || ''
      const startTimeMatch = start.match(/(\d{2}:\d{2})/)
      if (startTimeMatch && startTimeMatch[1]) {
        return startTimeMatch[1]
      }

      return ''
    }

    // Filtrar apenas registros de origem WhatsApp
    // e agrupar por (telefone + assunto normalizado + hora solicitada)
    const groups = {} // key -> Array of rec

    for (let i = 0; i < records.length; i++) {
      const rec = records[i]
      if (!isWhatsAppOrigin(rec)) {
        // Preservar compromissos sem origem WhatsApp
        continue
      }

      const phone = extractPhone(rec)
      if (!phone) {
        // Se for WhatsApp mas não tiver telefone identificável, não agrupa para segurança
        continue
      }

      const subject = normalizeSubject(rec)
      const requestedTime = extractRequestedTime(rec)

      // Chave única de agrupamento do pedido
      const groupKey = `${phone}__${subject}__${requestedTime}`

      if (!groups[groupKey]) {
        groups[groupKey] = []
      }
      groups[groupKey].push(rec)
    }

    const removedIds = []
    const keptMap = {} // idRemovido -> idMantido

    // Para cada grupo, ordenar por created ASC (o mais antigo é o primeiro)
    for (const [key, groupList] of Object.entries(groups)) {
      if (groupList.length <= 1) {
        continue
      }

      // Ordenar explicitamente por created ASC (garantia adicional)
      groupList.sort((a, b) => {
        const tA = new Date(a.getString('created')).getTime()
        const tB = new Date(b.getString('created')).getTime()
        return tA - tB
      })

      const keptRec = groupList[0]
      const keptId = keptRec.id
      console.log(
        `[migration_0094] Grupo duplicado detectado para chave [${key}]. Total: ${groupList.length}. MANTENDO ID=${keptId} (criado em ${keptRec.getString('created')})`,
      )

      for (let k = 1; k < groupList.length; k++) {
        const dupRec = groupList[k]
        removedIds.push({
          id: dupRec.id,
          keptId: keptId,
          title: dupRec.getString('title'),
          created: dupRec.getString('created'),
          phone: extractPhone(dupRec),
          groupKey: key,
        })
        keptMap[dupRec.id] = keptId
      }
    }

    console.log(`[migration_0094] Total de duplicados a remover: ${removedIds.length}`)

    let deletedCount = 0
    for (let d = 0; d < removedIds.length; d++) {
      const item = removedIds[d]
      try {
        const recToDelete = app.findRecordById('appointments', item.id)
        app.delete(recToDelete)
        deletedCount++
        console.log(
          `[migration_0094] Duplicado excluído com sucesso: ID=${item.id} | Mantido: ID=${item.keptId} | Criado=${item.created} | Telefone=${item.phone} | Título="${item.title}"`,
        )
      } catch (delErr) {
        console.warn(`[migration_0094] Erro ao excluir duplicado ID=${item.id}:`, delErr)
      }
    }

    // Atualizar referências em whatsapp_conversas
    try {
      const convsCol = app.findCollectionByNameOrId('whatsapp_conversas')
      if (convsCol) {
        for (const [badId, goodId] of Object.entries(keptMap)) {
          const convs = app.findRecordsByFilter(
            'whatsapp_conversas',
            `appointment_id = '${badId}'`,
            '',
            100,
            0,
          )
          for (let c = 0; c < convs.length; c++) {
            convs[c].set('appointment_id', goodId)
            app.save(convs[c])
            console.log(
              `[migration_0094] Atualizado whatsapp_conversas ${convs[c].id}: appointment_id ${badId} -> ${goodId}`,
            )
          }
        }
      }
    } catch (convErr) {
      console.warn('[migration_0094] Aviso ao atualizar whatsapp_conversas:', convErr)
    }

    console.log(
      `[migration_0094] Deduplicação robusta finalizada com sucesso. ${deletedCount} registros excluídos.`,
    )
  },
  (app) => {
    console.log('[migration_0094] Rollback chamado (no-op).')
  },
)
