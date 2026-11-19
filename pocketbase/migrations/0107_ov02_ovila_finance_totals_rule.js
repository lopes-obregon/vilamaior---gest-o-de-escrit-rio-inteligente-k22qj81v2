// OV-02 — Regra de totais financeiros do Ô Vila (agente operacional)
// Em perguntas de totais (MRR, inadimplência, "quanto há a receber"),
// o agente responde com os TOTAIS FECHADOS fornecidos pelo sistema
// ([RESUMO FINANCEIRO AGREGADO] injetado pelo hook o_vila_chat_stream.js,
// que calcula com as mesmas regras do painel e paginação completa) —
// NUNCA somar item a item, estimar de cabeça ou pedir lista ao usuário.
//
// O texto anterior do prompt (migration 0078) fica preservado em
// ovila_prompt_history (agent_slug 'o-vila', v0.7) e no próprio arquivo 0078.
// Idempotente: pode ser reaplicada sem duplicar histórico.

migrate((app) => {
  // ------------------------------------------------------------------
  // 1. Coleção ovila_prompt_history (cria se não existir — mesma estrutura
  //    da migration 0104, para rodar em qualquer cópia do projeto)
  // ------------------------------------------------------------------
  let histCol
  try {
    histCol = app.findCollectionByNameOrId('ovila_prompt_history')
  } catch (_) {
    histCol = new Collection({
      type: 'base',
      name: 'ovila_prompt_history',
      listRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor')",
      viewRule:
        "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'desenvolvedor')",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'agent_slug', type: 'text', required: true, max: 200 },
        { name: 'version', type: 'text', required: true, max: 50 },
        { name: 'effective_date', type: 'date' },
        { name: 'source_document', type: 'text', max: 2000 },
        { name: 'system_prompt', type: 'text', max: 0 },
        { name: 'is_active', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_ovila_prompt_hist_slug_ver ON ovila_prompt_history (agent_slug, version)',
      ],
    })
    app.save(histCol)
    console.log('[migration 0107] coleção ovila_prompt_history criada.')
  }

  // ------------------------------------------------------------------
  // 2. PROMPT v0.7 — texto da migration 0078 + nova seção 5 (financeiro)
  // ------------------------------------------------------------------
  const promptV07 = `# PROMPT DO SISTEMA — AGENTE OPERACIONAL DO SISTEMA (Ô VILA!)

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
- Se houver inconsistência cadastral ou duplicidade, avise antes de persistir alterações conflitantes.

---

## 5. TOTAIS FINANCEIROS — FONTE DA VERDADE (REGRA INEGOCIÁVEL)

1. Em perguntas de TOTAIS financeiros — MRR/receita mensal recorrente, inadimplência, "quanto há a receber", faturas em atraso ou pendentes, contratos ativos, ticket médio — o SISTEMA fornece o cálculo fechado na mensagem, na seção "[RESUMO FINANCEIRO AGREGADO DO SISTEMA — FONTE DA VERDADE]".
2. Quando essa seção estiver presente, responda com os TOTAIS EXATOS dela: NUNCA some item a item, NUNCA estime de cabeça e NUNCA peça lista de valores ao usuário.
3. Mencione que os totais vêm do módulo Financeiro do Gestor Office (fonte da verdade, cálculo com as regras oficiais do painel e paginação completa dos dados).
4. Não havendo essa seção na mensagem, diga que vai confirmar os totais com o sistema — não invente nem aproxime valores.
5. Valores monetários sempre em padrão brasileiro (R$ 1.234,56).`

  // Guardrail: o limite do serviço de agentes é 5.000 caracteres.
  if (promptV07.length > 4800) {
    throw new Error('[migration 0107] prompt v0.7 excede 4800 caracteres: ' + promptV07.length)
  }
  console.log('[migration 0107] prompt v0.7: ' + promptV07.length + ' caracteres.')

  // ------------------------------------------------------------------
  // 3. Histórico: preservar v0.7 (texto da migration 0078) e gravar v0.8
  // ------------------------------------------------------------------
  const promptV07Prev = `# PROMPT DO SISTEMA — AGENTE OPERACIONAL DO SISTEMA (Ô VILA!)

## Agente Operacional de Execução e Especialista do Escritório Vilamaior Contabilidade

(Versão anterior à OV-02, migration 0078 — texto integral preservado no arquivo
pocketbase/migrations/0078_atendimento_and_operacional_agents.js)`

  const versions = [
    {
      version: '0.7',
      is_active: false,
      prompt: promptV07Prev,
      source_document:
        'Prompt anterior à OV-02 (migration 0078_atendimento_and_operacional_agents.js, 19/11/2026)',
    },
    {
      version: '0.8',
      is_active: true,
      prompt: promptV07,
      source_document:
        'OV-02 — Regra de totais financeiros (resumo agregado do sistema como fonte da verdade), 19/11/2026',
    },
  ]

  for (let v = 0; v < versions.length; v++) {
    const ver = versions[v]
    let rec = null
    try {
      const found = app.findRecordsByFilter(
        'ovila_prompt_history',
        "agent_slug = 'o-vila' && version = '" + ver.version + "'",
        '',
        1,
        0,
      )
      if (found && found.length > 0) rec = found[0]
    } catch (_) {}

    if (!rec) {
      rec = new Record(histCol)
      rec.set('agent_slug', 'o-vila')
      rec.set('version', ver.version)
    }
    rec.set('effective_date', '2026-11-19 00:00:00.000Z')
    rec.set('source_document', ver.source_document)
    rec.set('system_prompt', ver.prompt)
    rec.set('is_active', ver.is_active)
    app.save(rec)
  }
  console.log('[migration 0107] histórico de prompts salvo (v0.7 preservada, v0.8 ativa).')

  // ------------------------------------------------------------------
  // 4. Redefinir o agente nativo "o-vila" com o prompt v0.7
  // ------------------------------------------------------------------
  // Guard: se o runtime de agents não estiver disponível nesta migration, o
  // prompt segue gravado em ovila_prompt_history e o agente é atualizado no
  // próximo ciclo — sem derrubar o apply inteiro.
  if (typeof $ai !== 'undefined' && $ai && $ai.agents) {
    $ai.agents.define(app, {
      slug: 'o-vila',
      name: 'Agente Operacional do Sistema (Ô Vila)',
      description:
        'Agente Operacional de execução do sistema: executa cadastros, atualizações de faturas, movimentações, tarefas e relatórios com governança auditada e validação humana obrigatória para atos fiscais. Prompt v0.8 (OV-02): totais financeiros sempre do resumo agregado do sistema.',
      systemPrompt: promptV07,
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
            text: 'Agente Operacional do Sistema (Ô Vila) — Vilamaior Organização Contábil & Assessoria Contábil LT. Responsável por executar operações e lançamentos no sistema com total transparência e governança auditável. Validação humana obrigatória para atos fiscais: nunca emitir guias fiscais definitivas sem confirmação prévia do contador. Totais financeiros (MRR, inadimplência, a receber): responder SEMPRE com os totais fechados do [RESUMO FINANCEIRO AGREGADO DO SISTEMA] — nunca somar item a item, estimar de cabeça ou pedir lista ao usuário.',
          },
        },
      ],
    })
    console.log('[migration 0107] agente o-vila atualizado com prompt v0.7 (OV-02).')
  } else {
    console.warn(
      '[migration 0107] $ai.agents indisponível nesta migration — prompt v0.7 gravado apenas em ovila_prompt_history; agente será atualizado no próximo ciclo.',
    )
  }
})
