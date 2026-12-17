import type { VistaMetrics } from '@/services/vista-metrics'

/**
 * Roteiro da Rotina do Dia — do primeiro relatório da manhã até o
 * fechamento das portas. Duas variações:
 *  - 'socio-unico': o sócio executa tudo sozinho;
 *  - 'equipe': sócios + funcionários, cada etapa com papel responsável
 *    (users.role: admin = sócio/gestor, contador = contabilidade;
 *    atendimento/agenda pode ser assumido por quem estiver de plantão).
 *
 * Cada etapa tem um prompt para o Ô Vila (agente nativo 'o-vila', via
 * integração existente — sem endpoint novo): a dica contextual da etapa.
 */

export type RotinaScenario = 'socio-unico' | 'equipe'

export type RotinaPapel = 'admin' | 'contador' | 'qualquer'

export interface RotinaEtapa {
  id: string
  titulo: string
  descricao: string
  /** Rota real do sistema para executar a etapa. */
  rota: string
  /** Papéis que podem marcar a etapa (modo equipe). */
  papeis: RotinaPapel[]
  /** Rótulo do papel responsável no modo equipe. */
  papelLabel: string
  /** Momento do dia: abertura, meio, fechamento. */
  momento: 'abertura' | 'meio' | 'fechamento'
  /** Prompt enviado ao Ô Vila quando a etapa é aberta. */
  promptOvila: string
}

export const ROTINA_SCENARIO_LABEL: Record<RotinaScenario, string> = {
  'socio-unico': 'Sócio único — você executa tudo',
  equipe: 'Sócios + funcionários — cada etapa com seu responsável',
}

function fmtBRL(v: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0)
}

export function buildRotinaDoDia(
  scenario: RotinaScenario,
  metrics: VistaMetrics | null,
): RotinaEtapa[] {
  const pendentes = metrics?.faturasPendentes ?? 0
  const pendentesValor = metrics?.faturasPendentesValor ?? 0
  const vencidas = metrics?.faturasVencidas ?? 0
  const vencidasValor = metrics?.faturasVencidasValor ?? 0
  const compromissos = metrics?.compromissosHoje ?? 0
  const docsVencendo = metrics?.documentosVencendo ?? 0
  const tarefas = metrics?.tarefasAbertas ?? 0
  const contratos = metrics?.contratosAtivos ?? 0

  const resumoManha = [
    `faturas pendentes: ${pendentes} (${fmtBRL(pendentesValor)})`,
    `vencidas: ${vencidas} (${fmtBRL(vencidasValor)})`,
    `compromissos de hoje: ${compromissos}`,
    `documentos vencendo em 30 dias: ${docsVencendo}`,
    `tarefas em aberto: ${tarefas}`,
    `contratos ativos: ${contratos}`,
  ].join(', ')

  const etapas: RotinaEtapa[] = [
    {
      id: 'abertura-relatorio',
      titulo: 'Abrir o escritório e ler o primeiro relatório do dia',
      descricao: `Resumo da manhã — ${resumoManha}.`,
      rota: '/assistente',
      papeis: ['admin', 'contador'],
      papelLabel: 'Sócio',
      momento: 'abertura',
      promptOvila:
        'Bom dia! Estou abrindo o escritório. Me dê o resumo do dia: o que vence hoje, quais faturas estão vencidas, quais compromissos tenho na agenda hoje e o que não pode ficar pendente ao fim do dia. Seja direto e traga números quando puder.',
    },
    {
      id: 'abertura-agenda',
      titulo: 'Conferir a agenda do dia e confirmar compromissos',
      descricao:
        compromissos > 0
          ? `Você tem ${compromissos} compromisso(s) hoje. Confirme horários e prepare o material de cada reunião.`
          : 'Sem compromissos na agenda hoje — aproveite para adiantar pendências.',
      rota: '/agenda',
      papeis: ['admin', 'contador'],
      papelLabel: scenario === 'equipe' ? 'Atendimento / Sócio' : 'Você',
      momento: 'abertura',
      promptOvila:
        'Me ajude a organizar a agenda de hoje: liste os compromissos, sugira os lembretes de WhatsApp para os clientes e me diga se há conflitos de horário.',
    },
    {
      id: 'meio-cobrancas',
      titulo: 'Rodada de cobranças — faturas pendentes e vencidas',
      descricao:
        vencidas > 0
          ? `Há ${vencidas} fatura(s) vencida(s) (${fmtBRL(vencidasValor)}) e ${pendentes} pendente(s) no total (${fmtBRL(pendentesValor)}). Envie lembretes e registre pagamentos.`
          : `Há ${pendentes} fatura(s) pendente(s) (${fmtBRL(pendentesValor)}). Envie lembretes de vencimento próximo.`,
      rota: '/financeiro',
      papeis: ['admin', 'contador'],
      papelLabel: 'Financeiro / Contador',
      momento: 'meio',
      promptOvila:
        'Me ajude com a rodada de cobranças: liste as faturas vencidas em ordem de valor, sugira a mensagem de WhatsApp para cada cliente e explique como baixar os pagamentos no Financeiro.',
    },
    {
      id: 'meio-documentos',
      titulo: 'Conferir documentos e obrigações vencendo',
      descricao:
        docsVencendo > 0
          ? `${docsVencendo} documento(s) vencem nos próximos 30 dias. Separe o que depende de cliente e o que é interno.`
          : 'Nenhum documento vencendo nos próximos 30 dias — boa!',
      rota: '/documentos',
      papeis: ['admin', 'contador'],
      papelLabel: 'Contador',
      momento: 'meio',
      promptOvila:
        'Quais documentos e obrigações estão vencendo? Me diga quais dependem de documento do cliente (para eu pedir por WhatsApp) e quais eu mesmo resolvo no sistema.',
    },
    {
      id: 'meio-tarefas',
      titulo: 'Passar pelo quadro de tarefas da equipe',
      descricao:
        tarefas > 0
          ? `${tarefas} tarefa(s) em aberto. Priorize, redistribua ou conclua o que for rápido.`
          : 'Quadro de tarefas limpo — nada em aberto.',
      rota: '/tarefas',
      papeis: ['admin', 'contador'],
      papelLabel: scenario === 'equipe' ? 'Sócio + equipe' : 'Você',
      momento: 'meio',
      promptOvila:
        'Olhando as tarefas em aberto, qual a prioridade de hoje? Me sugira uma ordem considerando prazos de clientes e o impacto no faturamento.',
    },
    {
      id: 'meio-cadastros',
      titulo: 'Cadastros do dia (clientes, contratos, serviços)',
      descricao: `Contratos ativos: ${contratos}. Cadastre novos clientes/contratos que chegaram e mantenha os dados atualizados.`,
      rota: '/contratos',
      papeis: ['admin', 'contador'],
      papelLabel: 'Sócio / Atendimento',
      momento: 'meio',
      promptOvila:
        'Me guie no cadastro de um cliente novo e na criação do contrato dele: quais campos são obrigatórios, como gerar as faturas recorrentes e como enviar o contrato para assinatura.',
    },
    {
      id: 'fechamento-baixa',
      titulo: 'Fechamento: conferir o que foi baixado hoje',
      descricao:
        'Revise pagamentos recebidos, faturas baixadas e transações lançadas no dia. Nada de valor alto pode ter ficado sem registro.',
      rota: '/financeiro',
      papeis: ['admin', 'contador'],
      papelLabel: 'Financeiro / Contador',
      momento: 'fechamento',
      promptOvila:
        'É hora de fechar o dia: me diga o que foi baixado hoje, o que ficou pendente e se alguma fatura de valor alto ainda está sem registro de pagamento.',
    },
    {
      id: 'fechamento-amanha',
      titulo: 'Preparar amanhã: pendências e compromissos',
      descricao:
        'Anote o que ficou para amanhã, confirme os compromissos da manhã e deixe as cobranças programadas.',
      rota: '/agenda',
      papeis: ['admin', 'contador'],
      papelLabel: scenario === 'equipe' ? 'Sócio + equipe' : 'Você',
      momento: 'fechamento',
      promptOvila:
        'Me ajude a preparar amanhã: liste as pendências de hoje, os compromissos da manhã e sugira as cobranças que devo programar.',
    },
    {
      id: 'fechamento-portas',
      titulo: 'Fechar as portas — checklist final',
      descricao:
        'Confira: caixa conferido, sistema salvo, e-mails/notificações enviadas, equipamentos desligados e local trancado.',
      rota: '/assistente',
      papeis: ['admin'],
      papelLabel: 'Sócio',
      momento: 'fechamento',
      promptOvila:
        'Checklist de fechamento: me passe a lista final (caixa, notificações, backup, segurança) e me avise se algo de hoje ficou inacabado e não pode esperar amanhã.',
    },
  ]

  return etapas
}
