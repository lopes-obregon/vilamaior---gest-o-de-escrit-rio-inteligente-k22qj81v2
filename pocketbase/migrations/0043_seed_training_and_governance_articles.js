migrate(
  (app) => {
    const kbCol = app.findCollectionByNameOrId('knowledge_base')

    // 1. Artigo de Treinamento: "Uso Avançado da Agenda e Tarefas (Kanban & Calendário)" com questionário de 5 perguntas
    try {
      const existingTraining = app.findRecordsByFilter(
        'knowledge_base',
        "title = 'Uso Avançado da Agenda e Tarefas (Kanban & Calendário)'",
        '-created',
        1,
        0,
      )
      if (existingTraining.length === 0) {
        const trainingRec = new Record(kbCol)
        trainingRec.set('title', 'Uso Avançado da Agenda e Tarefas (Kanban & Calendário)')
        trainingRec.set('category', 'Treinamento & Capacitação')
        trainingRec.set('tags', 'treinamento, agenda, kanban, sla, questionario, processos')
        trainingRec.set('last_reviewed_at', '2026-10-01 00:00:00.000Z')
        trainingRec.set(
          'content',
          `# Guia Operacional: Uso Avançado da Agenda e Tarefas (Kanban & Calendário)

Este treinamento é obrigatório para todos os contadores, analistas e assistentes da Vilamaior Contabilidade.

---

## 1. Módulo Agenda Inteligente
- **Pauta Obrigatória**: Nenhuma reunião interna ou com cliente pode ser cadastrada sem a especificação da pauta no campo de descrição. O sistema bloqueia compromissos sem pauta.
- **Detecção e Prevenção de Conflitos**: Ao preencher data de início e fim, o sistema analisa instantaneamente os compromissos ativos. Havendo sobreposição, exibe aviso em destaque com o compromisso concorrente e botão para aplicar automaticamente um horário livre sugerido (com buffer de 15 minutos).
- **Varredura Matinal**: Todos os dias às 07:00, o robô matinal do sistema notifica a gestão caso haja compromissos concorrentes agendados para a data.

---

## 2. Módulo de Tarefas e Kanban
- **Categorização por Tags**: Toda tarefa deve receber tags de contexto (ex.: #urgente, #contábil, #financeiro, #fiscal, #atendimento).
- **Régua de SLA**:
  - Dúvidas, atendimentos e tickets do WhatsApp: **SLA de até 48 horas**.
  - Análises técnicas, planejamento fiscal e contabilidade: **SLA de até 72 horas**.
- **Filtros Rápidos**: Utilize os botões no topo do Kanban para filtrar instantaneamente tarefas urgentes, fiscais ou contábeis.
- **Auditoria Semanal**: O sistema emite notificação semanal aos gestores com a relação das tarefas pendentes que ultrapassaram o tempo limite de SLA.

---

## 3. Questionário Pós-Treinamento (5 Perguntas)

**Pergunta 1: É permitido agendar um compromisso sem preencher a pauta da reunião?**
- *Resposta Correta:* Não. A pauta é de preenchimento obrigatório para garantir o preparo prévio de todos os envolvidos.

**Pergunta 2: O que acontece quando o sistema detecta sobreposição de horário na Agenda?**
- *Resposta Correta:* É exibido um alerta de conflito detalhando o evento concorrente e é fornecida uma sugestão de horário livre imediatamente utilizável com um clique.

**Pergunta 3: Qual é o SLA padrão para demandas de dúvidas e atendimento de clientes?**
- *Resposta Correta:* Prazo máximo de 48 horas úteis a partir da criação da tarefa.

**Pergunta 4: Qual é o SLA padrão para tarefas de análises contábeis e fiscais aprofundadas?**
- *Resposta Correta:* Prazo máximo de 72 horas úteis.

**Pergunta 5: Como mensagens de dúvida recebidas no WhatsApp são integradas às tarefas do escritório?**
- *Resposta Correta:* O webhook cria automaticamente uma tarefa vinculada ao cliente, com a tag #atendimento e o contexto da conversa gravado em JSON.`,
        )
        app.save(trainingRec)
      }
    } catch (err) {
      console.log('Erro ao criar artigo de treinamento:', err)
    }

    // 2. Artigo de Governança: "Política de Governança, Controle de Permissões & LGPD no Escritório"
    try {
      const existingGov = app.findRecordsByFilter(
        'knowledge_base',
        "title = 'Política de Governança, Controle de Permissões & LGPD no Escritório'",
        '-created',
        1,
        0,
      )
      if (existingGov.length === 0) {
        const govRec = new Record(kbCol)
        govRec.set('title', 'Política de Governança, Controle de Permissões & LGPD no Escritório')
        govRec.set('category', 'Governança & LGPD')
        govRec.set('tags', 'governanca, lgpd, permissoes, seguranca, compliance, contratos')
        govRec.set('last_reviewed_at', '2026-10-01 00:00:00.000Z')
        govRec.set(
          'content',
          `# Política de Governança, Controle de Permissões & LGPD no Escritório

## 1. Princípios Gerais e Fundamentos
A Vilamaior Contabilidade adota política rigorosa de sigilo fiscal, proteção de dados pessoais (Lei Geral de Proteção de Dados - Lei nº 13.709/2018) e segregação de funções operacionais.

---

## 2. Controle de Permissões e Regras de Acesso à API
- **Contratos (\`contracts\`)**:
  - Exclusão permitida estritamente para administradores (\`role = admin\`).
  - Criação e edição permitidas apenas para gestores (\`admin\`, \`contador\`) e responsável direto pelo contrato.
  - Clientes têm visualização restrita exclusivamente aos seus próprios contratos.
- **Equipes e Estrutura Organizacional (\`teams\` & \`team_members\`)**:
  - Modificações de estrutura e gestão de membros restritas aos gestores e contadores.
  - Colaboradores externos ou clientes não possuem visualização da matriz interna de equipes.

---

## 3. Diretrizes de Atendimento e Salvaguardas LGPD
- **Canal WhatsApp e Atendimento Remoto**:
  - Remetentes não autenticados que solicitarem extratos, declarações de IR, folha de pagamento, pró-labore ou faturamento recebem recusa padronizada imediata:
    *"Por motivos de segurança e conformidade com a LGPD, preciso que você confirme sua identidade no nosso canal seguro antes de prosseguir."*
  - O envio de relatórios e dados sensíveis ocorre exclusivamente por meio do Portal do Cliente autenticado.

---

## 4. Curadoria Contínua da Base de Conhecimento
- Todos os artigos devem conter tags indexáveis e registrar a data da última revisão no campo \`last_reviewed_at\`.
- Revisão mensal obrigatória conduzida pelos gestores para manter as orientações fiscais e societárias atualizadas perante a legislação vigente.`,
        )
        app.save(govRec)
      }
    } catch (err) {
      console.log('Erro ao criar artigo de governança:', err)
    }
  },
  (app) => {
    try {
      const kbs = app.findRecordsByFilter(
        'knowledge_base',
        "title = 'Uso Avançado da Agenda e Tarefas (Kanban & Calendário)' || title = 'Política de Governança, Controle de Permissões & LGPD no Escritório'",
        '-created',
        10,
        0,
      )
      for (let i = 0; i < kbs.length; i++) app.delete(kbs[i])
    } catch (_) {}
  },
)
