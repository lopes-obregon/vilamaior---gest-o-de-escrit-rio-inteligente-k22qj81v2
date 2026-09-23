migrate(
  (app) => {
    // 1. Atualizar a coleção contract_templates:
    // contract_id deve passar a ser opcional (ou vazio) para modelos reutilizáveis.
    // Adicionar campos: title (text), description (text), periodicity (select: mensal, trimestral, anual), default_value (number), is_active (bool)
    const ctCol = app.findCollectionByNameOrId('contract_templates')

    // Tornar contract_id opcional
    const contractIdField = ctCol.fields.getByName('contract_id')
    if (contractIdField) {
      contractIdField.required = false
    }

    if (!ctCol.fields.getByName('title')) {
      ctCol.fields.add(
        new TextField({
          name: 'title',
          required: false,
        }),
      )
    }

    if (!ctCol.fields.getByName('description')) {
      ctCol.fields.add(
        new TextField({
          name: 'description',
          required: false,
        }),
      )
    }

    if (!ctCol.fields.getByName('periodicity')) {
      ctCol.fields.add(
        new SelectField({
          name: 'periodicity',
          values: ['mensal', 'trimestral', 'anual'],
          maxSelect: 1,
          required: false,
        }),
      )
    }

    if (!ctCol.fields.getByName('default_value')) {
      ctCol.fields.add(
        new NumberField({
          name: 'default_value',
          required: false,
        }),
      )
    }

    if (!ctCol.fields.getByName('is_active')) {
      ctCol.fields.add(
        new BoolField({
          name: 'is_active',
          required: false,
        }),
      )
    }

    // Regras de acesso para contract_templates:
    // Gestores e contadores podem criar/editar/excluir; assistentes/funcionários podem visualizar
    ctCol.listRule = "@request.auth.id != ''"
    ctCol.viewRule = "@request.auth.id != ''"
    ctCol.createRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')"
    ctCol.updateRule =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'contador')"
    ctCol.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"

    app.save(ctCol)

    // 2. Atualizar a coleção invoices:
    // Adicionar campo relation contract_id apontando para contracts
    const invoicesCol = app.findCollectionByNameOrId('invoices')
    const contractsCol = app.findCollectionByNameOrId('contracts')

    if (!invoicesCol.fields.getByName('contract_id')) {
      invoicesCol.fields.add(
        new RelationField({
          name: 'contract_id',
          collectionId: contractsCol.id,
          maxSelect: 1,
          required: false,
        }),
      )
      app.save(invoicesCol)
      invoicesCol.addIndex('idx_invoices_contract', false, 'contract_id', '')
      app.save(invoicesCol)
    }

    // 3. Semear modelos institucionais padrão em contract_templates caso não existam
    try {
      const existing = app.findRecordsByFilter(
        'contract_templates',
        'contract_id = "" || contract_id = null',
        '-created',
        10,
        0,
      )

      if (existing.length === 0) {
        const tpl1 = new Record(ctCol)
        tpl1.set('title', 'Prestação de Serviços Contábeis Mensais')
        tpl1.set(
          'description',
          'Modelo padrão completo para empresas Simples Nacional, Lucro Presumido e comércio em geral.',
        )
        tpl1.set('periodicity', 'mensal')
        tpl1.set('default_value', 1200)
        tpl1.set('is_active', true)
        tpl1.set(
          'extracted_content',
          `# CONTRATO DE PRESTAÇÃO DE SERVIÇOS CONTÁBEIS E ASSESSORIA FISCAL

## 1. DAS PARTES CONTRATANTES
**CONTRATANTE:** {{cliente_nome}}, inscrito no CPF/CNPJ sob o nº {{cliente_cpf_cnpj}}, com endereço de correspondência e e-mail {{cliente_email}}, telefone {{cliente_telefone}}, doravante denominado simplesmente **CONTRATANTE**.

**CONTRATADA:** {{escritorio_nome}}, pessoa jurídica de direito privado, inscrita no CNPJ sob o nº {{escritorio_cnpj}}, com sede em {{escritorio_cidade_uf}}, representada por {{escritorio_responsavel}}, doravante denominada simplesmente **CONTRATADA**.

## 2. DO OBJETO DO CONTRATO
O presente instrumento tem por objeto a prestação contínua de serviços profissionais especializados de escrituração contábil, apuração tributária, emissão de guias e cumprimento das obrigações acessórias principais junto aos órgãos federais, estaduais e municipais.

## 3. DO VALOR E DAS CONDIÇÕES DE PAGAMENTO
Pelos serviços ora contratados, o CONTRATANTE pagará à CONTRATADA o valor {{periodicidade}} de **{{valor_mensal}}** (honorários profissionais acordados).
O vencimento da fatura dar-se-á no dia {{dia_vencimento}} de cada período, sendo a fatura emitida em conformidade com o valor vigente deste contrato.

## 4. DA VIGÊNCIA E RESCISÃO
O presente contrato entra em vigor a partir de **{{data_inicio}}** e vigorará até **{{data_fim}}**.
Qualquer uma das partes poderá rescindir o presente instrumento mediante aviso prévio expresso com antecedência mínima de 30 (trinta) dias.

## 5. DO FORO
Fica eleito o foro da comarca da CONTRATADA para dirimir quaisquer controvérsias decorrentes deste instrumento.`,
        )
        app.save(tpl1)

        const tpl2 = new Record(ctCol)
        tpl2.set('title', 'Assessoria Contábil para Microempreendedor Individual (MEI)')
        tpl2.set(
          'description',
          'Modelo simplificado para declarações anuais, DASN-SIMEI, emissão de guias e orientações.',
        )
        tpl2.set('periodicity', 'mensal')
        tpl2.set('default_value', 250)
        tpl2.set('is_active', true)
        tpl2.set(
          'extracted_content',
          `# CONTRATO DE ASSESSORIA CONTÁBIL - MICROEMPREENDEDOR INDIVIDUAL (MEI)

## 1. DAS PARTES
**CONTRATANTE:** {{cliente_nome}}, CPF/CNPJ nº {{cliente_cpf_cnpj}}, e-mail {{cliente_email}}, telefone {{cliente_telefone}}.
**CONTRATADA:** {{escritorio_nome}}, CNPJ {{escritorio_cnpj}}, sob responsabilidade técnica de {{escritorio_responsavel}}.

## 2. DO ESCOPO DOS SERVIÇOS
A CONTRATADA prestará consultoria preventiva, geração mensal da guia DAS-MEI, elaboração e transmissão da Declaração Anual Simplificada (DASN-SIMEI) e orientação sobre limites de faturamento.

## 3. DOS HONORÁRIOS
O valor ajustado para a prestação dos serviços é de **{{valor_mensal}}** {{periodicidade}}, com vencimento a cada dia {{dia_vencimento}}.

## 4. DO PRAZO
Início da vigência em {{data_inicio}}, com renovação automática periódica.`,
        )
        app.save(tpl2)
      }
    } catch (e) {
      console.log('Aviso ao semear modelos de contrato:', e)
    }
  },
  (app) => {
    // Reverter campos adicionados
    try {
      const invoicesCol = app.findCollectionByNameOrId('invoices')
      invoicesCol.removeIndex('idx_invoices_contract')
      invoicesCol.fields.removeByName('contract_id')
      app.save(invoicesCol)
    } catch (_) {}

    try {
      const ctCol = app.findCollectionByNameOrId('contract_templates')
      ctCol.fields.removeByName('title')
      ctCol.fields.removeByName('description')
      ctCol.fields.removeByName('periodicity')
      ctCol.fields.removeByName('default_value')
      ctCol.fields.removeByName('is_active')
      app.save(ctCol)
    } catch (_) {}
  },
)
