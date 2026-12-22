// Migration 0136 — campos de conferência na coleção ordens_servico
//
// Corrige o bug do teste 16/12 (OS-2026-079643 "Aguardando 2ª conferência"
// sem 1ª conferência feita): registra QUANDO cada conferência ocorreu e o
// hook de update usa conferencia_1_em para bloquear o salto para a 2ª.

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('ordens_servico')
    col.fields.add(new BoolField({ name: 'conferencia_1_feita' }))
    col.fields.add(new TextField({ name: 'conferencia_1_em', max: 40 }))
    col.fields.add(new TextField({ name: 'conferencia_2_em', max: 40 }))
    col.fields.add(new TextField({ name: 'conferencia_1_por', max: 120 }))
    col.fields.add(new TextField({ name: 'conferencia_2_por', max: 120 }))
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('ordens_servico')
    col.fields.removeByName('conferencia_1_feita')
    col.fields.removeByName('conferencia_1_em')
    col.fields.removeByName('conferencia_2_em')
    col.fields.removeByName('conferencia_1_por')
    col.fields.removeByName('conferencia_2_por')
    app.save(col)
  },
)
