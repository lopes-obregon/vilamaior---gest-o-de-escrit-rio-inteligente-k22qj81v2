/// <reference path="../pb_data/types.d.ts" />
// OV-04: persistência do histórico de conversas do Ô Vila (listar/retomar conversas anteriores).
// As mensagens são gravadas pelo cliente após cada resposta do stream; os endpoints
// o-vila-chats usam esta coleção como fallback/merge quando a memória nativa do agente
// não devolve a conversa. Falha de gravação nunca quebra o chat (try/catch no cliente).
migrate(
  (app) => {
    const collection = new Collection({
      type: 'base',
      name: 'ai_chat_messages',
      listRule:
        'user_id = @request.auth.id || @request.auth.role = "admin" || @request.auth.role = "contador" || @request.auth.role = "staff" || @request.auth.role = "employee"',
      viewRule:
        'user_id = @request.auth.id || @request.auth.role = "admin" || @request.auth.role = "contador" || @request.auth.role = "staff" || @request.auth.role = "employee"',
      createRule: '@request.auth.id != ""',
      updateRule: null,
      deleteRule: '@request.auth.role = "admin"',
      fields: [
        {
          name: 'id',
          type: 'text',
          primary: true,
          autogeneratePattern: '[a-z0-9]{15}',
          hidden: false,
          max: 15,
          pattern: '',
          pk: true,
        },
        {
          name: 'conversation_id',
          type: 'text',
          required: true,
          hidden: false,
          max: 64,
          pattern: '',
        },
        { name: 'agent_slug', type: 'text', hidden: false, max: 64, pattern: '' },
        {
          name: 'role',
          type: 'select',
          required: true,
          hidden: false,
          maxSelect: 1,
          values: ['user', 'assistant'],
        },
        { name: 'content', type: 'text', required: true, hidden: false, maxSize: 200000 },
        {
          name: 'user_id',
          type: 'relation',
          required: true,
          hidden: false,
          maxSelect: 1,
          collectionId: '_pb_users_auth_',
          cascadeDelete: true,
          minSelect: 0,
        },
        { name: 'created', type: 'autodate', onCreate: true, hidden: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true, hidden: false },
      ],
      indexes: [
        'CREATE INDEX idx_ai_chat_messages_conv ON ai_chat_messages (conversation_id, created)',
        'CREATE INDEX idx_ai_chat_messages_user ON ai_chat_messages (user_id)',
        'CREATE INDEX idx_ai_chat_messages_agent ON ai_chat_messages (agent_slug)',
      ],
    })
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('ai_chat_messages')
    app.delete(collection)
  },
)
