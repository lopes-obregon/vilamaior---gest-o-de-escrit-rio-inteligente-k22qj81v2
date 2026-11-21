/// <reference path="../pb_data/types.d.ts" />
// office_stamp.js — Fase 1 multi-escritório: todo registro novo nas coleções
// operacionais recebe o escritorio_id do USUÁRIO LOGADO automaticamente
// (servidor é a fonte da verdade; o frontend pode até mandar, aqui garante).
// Best-effort: se o usuário não tiver escritorio_id, segue o fluxo atual
// (um único escritório na base → o hook também não adivinha).
// Nota: single quotes nos filtros (regra permanente do projeto).

const COLECOES_STAMP = [
  'contracts',
  'invoices',
  'transactions',
  'documents',
  'tasks',
  'appointments',
]

for (const nome of COLECOES_STAMP) {
  onRecordCreate((e) => {
    try {
      if (e.record.get('escritorio_id')) return e.next()
      const auth = e.requestInfo().auth
      if (!auth || !auth.id) return e.next()
      const escritorioId = String(auth.get('escritorio_id') || '')
      if (!escritorioId) return e.next()
      e.record.set('escritorio_id', escritorioId)
    } catch (err) {
      console.warn(
        '[office-stamp] ' +
          nome +
          ': falha ao carimbar escritorio_id — ' +
          String(err && err.message),
      )
    }
    return e.next()
  }, nome)
}
