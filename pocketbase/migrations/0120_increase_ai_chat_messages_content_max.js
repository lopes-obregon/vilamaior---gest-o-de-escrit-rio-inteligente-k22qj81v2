/// <reference path="../pb_data/types.d.ts" />
// ITEM 1 (pacote 0.0.258): respostas longas do Ô Vila se perdiam — o campo
// `content` de ai_chat_messages tinha max 5000 na base real (prova em logs:
// "[o-vila-stream] ERRO ao gravar resposta do assistente ... Must be no more
// than 5000 character(s)"), e o 500 derrubava o turno inteiro. Eleva o max
// para 100000. Idempotente: se o campo já estiver em 100000, regravar é no-op.
// Os hooks (o_vila_chat_stream / o_vila_assistant_persist) ganham chunking
// defensivo independente desta migration — base antiga nunca perde texto.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('ai_chat_messages')
    const contentField = col.fields.getByName('content')
    if (contentField) {
      contentField.max = 100000
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('ai_chat_messages')
    const contentField = col.fields.getByName('content')
    if (contentField) {
      contentField.max = 5000
      app.save(col)
    }
  },
)
