/// <reference path="../pb_data/types.d.ts" />
// 0122 — P10.3: backfill idempotente de escritorio_id (D27/D30).
// Qualquer registro das coleções operacionais sem escritorio_id recebe o
// escritório ativo Ô Vila/Vilamaior (id 9vhts9eic1xrjjv confirmado na base).
// O duplicado inativo i33ad3lxmk19snz NUNCA é usado. Rodar 2x não altera nada.
// Regra permanente: nenhum filtro com aspas duplas — só aspas simples.

const ID_ESCRITORIO_ATIVO = '9vhts9eic1xrjjv'

const COLECOES = [
  'contracts',
  'invoices',
  'transactions',
  'documents',
  'tasks',
  'appointments',
  'users',
]

migrate(
  (app) => {
    let escritorio = null
    try {
      escritorio = app.findRecordById('escritorios', ID_ESCRITORIO_ATIVO)
    } catch (_) {
      escritorio = null
    }
    if (!escritorio) {
      console.warn(
        '[0122] Escritório ativo ' + ID_ESCRITORIO_ATIVO + ' não encontrado — nada feito',
      )
      return
    }
    const escId = escritorio.id

    for (const nome of COLECOES) {
      let col
      try {
        col = app.findCollectionByNameOrId(nome)
      } catch (_) {
        continue
      }
      if (!col.fields.getByName('escritorio_id')) continue // coleção sem o campo

      let total = 0
      let pageOffset = 0
      // Lotes de 200 para respeitar limites do JSVM e do servidor (429).
      while (true) {
        const vazios = app.findRecordsByFilter(
          nome,
          "escritorio_id = ''",
          '-created',
          200,
          pageOffset,
        )
        if (!vazios || vazios.length === 0) break
        for (const rec of vazios) {
          rec.set('escritorio_id', escId)
          app.save(rec)
          total++
        }
        if (vazios.length < 200) break
        pageOffset += 200
      }
      console.log('[0122] ' + nome + ': ' + total + ' registro(s) backfillado(s)')
    }
    console.log('[0122] OK')
  },
  (app) => {
    // Down: no-op — backfill de dados não é reversível sem perder o stamp correto.
  },
)
