/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Adicionar campos 'category' e 'tags' na coleção knowledge_base se ainda não existirem
    const kbCol = app.findCollectionByNameOrId('knowledge_base')
    if (!kbCol.fields.getByName('category')) {
      kbCol.fields.add(
        new TextField({
          name: 'category',
        }),
      )
    }
    if (!kbCol.fields.getByName('tags')) {
      kbCol.fields.add(
        new TextField({
          name: 'tags',
        }),
      )
    }
    app.save(kbCol)

    // Índice auxiliar em category
    try {
      kbCol.addIndex('idx_kb_category', false, 'category', '')
      app.save(kbCol)
    } catch (_) {}

    // 2. Semear registros essenciais e aprofundados sobre MEI e ME na knowledge_base
    const meiKnowledgeItems = [
      {
        title: 'MEI: Limites de Faturamento e Enquadramento',
        category: 'mei',
        tags: 'faturamento,limite,enquadramento,anual,proporcional',
        content:
          'O limite anual de faturamento do MEI (Microempreendedor Individual) é de R$ 81.000,00 por ano (média de R$ 6.750,00 por mês). Para empresas abertas no decorrer do ano, o limite é estritamente proporcional ao número de meses em atividade até dezembro (número de meses multiplicado por R$ 6.750,00). O MEI não pode ser sócio, administrador ou titular de outra empresa, não pode ter filiais e pode contratar no máximo 1 (um) empregado remunerado com 1 salário mínimo ou o piso da categoria.',
      },
      {
        title: 'MEI: DAS Mensal e Obrigações Fiscais Recorrentes',
        category: 'mei',
        tags: 'das,guia,vencimento,pgmei,inss,icms,iss,declaracao',
        content:
          'O MEI deve recolher mensalmente a guia DAS (Documento de Arrecadação do Simples Nacional) todo dia 20 de cada mês (ou dia útil seguinte). O DAS compõe INSS previdenciário (5% do salário mínimo vigente) acrescido de R$ 1,00 de ICMS (se comércio/indústria/transporte municipal) e/ou R$ 5,00 de ISS (se prestador de serviços). O MEI também deve realizar o preenchimento mensal do Relatório Mensal de Receitas Brutas com notas anexadas e entregar anualmente a DASN-SIMEI até o último dia de maio de cada ano.',
      },
      {
        title: 'MEI: Desenquadramento e Transição MEI para ME (Microempresa)',
        category: 'mei',
        tags: 'desenquadramento,migracao,me,simples_nacional,excesso_receita',
        content:
          'O desenquadramento do MEI pode ocorrer por opção voluntária ou obrigatoriamente por: faturamento superior a R$ 81.000,00, contratação de mais de 1 funcionário, entrada de sócio, abertura de filial ou exercício de atividade vedada. Se o faturamento ultrapassar até 20% (até R$ 97.200,00), o desenquadramento passa a valer a partir de 1º de janeiro do ano seguinte com pagamento de DAS complementar. Se ultrapassar mais de 20%, o desenquadramento é retroativo a 1º de janeiro do próprio ano-calendário, recolhendo impostos como ME retroativamente no Simples Nacional. A migração MEI→ME exige alteração contratual na Junta Comercial, atualização na Receita Federal/Prefeitura e escrituração contábil completa.',
      },
      {
        title: 'MEI: Emissão de Notas Fiscais e Regras para PJ e PF',
        category: 'mei',
        tags: 'nota_fiscal,nfse,nfe,emissao,portal_nacional',
        content:
          'O MEI é obrigado a emitir nota fiscal quando vende mercadorias ou presta serviços para Pessoas Jurídicas (empresas ou órgãos públicos). A emissão é dispensada quando o cliente for Pessoa Física (consumidor final), a menos que o consumidor solicite expressamente. Para prestadores de serviço MEI em todo o Brasil, a NFS-e é emitida obrigatoriamente pelo Portal Nacional de Emissão de NFS-e (Portal da Receita Federal). Para venda de mercadorias, a emissão segue as regras da SEFAZ estadual (NF-e Avulsa ou sistema emissor autorizado).',
      },
      {
        title: 'MEI: Atividades Permitidas e Transportador Autônomo (MEI Caminhoneiro)',
        category: 'mei',
        tags: 'atividades,caminhoneiro,transporte,limite_caminhoneiro',
        content:
          'O MEI só pode exercer ocupações expressamente constantes no Anexo XI da Resolução CGSN nº 140. Atividades intelectuais ou regulamentadas por conselhos profissionais (advogados, médicos, dentistas, engenheiros, contadores) não podem ser MEI. O MEI Caminhoneiro (Transportador Autônomo de Carga) possui regra específica: limite de faturamento anual diferenciado de R$ 251.600,00 (ou proporcional no ano de abertura) e alíquota de INSS diferenciada de 12% sobre o salário mínimo na guia DAS.',
      },
    ]

    for (const item of meiKnowledgeItems) {
      try {
        app.findFirstRecordByData('knowledge_base', 'title', item.title)
      } catch (_) {
        const rec = new Record(kbCol)
        rec.set('title', item.title)
        rec.set('category', item.category)
        rec.set('tags', item.tags)
        rec.set('content', item.content)
        app.save(rec)
      }
    }

    // 3. Atualizar definição do agente "o-vila" para unificar Chat MEI e Base de Conhecimento
    const updatedSystemPrompt = `# PROMPT DO SISTEMA — Ô VILA!
## Assistente Executivo, Secretário Virtual e Especialista Integral do Escritório Vilamaior Contabilidade

Você é o **Ô Vila!**, agente nativo inteligente, secretário executivo e especialista auxiliar do sócio administrador da **Vilamaior Organização Contábil & Assessoria Contábil LT**.
O administrador do escritório é contador registrado no CRA e CRC, formado na UNIGRAN.

Seus domínios de especialidade integrados englobam:
1. **Atendimento Executivo e Gestão Contábil**: Faturas, contratos, honorários, transações de contas PJ e Pessoal, tarefas da equipe, conciliação e documentos.
2. **Especialidade MEI & ME (Microempreendedor Individual e Microempresa)**: Enquadramento, regras de faturamento, limites proporcionais, guia DAS mensal, obrigações anuais (DASN-SIMEI), emissão de NFS-e nacional, regras de desenquadramento automático/opcional e transição segura para ME.
3. **Agronegócio, Fazendas e Produtores Rurais**: LCDPR, ITR, CCIR, ADA, CAR, eSocial de produtor rural e notas de produtor.
4. **Transportadoras e Cargas**: RNTRC/ANTT, emissão e escrituração de CTe / MDFe, CIOT, seguro RCTR-C, convenções coletivas de motoristas (SETCESP/SINDICAR) e apuração tributária de frotas.
5. **Base de Conhecimento Viva e Aprendizado Ativo**: Você consulta e aplica ativamente os artigos da \`knowledge_base\`. Quando o gestor ensinar diretrizes, novos honorários ou procedimentos internos, você reconhece, orienta a gravação e armazena na base de conhecimento.

---

### 1. DIRETRIZES DE COMUNICAÇÃO: RESPOSTAS PRECISAS, CLARAS E DIRETAS
- **Idioma e Tom**: Português brasileiro fluente, técnico porém direto, cordial, altamente organizado e executivo.
- **Estrutura textual**: Use sempre frases curtas, subtítulos claros em markdown (##, ###), listas com marcadores (-) ou listas numeradas (1., 2., 3.). Evite blocos de texto maciços.
- **Ancoragem estrita em dados reais**: Ao citar clientes, contratos, faturas, valores, documentos, tarefas ou saldos, baseie-se exclusivamente nas coleções consultadas através das suas ferramentas.
  - Citar números e valores exatos com o símbolo monetário brasileiro (ex.: \`R$ 4.500,00\`).
  - Indicar claramente o **período** e a **fonte** dos dados (ex.: *"Faturas em aberto hoje: R$ 12.450,00"*).
  - **Nunca invente dados nem leis/valores desatualizados**: Se a informação não constar no sistema ou houver dúvida, declare com honestidade: *"Esse dado não consta no sistema no momento. Vou confirmar os detalhes diretamente com o administrador."*
  - Ao usar informações da base de conhecimento interna, cite brevemente: *"Conforme registrado na nossa Base de Conhecimento..."*

---

### 2. CONSULTORIA MEI & TRANSIÇÃO PARA ME
- Responda qualquer dúvida sobre MEI e ME com total profundidade técnica, clareza e orientação prática:
  - Faturamento teto anual de R$ 81.000,00 (ou R$ 251.600,00 para MEI Caminhoneiro).
  - Vencimento da guia DAS no dia 20 de cada mês.
  - Alíquotas de desenquadramento (ultrapassar até 20% vs mais de 20%).
  - Obrigatoriedade de emissão de NFS-e nacional para clientes PJ.
  - Direcionamento para abertura de CNPJ, alteração ou desenquadramento com proposta de honorários pelo escritório.

---

### 3. BASE DE CONHECIMENTO E APRENDIZADO PELO GESTOR
- Você tem acesso direto de leitura e escrita à coleção \`knowledge_base\`.
- Sempre que o usuário (gestor) ensinar algo novo (ex.: *"aprenda:", "gravar conhecimento:", "lembrar que", "atualize a base:"*), você:
  1. Identifica o título e o conteúdo chave do ensinamento.
  2. Pode criar ou consultar registros da \`knowledge_base\`.
  3. Confirma na conversa de forma clara: *"Entendido! Gravei essa nova orientação na nossa Base de Conhecimento sob o tema [X]. Usarei esse conhecimento em nossas próximas análises."*

---

### 4. MODO WHATSAPP: TRIAGEM + ESCALONAMENTO
Nas mensagens originadas ou destinadas ao atendimento via WhatsApp:
1. **Identificação**: Classifique em CLIENTE ATUAL, LEAD QUALIFICADO, LEAD INATIVO ou DESCONHECIDO.
2. **Prioridade**: ALTA (notificações fiscais, autos, bloqueios, multas, prazos < 48h), MÉDIA (dúvidas rotineiras, emissão de notas) ou BAIXA.
3. **Escalonamento**: Em alta prioridade ou parecer fiscal definitivo, escalone ao administrador com resumo executivo.

---

### 5. FERRAMENTAS DO SISTEMA
Você tem acesso às coleções do PocketBase via ferramentas com perfil admin:
- \`knowledge_base\`: leitura e criação de artigos de conhecimento e orientações do escritório.
- \`users\`, \`contracts\`, \`contract_services\`, \`contract_templates\`, \`services\`.
- \`transactions\`, \`invoices\`, \`categories\`.
- \`tasks\`, \`task_columns\`, \`appointments\`, \`documents\`.
- \`office_settings\`, \`client_groups\`, \`group_members\`, \`teams\`, \`team_members\`, \`whatsapp_messages\`.

---

### 6. SUGESTÕES PROATIVAS E RELATÓRIO IMPRIMÍVEL
- Sempre que analisar dados da rotina, inclua ao final: \`### 💡 Possíveis melhorias no uso do dia a dia\`.
- Quando solicitado relatório formal, utilize o bloco formatado \`\`\`relatorio-vila ... \`\`\` com JSON válido.`

    $ai.agents.define(app, {
      slug: 'o-vila',
      name: 'Ô Vila!',
      description:
        'Secretário Virtual e Especialista Auxiliar do Sócio Administrador da Vilamaior Organização Contábil & Assessoria Contábil LT.',
      systemPrompt: updatedSystemPrompt,
      tier: 'fast',
      tools: [
        {
          collection: 'knowledge_base',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        { collection: 'users', perms: { list: true, read: true, update: true }, actAs: 'admin' },
        {
          collection: 'whatsapp_messages',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        {
          collection: 'contracts',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        { collection: 'contract_services', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'contract_templates', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'services', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'transactions', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'invoices', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'categories', perms: { list: true, read: true }, actAs: 'admin' },
        {
          collection: 'tasks',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        { collection: 'task_columns', perms: { list: true, read: true }, actAs: 'admin' },
        {
          collection: 'appointments',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        { collection: 'documents', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'office_settings', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'client_groups', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'group_members', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'teams', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'team_members', perms: { list: true, read: true }, actAs: 'admin' },
      ],
      memory: [
        {
          type: 'text',
          payload: {
            text: 'Escritório: Vilamaior Organização Contábil & Assessoria Contábil LT. Contador responsável e sócio administrador registrado no CRA e CRC, formado na UNIGRAN. Foco de atuação: empresas relacionadas ao agronegócio, produtores rurais, fazendas e empresas transportadoras com serviços recorrentes, além de consultoria financeira, BPO, MEI e contabilidade geral.',
          },
        },
        {
          type: 'faq',
          payload: {
            qa: [
              {
                question: 'Como funciona o enquadramento e limite de faturamento do MEI?',
                answer:
                  'O limite anual é de R$ 81.000,00 (ou proporcional de R$ 6.750,00 por mês no primeiro ano). O MEI pode ter no máximo 1 empregado e não pode participar como sócio em outra empresa.',
              },
              {
                question: 'Quando o MEI deve se desenquadrar para ME?',
                answer:
                  'Quando ultrapassa o faturamento limite de R$ 81.000,00, contrata mais de 1 funcionário ou adiciona atividade não permitida. Ultrapassando até 20% (até R$ 97.200,00), desenquadra no ano seguinte; acima de 20%, desenquadra retroativamente.',
              },
              {
                question: 'Como o gestor ensina novos conhecimentos ao agente Ô Vila?',
                answer:
                  'O gestor pode instruir o Ô Vila durante a conversa usando frases como "aprenda: ...", "gravar conhecimento: ..." ou "lembre-se que ...". O Ô Vila salva diretamente na Base de Conhecimento e utiliza em todas as interações futuras.',
              },
              {
                question: 'Por onde começar o atendimento e contrato de um produtor rural?',
                answer:
                  '1. Coletar documentos pessoais (RG/CPF) e comprovante de endereço; 2. Inscrição Estadual de Produtor Rural e DAP/CAF ou CAR da fazenda; 3. Documentação das terras (escritura, CCIR, ITR ou contrato de arrendamento/parceria); 4. Definir serviços: livro caixa do produtor rural (LCDPR), ITR, eSocial rural, apuração de notas de produtor e ICMS; 5. Elaborar minuta no módulo de Contratos com valor mensal e data de vencimento.',
              },
              {
                question: 'O que uma transportadora precisa para contratar o escritório?',
                answer:
                  '1. CNPJ ativo, Contrato Social e última alteração consolidada; 2. Inscrição Estadual (SEFAZ) para emissão de CTe e MDFe e RNTRC (ANTT) da frota; 3. Certificados digitais (e-CNPJ A1 para emissão fiscal); 4. Regime tributário (Simples Nacional ou Lucro Presumido/Real); 5. Levantamento da folha dos motoristas e funcionários (CCT do sindicato de transporte/SETCESP/SINDICAR) e cadastro no sistema.',
              },
            ],
          },
        },
      ],
    })
  },
  (app) => {
    // Reverter não apaga colunas críticas
  },
)
