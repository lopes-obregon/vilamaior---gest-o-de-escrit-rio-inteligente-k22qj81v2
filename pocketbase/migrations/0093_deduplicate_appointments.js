/// <reference path="../pb_data/types.d.ts" />

/**
 * Migration 0093: Deduplicação de compromissos duplicados na agenda (appointments)
 *
 * Contexto: o bug das confirmações gêmeas e loops de retentativa do agente WhatsApp
 * criou agendamentos duplicados com timestamps quase idênticos (ms ou segundos de diferença),
 * mesmo cliente/telefone, mesmo assunto e mesmo horário agendado.
 *
 * Regras da migration:
 * 1. Agrupa compromissos por:
 *    - cliente / telefone de contato
 *    - data de início (start_date)
 *    - assunto/título normalizado
 * 2. Em especial com origem WhatsApp / IA (pauta_origem ou description indicando WhatsApp).
 * 3. Identifica pares/grupos criados com intervalo de até 60 segundos entre si (janela de retentativa/gêmeos).
 * 4. Mantém o registro mais antigo de cada grupo (menor data de criação / created) e remove os demais duplicados.
 * 5. Se houver vínculos na tabela whatsapp_conversas (appointment_id), atualiza para o ID mantido caso apontasse para um ID excluído.
 * 6. É 100% idempotente: no-op em banco limpo ou se já não existirem duplicados.
 * 7. Loga detalhadamente no console para auditoria quais IDs foram removidos e quais foram mantidos.
 */
migrate(
  (app) => {
    console.log('[migration_0093] Iniciando processo de deduplicação de appointments...')

    // Buscar todos os compromissos ordenados por created ASC
    let records = []
    try {
      records = app.findRecordsByFilter('appointments', '', 'created', 1000, 0)
    } catch (fetchErr) {
      console.warn('[migration_0093] Erro ao buscar appointments:', fetchErr)
      return
    }

    if (!records || records.length === 0) {
      console.log('[migration_0093] Nenhum compromisso encontrado na base. Finalizado como no-op.')
      return
    }

    console.log(`[migration_0093] Total de compromissos avaliados: ${records.length}`)

    // Funções auxiliares para extração de identificadores de grupo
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

    function normalizeTitle(raw) {
      return (raw || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/^reuni[aã]o:\s*/i, '')
        .replace(/^.*?\s*-\s*/, '') // remove prefixos como "renan obregon - "
        .replace(/[^a-z0-9]/g, '')
        .trim()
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

    const removedIds = []
    const keptMap = {} // idRemovido -> idMantido
    const alreadyHandledAsDuplicate = new Set()

    for (let i = 0; i < records.length; i++) {
      const cur = records[i]
      if (alreadyHandledAsDuplicate.has(cur.id)) continue

      const curPhone = extractPhone(cur)
      const curTitleNorm = normalizeTitle(cur.getString('title'))
      const curStart = (cur.getString('start_date') || '').trim()
      const curCreated = new Date(cur.getString('created')).getTime()
      const curIsWa = isWhatsAppOrigin(cur)

      // Se não for WhatsApp/IA e não tiver telefone/cliente claro, não deduplica para segurança máxima
      if (!curIsWa && !curPhone) {
        continue
      }

      // Procurar duplicados criados subsequentemente dentro da janela de até 60 segundos
      for (let j = i + 1; j < records.length; j++) {
        const next = records[j]
        if (alreadyHandledAsDuplicate.has(next.id)) continue

        const nextPhone = extractPhone(next)
        const nextTitleNorm = normalizeTitle(next.getString('title'))
        const nextStart = (next.getString('start_date') || '').trim()
        const nextCreated = new Date(next.getString('created')).getTime()
        const nextIsWa = isWhatsAppOrigin(next)

        // Verificação 1: Mesmo cliente/telefone
        const sameClient =
          curPhone &&
          nextPhone &&
          (curPhone === nextPhone || curPhone.slice(-8) === nextPhone.slice(-8))

        // Verificação 2: Mesmo horário de início do compromisso (start_date)
        const sameStart = curStart && nextStart && curStart === nextStart

        // Verificação 3: Mesmo assunto/título normalizado
        const sameSubject =
          curTitleNorm &&
          nextTitleNorm &&
          (curTitleNorm === nextTitleNorm ||
            curTitleNorm.includes(nextTitleNorm) ||
            nextTitleNorm.includes(curTitleNorm))

        // Verificação 4: Ambos de origem WhatsApp/IA
        const bothWa = curIsWa && nextIsWa

        // Verificação 5: Criados em janela de até 60 segundos (60000 ms) entre si
        const timeDiffMs = Math.abs(nextCreated - curCreated)
        const within60s = !isNaN(timeDiffMs) && timeDiffMs <= 60000

        if (sameClient && sameStart && sameSubject && bothWa && within60s) {
          // Identificado duplicado!
          // cur é mais antigo (ou idêntico), portanto cur é mantido e next é marcado para exclusão
          alreadyHandledAsDuplicate.add(next.id)
          removedIds.push({
            id: next.id,
            keptId: cur.id,
            title: next.getString('title'),
            startDate: nextStart,
            created: next.getString('created'),
            keptCreated: cur.getString('created'),
            diffMs: timeDiffMs,
          })
          keptMap[next.id] = cur.id
        }
      }
    }

    console.log(
      `[migration_0093] Total de compromissos duplicados identificados para remoção: ${removedIds.length}`,
    )

    // Executar a exclusão dos registros identificados
    let deletedCount = 0
    for (let k = 0; k < removedIds.length; k++) {
      const item = removedIds[k]
      try {
        const recToDelete = app.findRecordById('appointments', item.id)
        app.delete(recToDelete)
        deletedCount++
        console.log(
          `[migration_0093] Compromisso duplicado removido com sucesso: ID=${item.id} | Mantido: ID=${item.keptId} | Título="${item.title}" | Diferença=${item.diffMs}ms | Criado=${item.created}`,
        )
      } catch (delErr) {
        console.warn(
          `[migration_0093] Falha ao excluir compromisso duplicado ID=${item.id}:`,
          delErr,
        )
      }
    }

    // Se houver conversas do WhatsApp apontando para o appointment excluído, redirecionar para o ID mantido
    try {
      const convsCol = app.findCollectionByNameOrId('whatsapp_conversas')
      if (convsCol) {
        for (const [badId, goodId] of Object.entries(keptMap)) {
          const convs = app.findRecordsByFilter(
            'whatsapp_conversas',
            `appointment_id = '${badId}'`,
            '',
            50,
            0,
          )
          for (let c = 0; c < convs.length; c++) {
            convs[c].set('appointment_id', goodId)
            app.save(convs[c])
            console.log(
              `[migration_0093] Atualizado appointment_id na conversa ${convs[c].id}: ${badId} -> ${goodId}`,
            )
          }
        }
      }
    } catch (convErr) {
      console.warn(
        '[migration_0093] Aviso ao atualizar referências em whatsapp_conversas:',
        convErr,
      )
    }

    console.log(
      `[migration_0093] Deduplicação concluída! ${deletedCount} compromissos duplicados excluídos com sucesso.`,
    )
  },
  (app) => {
    // No-op rollback: registros duplicados excluídos não são restaurados
    console.log('[migration_0093] Rollback chamado (no-op).')
  },
)
