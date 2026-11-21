/// <reference path="../pb_data/types.d.ts" />
// 0111 — Fundação multi-escritório: coleção `escritorios`.
// (Mesma migration da 0108; a 0108 ficou com registro "aplicado" órfão no banco e o
// runner nunca a carregava — renumerada para 0111, o próximo número livre, para ser
// reexecutada. Idempotente: cria a coleção/campos apenas se ausentes; semeia 1 registro
// a partir de office_settings APENAS se a tabela estiver vazia — rodar 2x não duplica.)
// Regra permanente: nenhum filtro usa aspas duplas (apenas aspas simples).
// office_settings NÃO é alterado nem apagado — permanece como fallback técnico
// (contract_variables, Asaas, Inter), servindo também de backup dos dados de identificação.
migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('users')

    const fieldDefs = [
      () => new TextField({ name: 'nome' }),
      () => new SelectField({ name: 'doc_type', maxSelect: 1, values: ['CNPJ', 'CPF'] }),
      () => new TextField({ name: 'cnpj' }),
      () => new TextField({ name: 'cpf' }),
      () => new TextField({ name: 'email' }),
      () => new TextField({ name: 'telefone' }),
      () => new TextField({ name: 'endereco_logradouro' }),
      () => new TextField({ name: 'endereco_numero' }),
      () => new TextField({ name: 'endereco_complemento' }),
      () => new TextField({ name: 'endereco_bairro' }),
      () => new TextField({ name: 'endereco_cidade' }),
      () => new TextField({ name: 'endereco_uf' }),
      () => new TextField({ name: 'endereco_cep' }),
      () => new TextField({ name: 'registro_crc' }),
      () => new TextField({ name: 'logo_url' }),
      () => new SelectField({ name: 'status', maxSelect: 1, values: ['ativo', 'inativo'] }),
      () =>
        new SelectField({
          name: 'plano',
          maxSelect: 1,
          values: ['essencial', 'profissional', 'enterprise'],
        }),
      () => new NumberField({ name: 'limite_usuarios', onlyInt: true }),
      () =>
        new RelationField({
          name: 'dono_usuario_id',
          collectionId: usersCol.id,
          maxSelect: 1,
          required: false,
          cascadeDelete: false,
        }),
      () => new TextField({ name: 'representante_nome' }),
      () => new TextField({ name: 'representante_cargo' }),
      () => new AutodateField({ name: 'created', onCreate: true, onUpdate: false }),
      () => new AutodateField({ name: 'updated', onCreate: true, onUpdate: true }),
    ]

    let col
    try {
      col = app.findCollectionByNameOrId('escritorios')
    } catch (_) {
      col = new Collection({
        name: 'escritorios',
        type: 'base',
        listRule: "@request.auth.id != '' && @request.auth.role != 'client'",
        viewRule: "@request.auth.id != '' && @request.auth.role != 'client'",
        createRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor' || dono_usuario_id = @request.auth.id)",
        updateRule:
          "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor' || dono_usuario_id = @request.auth.id)",
        deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        fields: fieldDefs.map((make) => make()),
      })
      app.save(col)
    }

    // Garantir campos ausentes (ex.: coleção criada parcialmente em execução anterior)
    for (const make of fieldDefs) {
      const f = make()
      if (!col.fields.getByName(f.name)) {
        col.fields.add(f)
      }
    }
    // Regras sempre reafirmadas (idempotente)
    col.listRule = "@request.auth.id != '' && @request.auth.role != 'client'"
    col.viewRule = "@request.auth.id != '' && @request.auth.role != 'client'"
    col.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor' || dono_usuario_id = @request.auth.id)"
    col.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor' || dono_usuario_id = @request.auth.id)"
    col.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    app.save(col)

    // Seed: migrar dados atuais do Ô Vila/Vilamaior (de office_settings) apenas se vazio
    const existing = app.findRecordsByFilter('escritorios', '', '-created', 1, 0)
    if (existing.length > 0) {
      return
    }

    let src = null
    try {
      src = app.findRecordsByFilter('office_settings', '', '-created', 1, 0)[0] || null
    } catch (_) {
      src = null
    }

    const rec = new Record(col)
    rec.set('nome', (src && src.get('office_name')) || 'Escritório Contábil & Financeiro')
    const docType = (src && src.get('doc_type')) || 'CNPJ'
    rec.set('doc_type', docType)
    const taxId = (src && src.get('tax_id')) || ''
    if (docType === 'CPF') {
      rec.set('cpf', taxId)
    } else {
      rec.set('cnpj', taxId)
    }
    rec.set('email', (src && src.get('email')) || '')
    rec.set('telefone', (src && src.get('phone')) || '')
    rec.set('endereco_logradouro', (src && src.get('address')) || '')
    const cityState = ((src && src.get('city_state')) || '').split(' - ')
    if (cityState.length === 2) {
      rec.set('endereco_cidade', cityState[0])
      rec.set('endereco_uf', cityState[1])
    } else if (cityState.length === 1 && cityState[0]) {
      rec.set('endereco_cidade', cityState[0])
    }
    rec.set('representante_nome', (src && src.get('representative_name')) || '')
    rec.set(
      'representante_cargo',
      (src && src.get('representative_role')) || 'Contador Responsável',
    )
    rec.set('status', 'ativo')
    rec.set('plano', 'profissional')
    rec.set('limite_usuarios', 10)
    try {
      const dono = app.findFirstRecordByFilter('users', "role = 'admin'")
      if (dono) {
        rec.set('dono_usuario_id', dono.id)
      }
    } catch (e) {
      console.warn('[0111] Usuário dono (admin) não encontrado para escritorios:', e)
    }
    app.save(rec)
    console.log('[0111] Escritório semeado em `escritorios` a partir de office_settings')
  },
  (app) => {
    try {
      app.deleteCollection(app.findCollectionByNameOrId('escritorios'))
    } catch (_) {}
  },
)
