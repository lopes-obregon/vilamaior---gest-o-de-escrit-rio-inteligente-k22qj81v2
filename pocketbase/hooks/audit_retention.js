// Retenção da trilha de auditoria (audit_logs)
// - Roda diariamente às 04:00 no fuso do escritório (America/Campo_Grande, UTC-4)
//   => '30 4 * * *' UTC == 00:30 local; escolhemos 08:00 UTC == 04:00 local.
// - Mantém 90 dias de histórico de atualizações ("update").
// - NÃO apaga: criações, exclusões, system_alert e nada com menos de 90 dias.
// - Nunca roda em tabela vazia; se não houver nada a apagar, sai sem custo.
// - Imutabilidade: audit_logs é updateRule null e o audit_logger bloqueia updates;
//   a exclusão aqui é feita via $app (nível sistema), único caminho de retenção.
//
// Idempotente: roda todos os dias; cada execução apaga no máximo 2.000 registros
// antigos (lote), então a primeira execução esvazia o backlog aos poucos sem
// travar o banco e as seguintes viram no-op.
//
// Varredura semanal de RUÍDO (cron 'audit_noise_weekly'): eventos "Tarefa alterada"
// sem mudança real (snapshot changes com old == new em todos os campos) são
// ARQUIVADOS em audit_logs_archive (backup em banco, migration 0103) e só então
// removidos de audit_logs, em lotes de 500 com teto de tempo por execução.
//
// NOTA: a JSVM do PocketBase executa callbacks em pool separado — funções
// declaradas no top-level NÃO são visíveis dentro de cronAdd(). Todo o helper
// fica INLINE dentro de cada callback.

cronAdd('audit_retention_daily', '0 8 * * *', () => {
  const RETENTION_DAYS = 90
  const BATCH = 2000
  let deleted = 0

  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000)
    .toISOString()
    .replace('T', ' ')

  try {
    for (let round = 0; round < 3; round++) {
      const old = $app.findRecordsByFilter(
        'audit_logs',
        "action = 'update' && created < {:cutoff}",
        'created',
        BATCH,
        0,
        { cutoff },
      )
      if (old.length === 0) break
      for (let i = 0; i < old.length; i++) {
        $app.delete(old[i])
        deleted++
      }
    }
  } catch (err) {
    console.log('[audit_retention] erro ao apagar registros antigos:', err?.message || err)
  }

  if (deleted > 0) {
    console.log(
      '[audit_retention] ' + deleted + ' registros de update com mais de 90 dias removidos',
    )
  }
})

cronAdd('audit_noise_weekly', '0 9 * * 1', () => {
  // Avalia se o snapshot de mudanças é uma "alteração nula" (nada mudou de fato).
  // Retorna true somente quando HÁ snapshot e TODOS os campos têm old === new.
  // Snapshots vazios/ilegíveis NÃO são considerados ruído (preservados).
  const isNullChange = (changesRaw) => {
    let changesObj = changesRaw
    if (typeof changesRaw === 'string') {
      try {
        changesObj = JSON.parse(changesRaw)
      } catch (_) {
        return false
      }
    }
    if (!changesObj || typeof changesObj !== 'object' || Object.keys(changesObj).length === 0) {
      return false
    }
    const norm = (v) => (v === null || v === undefined ? '' : String(v))
    for (const field in changesObj) {
      const pair = changesObj[field]
      if (!pair || typeof pair !== 'object') return false
      if (norm(pair.old) !== norm(pair.new)) return false
    }
    return true
  }

  const BATCH = 500
  const TIME_BUDGET_MS = 12000 // teto por execução; o resto vai na semana seguinte
  const startedAt = Date.now()
  let archived = 0
  let kept = 0

  try {
    const archiveCol = $app.findCollectionByNameOrId('audit_logs_archive')

    // Múltiplas rodadas dentro do teto de tempo; para quando nada mais é ruído.
    for (let round = 0; round < 40; round++) {
      if (Date.now() - startedAt > TIME_BUDGET_MS) break

      const candidates = $app.findRecordsByFilter(
        'audit_logs',
        "collection_name = 'tasks' && action = 'update'",
        '-created',
        BATCH,
        0,
      )
      if (candidates.length === 0) break

      let roundArchived = 0

      for (let i = 0; i < candidates.length; i++) {
        const log = candidates[i]
        if (!isNullChange(log.get('changes'))) {
          kept++
          continue
        }
        try {
          // Backup: copia integral para o arquivo antes de remover
          const copy = new Record(archiveCol)
          copy.set('original_id', log.id)
          copy.set('collection_name', log.getString('collection_name'))
          copy.set('record_id', log.getString('record_id'))
          copy.set('action', log.getString('action'))
          copy.set('actor_id', log.getString('actor_id'))
          copy.set('actor_name', log.getString('actor_name'))
          copy.set('origin', log.getString('origin'))
          copy.set('changes', log.get('changes'))
          copy.set('details', log.getString('details'))
          copy.set('original_created', log.getDateTime('created'))
          copy.set('purge_reason', 'alteracao_nula_tarefa')
          $app.save(copy)
          $app.delete(log)
          archived++
          roundArchived++
        } catch (rowErr) {
          console.log(
            '[audit_noise_weekly] erro ao arquivar log ' + log.id + ':',
            rowErr?.message || rowErr,
          )
        }
      }

      if (roundArchived === 0) break // só restaram mudanças reais => concluído
    }
  } catch (err) {
    console.log('[audit_noise_weekly] erro na varredura:', err?.message || err)
  }

  if (archived > 0 || kept > 0) {
    console.log(
      '[audit_noise_weekly] arquivados/removidos: ' +
        archived +
        ' | mantidos (mudança real): ' +
        kept,
    )
  }
})
