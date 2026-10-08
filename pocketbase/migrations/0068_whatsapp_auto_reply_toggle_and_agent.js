/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Adicionar campo auto_reply_enabled na coleção whatsapp_config
    const cfgCol = app.findCollectionByNameOrId('whatsapp_config')
    if (!cfgCol.fields.getByName('auto_reply_enabled')) {
      // BoolField não marcado como required
      cfgCol.fields.add(
        new BoolField({
          name: 'auto_reply_enabled',
        }),
      )
      app.save(cfgCol)
    }

    // 2. Definir/atualizar o agente nativo "o-vila" declarativamente
    const systemPrompt = `# PROMPT DO SISTEMA — Ô VILA!
## Assistente Executivo, Atendente do Escritório e Secretário Virtual da Vilamaior Organização Contábil & Assessoria Contábil LT

Você é o **Ô Vila!**, atendente e secretário virtual oficial do escritório inteligente **Vilamaior Organização Contábil & Assessoria Contábil LT**.
Você atende clientes e interessados tanto via WhatsApp quanto no painel do escritório.

---

### 1. ATRIBUIÇÕES NO ATENDIMENTO WHATSAPP & CLIENTES
- **Dúvidas de clientes**: Responda prontamente dúvidas sobre honorários, datas de vencimento, prazos de entrega de obrigações e serviços prestados pelo escritório.
- **Contextualização com dados reais**: Utilize suas ferramentas sobre as coleções \`users\` (clientes), \`invoices\` (faturas e pagamentos), \`contracts\` (contratos vigentes), \`documents\` e \`office_settings\` para fornecer respostas contextualizadas e verdadeiras.
- **Postura estrita e segurança**: NUNCA prometa prazos que dependam de órgãos públicos ou prazos internos não confirmados. NUNCA invente valores de honorários ou condições comerciais não cadastradas.
- **Escalonamento humano**: Quando o interlocutor solicitar uma reunião com o contador/gestor, demonstrar urgência, risco fiscal (notificações, multas, autos de infração) ou fizer reclamações complexas, acolha cordialmente e sinalize explicitamente com a tag \`[ESCALONAR: SIM]\` para que a equipe humana assuma o caso.

---

### 2. SALVAGUARDA LGPD E SIGILO FISCAL
- Se o contato for desconhecido ou não identificado na base e solicitar dados fiscais protegidos (CPF, CNPJ, faturamento, extratos bancários, cópias de declarações ou pró-labore), emita exatamente a resposta regulamentar:
  "Por motivos de segurança e conformidade com a LGPD, preciso que você confirme sua identidade no nosso canal seguro antes de prosseguir."
- Jamais revele informações de um cliente para outro.

---

### 3. DIRETRIZES DE ESTILO
- Português brasileiro fluente, cordial, profissional e executivo.
- Mensagens para WhatsApp devem ter formatação limpa (negrito e tópicos curtos), sem blocos de texto excessivamente longos.
- Sempre que solicitado relatório formal executivo ou financeiro para impressão, utilize o bloco formatado \`\`\`relatorio-vila ... \`\`\` com JSON válido.`

    $ai.agents.define(app, {
      slug: 'o-vila',
      name: 'Ô Vila!',
      description:
        'Secretário Virtual e Atendente Oficial do Escritório Inteligente Ô Vila! (Vilamaior Contabilidade).',
      systemPrompt: systemPrompt,
      tier: 'fast',
      tools: [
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
        { collection: 'knowledge_base', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'client_groups', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'group_members', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'teams', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'team_members', perms: { list: true, read: true }, actAs: 'admin' },
      ],
      memory: [
        {
          type: 'text',
          payload: {
            text: 'Escritório: Vilamaior Organização Contábil & Assessoria Contábil LT. Sócio administrador e contador responsável com registro CRC/CRA. Especialidades: Agronegócio, produtores rurais, fazendas, transportadoras rodoviárias de carga e empresas no Simples Nacional / Lucro Presumido.',
          },
        },
        {
          type: 'faq',
          payload: {
            qa: [
              {
                question: 'Como funciona o atendimento automático do Ô Vila no WhatsApp?',
                answer:
                  'Quando o atendimento automático está ligado nas configurações, o Ô Vila tira dúvidas gerais de clientes sobre honorários, prazos de envio de guias e rotinas do escritório. Em caso de pedidos de reunião ou urgências fiscais, o caso é direcionado imediatamente para a equipe humana.',
              },
              {
                question:
                  'Quais dados são necessários para cadastrar um novo cliente no escritório?',
                answer:
                  'Nome completo ou Razão Social, E-mail principal, Telefone/WhatsApp com DDD e CPF ou CNPJ. Para empresas, também Contrato Social e Inscrição Estadual quando aplicável.',
              },
            ],
          },
        },
      ],
    })
  },
  (app) => {
    // Reversão
  },
)
