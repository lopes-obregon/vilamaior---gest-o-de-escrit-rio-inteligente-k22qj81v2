/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    const usersId = '_pb_users_auth_'

    // 1. services collection (catálogo global de serviços)
    let servicesCol
    try {
      servicesCol = app.findCollectionByNameOrId('services')
    } catch (_) {
      servicesCol = new Collection({
        name: 'services',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != '' && @request.auth.role = 'admin'",
        fields: [
          { name: 'name', type: 'text', required: true },
          { name: 'description', type: 'text' },
          { name: 'default_price', type: 'number' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_services_name ON services (name)'],
      })
      app.save(servicesCol)
      servicesCol = app.findCollectionByNameOrId('services')
    }

    // Seed default services if empty
    const defaultServices = [
      {
        name: 'Escrituração Contábil',
        description: 'Elaboração e manutenção de livros contábeis e demonstrações financeiras',
        default_price: 600,
      },
      {
        name: 'Apuração Fiscal e Tributária',
        description: 'Cálculo de tributos municipais, estaduais e federais com envio de guias',
        default_price: 450,
      },
      {
        name: 'Folha de Pagamento e eSocial',
        description: 'Gestão de folha, rescisões, férias e obrigações trabalhistas',
        default_price: 350,
      },
      {
        name: 'Consultoria Financeira',
        description: 'Planejamento e acompanhamento financeiro mensal',
        default_price: 800,
      },
      {
        name: 'BPO Financeiro',
        description: 'Terceirização da gestão de contas a pagar e receber e conciliação bancária',
        default_price: 1200,
      },
      {
        name: 'Abertura e Legalização de Empresas',
        description: 'Processos de abertura, alteração contratual e encerramento',
        default_price: 1000,
      },
    ]
    for (let i = 0; i < defaultServices.length; i++) {
      const s = defaultServices[i]
      try {
        app.findFirstRecordByData('services', 'name', s.name)
      } catch (_) {
        const rec = new Record(servicesCol)
        rec.set('name', s.name)
        rec.set('description', s.description)
        rec.set('default_price', s.default_price)
        app.save(rec)
      }
    }

    // 2. update contracts collection
    const contractsCol = app.findCollectionByNameOrId('contracts')
    if (!contractsCol.fields.getByName('title')) {
      contractsCol.fields.add(
        new TextField({
          name: 'title',
          required: false,
        }),
      )
    }
    if (!contractsCol.fields.getByName('monthly_fee')) {
      contractsCol.fields.add(
        new NumberField({
          name: 'monthly_fee',
        }),
      )
    }
    if (!contractsCol.fields.getByName('clauses')) {
      contractsCol.fields.add(
        new TextField({
          name: 'clauses',
        }),
      )
    }
    // Update select values to ensure 'rascunho' exists
    const statusField = contractsCol.fields.getByName('status')
    if (statusField) {
      statusField.values = ['ativo', 'inativo', 'suspenso', 'rascunho', 'encerrado']
    }
    app.save(contractsCol)

    // Backfill title and monthly_fee for existing records if missing
    try {
      const existingContracts = app.findRecordsByFilter(
        'contracts',
        'title = "" || monthly_fee = null || monthly_fee = 0',
        '',
        500,
        0,
      )
      for (let i = 0; i < existingContracts.length; i++) {
        const c = existingContracts[i]
        if (!c.getString('title')) {
          c.set('title', 'Contrato de Prestação de Serviços')
        }
        if (!c.get('monthly_fee') && c.get('value')) {
          c.set('monthly_fee', c.get('value'))
        }
        app.save(c)
      }
    } catch (_) {}

    const contractsId = contractsCol.id
    const servicesId = servicesCol.id

    // 3. contract_services collection
    let contractServicesCol
    try {
      contractServicesCol = app.findCollectionByNameOrId('contract_services')
    } catch (_) {
      contractServicesCol = new Collection({
        name: 'contract_services',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != ''",
        fields: [
          {
            name: 'contract_id',
            type: 'relation',
            collectionId: contractsId,
            required: true,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'service_id',
            type: 'relation',
            collectionId: servicesId,
            required: true,
            maxSelect: 1,
          },
          { name: 'custom_price', type: 'number' },
          { name: 'custom_name', type: 'text' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_cs_contract ON contract_services (contract_id)',
          'CREATE INDEX idx_cs_service ON contract_services (service_id)',
        ],
      })
      app.save(contractServicesCol)
    }

    // 4. contract_templates collection
    let contractTemplatesCol
    try {
      contractTemplatesCol = app.findCollectionByNameOrId('contract_templates')
    } catch (_) {
      contractTemplatesCol = new Collection({
        name: 'contract_templates',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != ''",
        fields: [
          {
            name: 'contract_id',
            type: 'relation',
            collectionId: contractsId,
            required: true,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'file', type: 'file', maxSelect: 1, maxSize: 15728640 },
          { name: 'extracted_content', type: 'text' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_ct_contract ON contract_templates (contract_id)'],
      })
      app.save(contractTemplatesCol)
    }

    // 5. Native Skip Cloud AI agent: contract-extractor
    try {
      $ai.agents.define(app, {
        slug: 'contract-extractor',
        name: 'Extrator de Contratos e Modelos',
        description:
          'Agente especialista em extração, estruturação e formatação de contratos, cláusulas e modelos de prestação de serviços.',
        systemPrompt:
          'Você é um assistente jurídico-contábil especialista em análise e extração de contratos e minutas de prestação de serviços em português do Brasil. Ao receber o conteúdo ou texto bruto de um modelo de contrato, estruture o documento de forma clara e profissional em Markdown, organizando o preâmbulo com as partes, objeto, cláusulas detalhadas (obrigações, prazos, rescisão, foro), serviços contratados e valores.',
        tier: 'fast',
        tools: [
          { collection: 'services', perms: { list: true, read: true } },
          { collection: 'contracts', perms: { list: true, read: true } },
        ],
      })
    } catch (err) {
      console.log('Error defining contract-extractor agent:', err)
    }
  },
  (app) => {
    try {
      $ai.agents.delete(app, 'contract-extractor')
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('contract_templates'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('contract_services'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('services'))
    } catch (_) {}
  },
)
