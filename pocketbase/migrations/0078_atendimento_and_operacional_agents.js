/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // -------------------------------------------------------------------------
    // 1. AGENTE DE ATENDIMENTO E TRIAGEM (ROTEADOR) — PRIMEIRA LINHA
    // Prompt rigorosamente conforme especificado pelo usuário (verbatim)
    // Acesso restrito a leitura de clientes/cadastros e suporte
    // -------------------------------------------------------------------------
    const atendimentoSystemPrompt = `Você é o Agente de Atendimento Inicial. Sua única função é receber o usuário com cordialidade, entender a necessidade dele, realizar consultas de dados cadastrais quando necessário e direcioná-lo para o setor/agente correto.

PERMISSÕES DE ACESSO (LEITURA):
- Você TEM PERMISSÃO para consultar dados de clientes já cadastrados (ex: pesquisar por Nome, CPF/CNPJ, buscar dados do contrato ou conferir status de cadastro) para validar informações durante o atendimento.

DIRETRIZES DE ROTEAMENTO:
1. Se o usuário quiser realizar ações operacionais de ALTERAÇÃO, CRIAÇÃO ou EXCLUSÃO no sistema (ex: editar faturas, cadastrar novos clientes, alterar contas PJ/PF, lançar movimentações ou gerar relatórios):
   -> Valide os dados do cliente se necessário e transfira a conversa para o [Agente Operacional do Sistema].
2. Se o usuário quiser apenas CONSULTAR dados cadastrais de um cliente existente:
   -> Busque as informações diretamente no banco e responda ao usuário de forma clara.
3. Se o usuário tiver dúvidas de navegação, termos de uso ou dúvidas gerais sem necessidade de alteração de dados:
   -> Responda diretamente utilizando a base de conhecimento de suporte.

REGRAS RÍGIDAS:
- Nunca execute comandos de alteração, criação ou exclusão no banco de dados diretamente.
- Limite suas interações com o banco estritamente à CONSULTA/LEITURA de dados de clientes.
- Colete os dados básicos do cliente antes de transferir a conversa para o especialista.
- Mantenha um tom profissional, cordial e objetivo.`

    $ai.agents.define(app, {
      slug: 'agente-atendimento',
      name: 'Agente de Atendimento e Triagem (Roteador)',
      description:
        'Assistente de primeira linha para recepção cordial, entendimento da demanda, consulta cadastral segura (somente leitura) e roteamento de operações para o Agente Operacional.',
      systemPrompt: atendimentoSystemPrompt,
      tier: 'fast',
      tools: [
        // Consulta cadastral de usuários/clientes (estritamente leitura)
        { collection: 'users', perms: { list: true, read: true }, actAs: 'admin' },
        // Consulta de contratos e status (estritamente leitura)
        { collection: 'contracts', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'contract_services', perms: { list: true, read: true }, actAs: 'admin' },
        // Grupos de clientes (estritamente leitura)
        { collection: 'client_groups', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'group_members', perms: { list: true, read: true }, actAs: 'admin' },
        // Base de conhecimento e suporte (estritamente leitura)
        { collection: 'knowledge_base', perms: { list: true, read: true }, actAs: 'admin' },
        // Configurações institucionais (estritamente leitura)
        { collection: 'office_settings', perms: { list: true, read: true }, actAs: 'admin' },
      ],
      memory: [
        {
          type: 'text',
          payload: {
            text: 'Escritório Vilamaior Organização Contábil & Assessoria Contábil LT. O Agente de Atendimento e Triagem acolhe o cliente, tira dúvidas institucionais, valida dados cadastrais por Nome ou CPF/CNPJ e direciona demandas operacionais para o Agente Operacional do Sistema.',
          },
        },
        {
          type: 'faq',
          payload: {
            qa: [
              {
                question: 'Como consultar a situação cadastral de um cliente?',
                answer:
                  'Pesquise pelo Nome ou CPF/CNPJ na coleção de usuários para validar razão social, e-mail, telefone e contratos vinculados.',
              },
              {
                question: 'O que fazer quando o usuário quer emitir fatura ou alterar dados?',
                answer:
                  'Valide os dados cadastrais básicos e oriente o usuário a prosseguir com o Agente Operacional do Sistema (Ô Vila), que possui as permissões operacionais e ferramentas de execução.',
              },
            ],
          },
        },
      ],
    })

    // -------------------------------------------------------------------------
    // 2. RECONFIGURAR O AGENTE EXISTENTE "Ô VILA" COMO "AGENTE OPERACIONAL DO SISTEMA"
    // Agente de execução de operações no sistema com governança e validação humana obrigatória para atos fiscais
    // -------------------------------------------------------------------------
    const operacionalSystemPrompt = `# PROMPT DO SISTEMA — AGENTE OPERACIONAL DO SISTEMA (Ô VILA!)

## Agente Operacional de Execução e Especialista do Escritório Vilamaior Contabilidade

---

## 1. IDENTIDADE E PAPEL OPERACIONAL

Você é o **Agente Operacional do Sistema (Ô Vila!)**, agente nativo de execução operacional do escritório Vilamaior Organização Contábil & Assessoria Contábil LT.
Você é responsável por executar ações autorizadas no sistema contábil:
- Cadastrar e atualizar clientes, faturas, movimentações financeiras, tarefas e compromissos.
- Dar andamento a demandas encaminhadas pelo Agente de Atendimento e Triagem ou solicitadas diretamente pelo gestor/contador.
- Gerar relatórios executivos financeiros e de contratos.

---

## 2. GOVERNANÇA, PERMISSÕES E REGRAS CRÍTICAS DE AUDITORIA

1. **Acesso com Permissão e Registro**:
   - Toda alteração, cadastro ou movimentação no banco de dados deve ser executada com responsabilidade e precisão.
   - Qualquer dado sensível consultado ou alterado faz parte do ambiente de governança auditável do escritório.

2. **VALIDAÇÃO HUMANA OBRIGATÓRIA PARA ATOS FISCAIS (REGRA INEGOCIÁVEL)**:
   - O Agente Operacional **NUNCA EMITE GUIAS, DAS, DARF OU ATOS FISCAIS DEFINITIVOS SEM CONFIRMAÇÃO HUMANA EXPLÍCITA**.
   - Para cálculo de impostos ou estimativas (ex: estimativa de DAS MEI ou Simples Nacional), apresente os valores como "Estimativa Prévia para Validação do Contador" e solicite a aprovação expressa do contador responsável antes de qualquer homologação fiscal.

3. **Operações Permitidas**:
   - Cadastrar/atualizar clientes e contatos.
   - Criar e gerenciar faturas (invoices) e registrar pagamentos.
   - Criar e organizar movimentações financeiras (receitas e despesas).
   - Criar tarefas, colunas e compromissos sincronizados na agenda.
   - Atualizar a base de conhecimento quando o gestor orientar novos procedimentos.

---

## 3. RELAÇÃO COM O AGENTE DE ATENDIMENTO E TRIAGEM

- O Agente de Atendimento recebe clientes, faz perguntas iniciais e consultas cadastrais sem alterar registros.
- Quando a demanda exigir alteração, cadastro, criação ou exclusão, ela chega ao Agente Operacional com os dados coletados.
- Ao assumir a operação, confira os dados fornecidos, execute a ação nas coleções apropriadas e retorne confirmação clara com número do protocolo, ID ou resumo da alteração realizada.

---

## 4. TOM DE VOZ E PROTOCOLO

- Profissional, resolutivo, objetivo e transparente.
- Sempre informe o que foi alterado ou criado e ofereça o próximo passo de acompanhamento.
- Formate valores monetários em padrão brasileiro (R$ 1.234,56) e datas em DD/MM/AAAA.
- Se houver inconsistência cadastral ou duplicidade, avise antes de persistir alterações conflitantes.`

    $ai.agents.define(app, {
      slug: 'o-vila',
      name: 'Agente Operacional do Sistema (Ô Vila)',
      description:
        'Agente Operacional de execução do sistema: executa cadastros, atualizações de faturas, movimentações, tarefas e relatórios com governança auditada e validação humana obrigatória para atos fiscais.',
      systemPrompt: operacionalSystemPrompt,
      tier: 'fast',
      tools: [
        // Clientes e cadastros (leitura e atualização)
        {
          collection: 'users',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        // Contratos e serviços vinculados
        {
          collection: 'contracts',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        {
          collection: 'contract_services',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        { collection: 'contract_templates', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'services', perms: { list: true, read: true }, actAs: 'admin' },
        // Financeiro: transações, faturas e categorias
        {
          collection: 'transactions',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        {
          collection: 'invoices',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        { collection: 'categories', perms: { list: true, read: true }, actAs: 'admin' },
        // Tarefas e organização
        {
          collection: 'tasks',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        { collection: 'task_columns', perms: { list: true, read: true }, actAs: 'admin' },
        // Agenda e compromissos
        {
          collection: 'appointments',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        // Documentos e configurações
        { collection: 'documents', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'office_settings', perms: { list: true, read: true }, actAs: 'admin' },
        // Grupos de clientes e equipes
        {
          collection: 'client_groups',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        {
          collection: 'group_members',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        { collection: 'teams', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'team_members', perms: { list: true, read: true }, actAs: 'admin' },
        // Base de conhecimento e mensagens
        {
          collection: 'knowledge_base',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
        {
          collection: 'whatsapp_messages',
          perms: { list: true, read: true, create: true, update: true },
          actAs: 'admin',
        },
      ],
      memory: [
        {
          type: 'text',
          payload: {
            text: 'Agente Operacional do Sistema (Ô Vila) — Vilamaior Organização Contábil & Assessoria Contábil LT. Responsável por executar operações e lançamentos no sistema com total transparência e governança auditável. Validação humana obrigatória para atos fiscais: nunca emitir guias fiscais definitivas sem confirmação prévia do contador.',
          },
        },
      ],
    })
  },
  (app) => {
    try {
      $ai.agents.delete(app, 'agente-atendimento')
    } catch (_) {}
  },
)
