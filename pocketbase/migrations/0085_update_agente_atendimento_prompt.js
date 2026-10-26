/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Expandir status de whatsapp_messages para permitir 'identificado'
    try {
      const msgCol = app.findCollectionByNameOrId('whatsapp_messages')
      const statusField = msgCol.fields.getByName('status')
      if (statusField) {
        const currentVals = Array.isArray(statusField.values) ? statusField.values : []
        if (!currentVals.includes('identificado')) {
          statusField.values = [...currentVals, 'identificado']
          statusField.maxSelect = 1
          app.save(msgCol)
        }
      }
    } catch (colErr) {
      console.warn('[migration_0085] Aviso ao atualizar campo status:', colErr)
    }

    // 2. ATUALIZAR O AGENTE DE ATENDIMENTO INICIAL (ROTEADOR)
    // Incorpora estritamente as diretrizes de roteamento, fluxo de agendamento rápido
    // e regras rígidas de LGPD sem repetição consecutiva e sem travar em cadastros longos.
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
            text: 'Vilamaior Contabilidade. Agente de Atendimento Inicial: recepção cordial, agendamento rápido de reuniões sem exigir cadastro longo, acolhimento imediato ao fornecer dados (status IDENTIFICADO) e roteamento de operações.',
          },
        },
      ],
    })
  },
  (app) => {
    // Reversão
  },
)
