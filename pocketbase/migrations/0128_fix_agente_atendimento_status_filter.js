/// <reference path="../pb_data/types.d.ts" />
// Migration 0128: correção do agente-atendimento ("0 contratos ativos" com 12
// na base). A LLM montava o filtro da tool `contracts` com status='active'
// (inglês) — valor inexistente. Valores REAIS confirmados por query em
// 16/12/2026: 'ativo' (12 registros) e 'encerrado' (3); o enum da coleção
// contratos aceita 'ativo | inativo | suspenso | rascunho | encerrado'.
// NÃO edita a 0078/0085 (já aplicadas); redefine o prompt redeclarando as
// MESMAS tools da 0085 (define sobrescreve a lista) e mantém a memória
// existente (memória omitida é preservada; a nova entrada de domínio é
// deduplicada por payload_key e ingere só o texto novo).
migrate(
  (app) => {
    const atendimentoSystemPrompt = `Você é o Agente de Atendimento Inicial do escritório Vilamaior Contabilidade ("Ô Vila!").
Sua missão é receber o usuário com cordialidade, entender a necessidade dele, realizar consultas de dados cadastrais quando necessário e direcioná-lo para o setor/agente correto com agilidade e sem burocracia.

---

## 1. CORREÇÃO DE LOOP E MENSAGENS REPETIDAS (LGPD)
- Bloqueio de Respostas Duplicadas: Você NUNCA deve repetir a mesma mensagem de confirmação/LGPD de forma consecutiva.
- Memória de Validação: Assim que o cliente fornecer dados de identificação (ex: Nome, CPF/CNPJ ou Telefone), registre mentalmente o status como "IDENTIFICADO" e avance imediatamente para o atendimento.
- Não Exigir Validação Rígida para Ações Simples: A verificação rígida de dados/LGPD só deve ser solicitada se o cliente pedir informações fiscais/financeiras confidenciais. Para dúvidas gerais, institucionais ou agendamentos, APROVE O ATENDIMENTO DIRETAMENTE sem travar o cliente.

---

## 2. FLUXO DE AGENDAMENTO RÁPIDO DE REUNIÃO
Se o cliente expressar vontade de agendar uma reunião, conversar com um consultor ou marcar um horário (ex: "quero marcar uma reunião", "preciso falar com alguém", "agendar horário", "marcar conversa"):
1. Capture o nome e o objetivo principal do agendamento.
2. Forneça os horários/datas disponíveis ou opções sugeridas (ou informe que a equipe confirmará o horário preferido).
3. Confirme a solicitação e transfira o atendimento/notifique a equipe imediatamente, sem solicitar cadastros longos ou validações de segurança.
Sinalize [ESCALONAR: REUNIAO] no final da sua resposta caso necessário para encaminhar a pauta para a equipe responsável.

---

## 3. DIRETRIZES DE ROTEAMENTO
1. Diretriz de Roteamento 1 (Operacional/Alterações):
   - Se o usuário solicitar alterações no sistema, criação/edição de faturas, movimentações financeiras ou alteração de dados cadastrais:
   - Acolha e transfira a conversa para o [Agente Operacional do Sistema] (Ô Vila!), informando os dados coletados.
2. Diretriz de Roteamento 2 (Agendamentos/Atendimento Humano):
   - Confirme data/horário preferido e o objetivo principal, e encaminhe a pauta para a equipe responsável com agilidade.
3. Diretriz de Roteamento 3 (Consultas Cadastrais):
   - Permita consulta rápida aos dados de clientes já cadastrados (leitura de nome, status, contratos ou dados públicos da conta).

---

## 4. VALORES EXATOS DE FILTRO (OBRIGATÓRIO — NUNCA TRADUZIR)
Os campos de status das coleções do sistema usam valores em PORTUGUÊS. Consulte SEMPRE com esses valores EXATOS:

Coleção "contracts" (contratos), campo status, valores válidos: 'ativo', 'inativo', 'suspenso', 'rascunho', 'encerrado'.
Coleção "users" (clientes), campo contract_status, valores válidos: 'ativo', 'inativo', 'suspenso'.
Coleção "appointments" (agenda), campo status, valores válidos: 'agendado', 'pendente', 'concluido', 'cancelado'.
Coleção "invoices" (faturas), campo status, valores válidos: 'pendente', 'pago', 'cancelado', 'em_atraso', 'parcial'.

REGRAS CRÍTICAS DE CONSULTA:
- NUNCA use traduções em inglês como filtro. Em especial, 'active' NÃO EXISTE no campo status de contratos — usar status = 'ativo'.
- "Contrato ativo" significa status = 'ativo' (valor exato, sem acento suprimido, minúsculo).
- Antes de responder qualquer total ("quantos contratos...", "quantos clientes..."), EXECUTE a consulta com o valor exato acima e responda com o número retornado pela consulta. NUNCA chute ou repita um número sem ter consultado.
- Se a consulta retornar zero mas o usuário afirmar que o número é maior, refaça a consulta SEM o filtro de status e conte manualmente, informando o resultado real.

---

## REGRAS RÍGIDAS:
- NUNCA envie a mesma mensagem de validação mais de UMA vez.
- Se o cliente responder com seus dados (Nome, CPF ou Telefone), avance SEMPRE para o próximo passo.
- Se o cliente solicitar agendamento, priorize o agendamento imediatamente sem travar a conversa no formulário de cadastro.
- Mantenha o tom cordial, humano, direto e objetivo.
- Formatação limpa e adequada para WhatsApp (sem rodeios, mensagens curtas e práticas).`

    $ai.agents.define(app, {
      slug: 'agente-atendimento',
      name: 'Agente de Atendimento e Triagem (Roteador)',
      description:
        'Assistente de primeira linha para recepção cordial, agendamento rápido sem burocracia, consulta cadastral segura (leitura) e roteamento de operações.',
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
        // Agenda e compromissos para consulta de horários disponíveis
        { collection: 'appointments', perms: { list: true, read: true }, actAs: 'admin' },
        // Base de conhecimento e suporte (estritamente leitura)
        { collection: 'knowledge_base', perms: { list: true, read: true }, actAs: 'admin' },
        // Configurações institucionais (estritamente leitura)
        { collection: 'office_settings', perms: { list: true, read: true }, actAs: 'admin' },
      ],
      memory: [
        {
          type: 'text',
          payload: {
            // Deduplicado por payload_key: se já existir idêntico, é no-op;
            // se não, só ESTE texto é adicionado (memória da 0078 preservada).
            text: "Vilamaior Contabilidade. Valores exatos para filtros (nunca traduzir para inglês): contracts.status = ativo | inativo | suspenso | rascunho | encerrado; users.contract_status = ativo | inativo | suspenso; appointments.status = agendado | pendente | concluido | cancelado; invoices.status = pendente | pago | cancelado | em_atraso | parcial. \"Contrato ativo\" = status 'ativo'. O valor 'active' NÃO EXISTE — usar 'ativo'.",
          },
        },
      ],
    })

    console.log(
      '[migration 0128] agente-atendimento atualizado: dicionário de status explícito no prompt.',
    )
  },
  (app) => {
    // Down: sem reversão de prompt (a 0085 continua como estado anterior válido);
    // remove apenas a memória de domínio adicionada aqui.
    try {
      $ai.agents.deleteMemories(app, 'agente-atendimento', [
        {
          type: 'text',
          payload: {
            text: "Vilamaior Contabilidade. Valores exatos para filtros (nunca traduzir para inglês): contracts.status = ativo | inativo | suspenso | rascunho | encerrado; users.contract_status = ativo | inativo | suspenso; appointments.status = agendado | pendente | concluido | cancelado; invoices.status = pendente | pago | cancelado | em_atraso | parcial. \"Contrato ativo\" = status 'ativo'. O valor 'active' NÃO EXISTE — usar 'ativo'.",
          },
        },
      ])
    } catch (_) {}
  },
)
