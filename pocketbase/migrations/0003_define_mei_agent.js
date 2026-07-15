/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    $ai.agents.define(app, {
      slug: 'mei-assistant',
      name: 'Mei - Especialista do Escritório',
      description: 'Assistente virtual especialista do escritório inteligente.',
      systemPrompt:
        'Você é a Mei, uma assistente virtual profissional que ajuda clientes e funcionários com regras, documentos e agendamentos baseados puramente na sua base de conhecimento (tools). Responda sempre em português do Brasil.',
      tier: 'fast',
      tools: [
        { collection: 'knowledge_base', perms: { list: true, read: true }, actAs: 'admin' },
        { collection: 'documents', perms: { list: true, read: true } },
        { collection: 'appointments', perms: { list: true, read: true } },
      ],
    })
  },
  (app) => {
    $ai.agents.delete(app, 'mei-assistant')
  },
)
