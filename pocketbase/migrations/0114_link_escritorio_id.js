/// <reference path="../pb_data/types.d.ts" />
// 0114 — Fase 1 do documento multi-escritório: "ligar todos os dados" ao escritório.
// 1) Campo `escritorio_id` (relation → escritorios) em 6 coleções operacionais
//    (contracts, invoices, transactions, documents, tasks, appointments) + em `users`
//    (necessário: as regras comparam @request.auth.escritorio_id — sem o campo em
//    users, o validador rejeita a regra e o hook office_stamp não tem de onde ler).
// 2) Regras de acesso POR COLEÇÃO (correção do erro de validação anterior):
//    transactions NÃO tem client_id — nela as regras staff/client são só por
//    escritorio_id; nas demais o portal do cliente continua via client_id.
// 3) Backfill idempotente: registros com escritorio_id vazio (inclusive usuários)
//    recebem o escritório semeado Ô Vila/Vilamaior. Rodar 2x não altera nada.
// 4) Coleção frontend_errors (level, message, stack, url, user_agent, user_id):
//    create para autenticados; list/view/update/delete só admin/desenvolvedor.
// Campos sempre em formato aceito pelo validador: literais { name, type } em
// new Collection e RelationField em fields.add (padrão provado pela 0113).
// Regra permanente: nenhum filtro com aspas duplas — só aspas simples.
migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('users')
    const escCol = app.findCollectionByNameOrId('escritorios')

    // ----- Escritório-alvo do backfill: o seed Ô Vila/Vilamaior (0113) -----
    // findRecordById ignora as regras de API — findFirstRecordByFilter falhou
    // silenciosamente aqui (nenhum resultado, sem exceção) e criaria duplicata.
    const idFixo = '9vhts9eic1xrjjv' // seed Ô Vila/Vilamaior confirmado na base
    let escritorio = null
    try {
      escritorio = app.findRecordById('escritorios', idFixo)
    } catch (_) {
      escritorio = null
    }
    if (!escritorio) {
      // Base recém-provisionada sem o seed 0113: semeia o mínimo para o backfill.
      escritorio = new Record(escCol)
      escritorio.set('nome', 'VILAMAIOR CONTABILIDADE E ASSESSORIA LTDA')
      escritorio.set('doc_type', 'CNPJ')
      escritorio.set('status', 'ativo')
      escritorio.set('plano', 'profissional')
      escritorio.set('limite_usuarios', 10)
      try {
        const dono = app.findFirstRecordByFilter('users', "role = 'admin'")
        if (dono) escritorio.set('dono_usuario_id', dono.id)
      } catch (_) {}
      app.save(escritorio)
      console.log('[0114] Escritório semeado (base sem o seed 0113)')
    }
    const escritorioId = escritorio.id
    console.log('[0114] Backfill de escritorio_id → ' + escritorioId)

    // ----- Coleção frontend_errors (diagnóstico de crashes do navegador) -----
    let feCol
    try {
      feCol = app.findCollectionByNameOrId('frontend_errors')
    } catch (_) {
      feCol = new Collection({
        name: 'frontend_errors',
        type: 'base',
        listRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor')",
        viewRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor')",
        createRule: "@request.auth.id != ''",
        updateRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor')",
        deleteRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor')",
        fields: [
          { name: 'level', type: 'text' },
          { name: 'kind', type: 'text' },
          { name: 'message', type: 'text' },
          { name: 'stack', type: 'text' },
          { name: 'url', type: 'text' },
          { name: 'user_agent', type: 'text' },
          {
            name: 'user_id',
            type: 'relation',
            collectionId: usersCol.id,
            maxSelect: 1,
            required: false,
            cascadeDelete: false,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_frontend_errors_created ON frontend_errors (created DESC)'],
      })
      app.save(feCol)
      console.log('[0114] Coleção frontend_errors criada')
    }

    // ----- Campo escritorio_id em users (base das regras @request.auth.escritorio_id) -----
    if (!usersCol.fields.getByName('escritorio_id')) {
      usersCol.fields.add(
        new RelationField({
          name: 'escritorio_id',
          collectionId: escCol.id,
          maxSelect: 1,
          required: false,
          cascadeDelete: false,
        }),
      )
      app.save(usersCol)
    }

    // ----- Coleções operacionais ligadas ao escritório -----
    // (clients não existe como coleção: clientes são registros de `users` com
    // role='client'. whatsapp_messages/ai_* nascem de hooks do servidor e
    // permanecem globais por enquanto.)
    const papelAdmin = "(@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor')"
    const staffPorEscritorio =
      "@request.auth.role != 'client' && @request.auth.escritorio_id != '' && escritorio_id = @request.auth.escritorio_id"

    // Coleções COM client_id: portal do cliente continua vendo só o que é dele.
    const regraComCliente =
      "@request.auth.id != '' && (" +
      papelAdmin +
      ' || ' +
      staffPorEscritorio +
      " || @request.auth.role = 'client' && client_id = @request.auth.id)"

    // Coleções SEM client_id (transactions): equivalente sem essa referência.
    const regraSemCliente =
      "@request.auth.id != '' && (" + papelAdmin + ' || ' + staffPorEscritorio + ')'

    const colecoes = ['contracts', 'invoices', 'transactions', 'documents', 'tasks', 'appointments']

    for (const nome of colecoes) {
      let col
      try {
        col = app.findCollectionByNameOrId(nome)
      } catch (_) {
        console.warn('[0114] Coleção ' + nome + ' não existe — pulada')
        continue
      }

      // 1) Campo escritorio_id (idempotente)
      if (!col.fields.getByName('escritorio_id')) {
        col.fields.add(
          new RelationField({
            name: 'escritorio_id',
            collectionId: escCol.id,
            maxSelect: 1,
            required: false,
            cascadeDelete: false,
          }),
        )
      }

      const temClientId = !!col.fields.getByName('client_id')
      const regraLeitura = temClientId ? regraComCliente : regraSemCliente

      // 2) Regras de acesso por coleção. createRule preserva quem já criava
      //    (regras originais por papel); deleteRule continua só admin/desenvolvedor
      //    (o guard de hooks reforça admin exclusivo nessas coleções).
      col.listRule = regraLeitura
      col.viewRule = regraLeitura
      col.updateRule = regraLeitura
      col.deleteRule = "@request.auth.id != '' && " + papelAdmin

      if (nome === 'transactions') {
        col.createRule =
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
      } else if (nome === 'contracts') {
        col.createRule =
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor' || @request.auth.role = 'contador')"
      } else if (nome === 'invoices') {
        col.createRule =
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor' || @request.auth.role = 'contador' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
      } else if (nome === 'tasks') {
        col.createRule =
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor' || @request.auth.role = 'contador' || @request.auth.role = 'assistente' || @request.auth.role = 'staff' || @request.auth.role = 'employee')"
      } else if (nome === 'documents') {
        col.createRule =
          "@request.auth.id != '' && (" +
          papelAdmin +
          ' || ' +
          staffPorEscritorio +
          " || @request.auth.role = 'client' && client_id = @request.auth.id)"
      } else if (nome === 'appointments') {
        col.createRule =
          "@request.auth.id != '' && (@request.auth.role != 'client' || client_id = @request.auth.id)"
      }

      // Índice idempotente (addIndex é seguro mesmo se já existir)
      col.addIndex('idx_' + nome + '_escritorio', false, 'escritorio_id', '')
      app.save(col)

      // 3) Backfill: apenas registros com escritorio_id vazio (idempotente)
      const vazios = app.findRecordsByFilter(nome, "escritorio_id = ''", '-created', 0, 0)
      let n = 0
      for (const rec of vazios) {
        rec.set('escritorio_id', escritorioId)
        app.save(rec)
        n++
      }
      console.log('[0114] ' + nome + ': ' + n + ' registro(s) backfillado(s)')
    }

    // ----- Backfill de users: sem isso, staff sem escritorio_id perde acesso
    // às regras acima (e o portal do cliente não é afetado — usa client_id) -----
    const usersVazios = app.findRecordsByFilter('users', "escritorio_id = ''", '-created', 0, 0)
    let nu = 0
    for (const rec of usersVazios) {
      rec.set('escritorio_id', escritorioId)
      app.save(rec)
      nu++
    }
    console.log('[0114] users: ' + nu + ' usuário(s) backfillado(s)')
    console.log('[0114] OK')
  },
  (app) => {
    // Down: remove o campo escritorio_id (sem apagar dados das coleções)
    const nomes = [
      'contracts',
      'invoices',
      'transactions',
      'documents',
      'tasks',
      'appointments',
      'users',
    ]
    for (const nome of nomes) {
      try {
        const col = app.findCollectionByNameOrId(nome)
        const f = col.fields.getByName('escritorio_id')
        if (f) {
          col.fields.removeByName('escritorio_id')
          app.save(col)
        }
      } catch (_) {}
    }
    try {
      const fe = app.findCollectionByNameOrId('frontend_errors')
      app.delete(fe)
    } catch (_) {}
  },
)
