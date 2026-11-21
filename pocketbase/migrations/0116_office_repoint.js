/// <reference path="../pb_data/types.d.ts" />
// 0116 — Repoint de escritorio_id + neutralização do escritório duplicado.
// Contexto: a migration 0115 (backfill da fundação multi-escritório) criou um
// segundo registro em `escritorios` ("Escritório Contábil & Financeiro",
// id i33ad3lxmk19snz) e carimbou esse id ERRADO em todas as coleções com o
// campo escritorio_id. O registro correto é o seed 0113 VILAMAIOR
// (id 9vhts9eic1xrjjv). Repontuar TODA referência do id errado → correto
// (inclusive usuários), e neutralizar o duplicado SEM apagar (status inativo).
// Idempotente: só toca em registros ainda apontando para o id errado; uma 2ª
// passada não altera nada. Regras de acesso e índices NÃO são tocados aqui.
migrate(
  (app) => {
    const ERRADO = 'i33ad3lxmk19snz'
    const CORRETO = '9vhts9eic1xrjjv'

    // Garante que o escritório correto existe nesta base (seed 0113 pode não
    // ter rodado numa cópia recém-provisionada) — senão cria o mínimo.
    try {
      app.findRecordById('escritorios', CORRETO)
    } catch (_) {
      const escCol = app.findCollectionByNameOrId('escritorios')
      const esc = new Record(escCol)
      esc.set('nome', 'VILAMAIOR CONTABILIDADE E ASSESSORIA LTDA')
      esc.set('doc_type', 'CNPJ')
      esc.set('status', 'ativo')
      esc.set('plano', 'profissional')
      esc.set('limite_usuarios', 10)
      app.save(esc)
      console.log('[0116] Escritório correto semeado (base sem o seed 0113)')
    }

    // Coleções que TÊM o campo escritorio_id (definido na 0114).
    const colecoes = [
      'contracts',
      'invoices',
      'transactions',
      'documents',
      'tasks',
      'appointments',
      'users',
    ]

    let total = 0
    for (const nome of colecoes) {
      let col
      try {
        col = app.findCollectionByNameOrId(nome)
      } catch (_) {
        console.warn('[0116] Coleção ' + nome + ' não existe — pulada')
        continue
      }
      if (!col.fields.getByName('escritorio_id')) continue // sem o campo, nada a fazer

      let n = 0
      try {
        // Filtro com aspas simples (filtros com aspas duplas falham no JSVM)
        const errados = app.findRecordsByFilter(
          nome,
          "escritorio_id = '" + ERRADO + "'",
          '-created',
          0,
          0,
        )
        for (const rec of errados) {
          rec.set('escritorio_id', CORRETO)
          app.save(rec)
          n++
        }
      } catch (e) {
        console.warn('[0116] Falha ao repoint em ' + nome + ': ' + e)
      }
      if (n > 0) console.log('[0116] ' + nome + ': ' + n + ' registro(s) repontuado(s)')
      total += n
    }

    // Vacinas: registros com escritorio_id vazio nessas coleções herdam o
    // escritório correto (2ª passada: nenhum registro vazio restante → no-op).
    // users vem por último (dono do escritório pode ficar vazio).
    for (const nome of colecoes) {
      try {
        const vazios = app.findRecordsByFilter(nome, "escritorio_id = ''", '-created', 0, 0)
        let n = 0
        for (const rec of vazios) {
          rec.set('escritorio_id', CORRETO)
          app.save(rec)
          n++
        }
        if (n > 0) console.log('[0116] ' + nome + ': ' + n + ' vazio(s) backfillado(s)')
      } catch (_) {}
    }

    // Neutralizar o duplicado SEM apagar: status inativo (idempotente — só
    // grava se ainda estiver ativo).
    try {
      const dup = app.findRecordById('escritorios', ERRADO)
      if (dup.getString('status') !== 'inativo') {
        dup.set('status', 'inativo')
        app.save(dup)
        console.log('[0116] Escritório duplicado i33ad3lxmk19snz → status inativo')
      }
    } catch (_) {
      console.log('[0116] Duplicado não encontrado (já tratado em outra base)')
    }

    console.log('[0116] OK — ' + total + ' registro(s) repontuado(s)')
  },
  (app) => {
    // Down: devolve as referências ao id errado e reativa o duplicado.
    // (Reversível só para o estado de antes da 0116; sem apagar dados.)
    const ERRADO = 'i33ad3lxmk19snz'
    const CORRETO = '9vhts9eic1xrjjv'
    const colecoes = [
      'contracts',
      'invoices',
      'transactions',
      'documents',
      'tasks',
      'appointments',
      'users',
    ]
    for (const nome of colecoes) {
      try {
        const regs = app.findRecordsByFilter(
          nome,
          "escritorio_id = '" + CORRETO + "'",
          '-created',
          0,
          0,
        )
        for (const rec of regs) {
          rec.set('escritorio_id', ERRADO)
          app.save(rec)
        }
      } catch (_) {}
    }
    try {
      const dup = app.findRecordById('escritorios', ERRADO)
      dup.set('status', 'ativo')
      app.save(dup)
    } catch (_) {}
  },
)
