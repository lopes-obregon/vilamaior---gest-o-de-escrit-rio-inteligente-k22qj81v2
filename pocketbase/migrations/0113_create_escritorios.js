/// <reference path="../pb_data/types.d.ts" />
// 0113 — Fundação multi-escritório: coleção `escritorios`.
// (Era 0108, depois 0111; ambos os ordinais ficaram com registros órfãos/aplicados no
// banco e o runner nunca os carregava — renumerada para 0113, ordinal livre. Campos
// declarados como objetos literais { name, type } — formato que o validador estático
// de access rules deste runner aceita; `new TextField(...)`/map não é resolvido.)
// Idempotente: cria a coleção apenas se ausente; semeia 1 registro a partir de
// office_settings APENAS se a tabela estiver vazia — rodar 2x não duplica.
// Regra permanente: nenhum filtro usa aspas duplas (apenas aspas simples).
// office_settings NÃO é alterado nem apagado — permanece como fallback técnico
// (contract_variables, Asaas, Inter), servindo também de backup dos dados de identificação.
migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('users')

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
        fields: [
          { name: 'nome', type: 'text' },
          { name: 'doc_type', type: 'select', values: ['CNPJ', 'CPF'], maxSelect: 1 },
          { name: 'cnpj', type: 'text' },
          { name: 'cpf', type: 'text' },
          { name: 'email', type: 'text' },
          { name: 'telefone', type: 'text' },
          { name: 'endereco_logradouro', type: 'text' },
          { name: 'endereco_numero', type: 'text' },
          { name: 'endereco_complemento', type: 'text' },
          { name: 'endereco_bairro', type: 'text' },
          { name: 'endereco_cidade', type: 'text' },
          { name: 'endereco_uf', type: 'text' },
          { name: 'endereco_cep', type: 'text' },
          { name: 'registro_crc', type: 'text' },
          { name: 'logo_url', type: 'text' },
          {
            name: 'status',
            type: 'select',
            values: ['ativo', 'inativo'],
            maxSelect: 1,
          },
          {
            name: 'plano',
            type: 'select',
            values: ['essencial', 'profissional', 'enterprise'],
            maxSelect: 1,
          },
          { name: 'limite_usuarios', type: 'number', onlyInt: true },
          {
            name: 'dono_usuario_id',
            type: 'relation',
            collectionId: usersCol.id,
            maxSelect: 1,
            required: false,
            cascadeDelete: false,
          },
          { name: 'representante_nome', type: 'text' },
          { name: 'representante_cargo', type: 'text' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
      })
      app.save(col)
    }

    // Garantir campos ausentes (idempotência) e reafirmar regras
    if (!col.fields.getByName('dono_usuario_id')) {
      col.fields.add(
        new RelationField({
          name: 'dono_usuario_id',
          collectionId: usersCol.id,
          maxSelect: 1,
          required: false,
          cascadeDelete: false,
        }),
      )
    }
    if (!col.fields.getByName('status')) {
      col.fields.add(
        new SelectField({ name: 'status', maxSelect: 1, values: ['ativo', 'inativo'] }),
      )
    }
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
      console.warn('[0113] Usuário dono (admin) não encontrado para escritorios:', e)
    }
    app.save(rec)
    console.log('[0113] Escritório semeado em `escritorios` a partir de office_settings')
  },
  (app) => {
    try {
      app.deleteCollection(app.findCollectionByNameOrId('escritorios'))
    } catch (_) {}
  },
)
