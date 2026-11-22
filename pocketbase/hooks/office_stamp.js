/// <reference path="../pb_data/types.d.ts" />
// office_stamp.js — P10.1: todo registro novo nas coleções operacionais recebe o
// escritorio_id do USUÁRIO LOGADO automaticamente (servidor é a fonte da verdade).
// PONTO-CHAVE: usa onRecordCreateRequest — roda ANTES da validação e das regras de
// API, exatamente onde o campo exigido pelo servidor ainda pode ser preenchido.
// (Em onRecordCreate a validação já rodou e a criação já falhou com 400.)
// Best-effort: sem usuário logado (rotinas/hooks), não altera nada.
// Nota: single quotes nos filtros (regra permanente do projeto).

const COLECOES_STAMP = [
  'contracts',
  'invoices',
  'transactions',
  'documents',
  'tasks',
  'appointments',
  'users',
]

for (const nome of COLECOES_STAMP) {
  onRecordCreateRequest((e) => {
    try {
      const atual = String(e.record.get('escritorio_id') || '')
      if (atual) return e.next()
      let auth = e.auth
      if (!auth) {
        try {
          auth = e.requestInfo().auth
        } catch (_) {
          auth = null
        }
      }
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
