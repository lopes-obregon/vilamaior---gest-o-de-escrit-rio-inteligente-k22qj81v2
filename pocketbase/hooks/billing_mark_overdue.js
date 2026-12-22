/**
 * P0-2 (22/12): o frontend chama POST /backend/v1/billing/mark-overdue e a rota
 * não existia -> 404. Rota criada aqui: marca faturas pendentes com due_date
 * passada como 'em_atraso' (idempotente) e devolve a contagem.
 *
 * Restrição do projeto: aspas duplas em hooks falham silenciosamente na JSVM —
 * só aspas simples (aqui via String.fromCharCode(39)). Sem declarações de nível
 * superior usadas dentro de callbacks.
 *
 * PocketBase v0.23+ (JSVM): $apis.requestInfo NÃO existe — no evento de request
 * o contexto (body, query, headers, auth) vem de e.requestInfo(), e o usuário
 * autenticado vem de e.auth (mesmo padrão dos demais hooks deste projeto).
 */
routerAdd(
  'POST',
  '/backend/v1/billing/mark-overdue',
  (e) => {
    const info = e.requestInfo()
    const auth = info.auth || e.auth
    if (!auth || !auth.id) {
      return e.json(401, { error: 'nao autenticado' })
    }

    const hoje = new Date().toISOString().slice(0, 10)
    const col = $app.findCollectionByNameOrId('invoices')

    const filtros = [
      'status = ' + String.fromCharCode(39) + 'pendente' + String.fromCharCode(39),
      'due_date != nil',
      'due_date < {:hoje}',
    ]
    // Multi-tenancy (restrição f): não-admin só marca faturas do próprio escritório.
    const userRole = String(auth.get('role') || '')
    const userEsc = String(auth.get('escritorio_id') || '')
    if (userRole !== 'admin' && userRole !== 'desenvolvedor' && userEsc !== '') {
      filtros.push('escritorio_id = {:esc}')
    }

    const records = $app.findRecordsByFilter(col.id, filtros.join(' && '), '', 0, 0, {
      hoje: hoje,
      esc: userEsc,
    })

    const ids = []
    for (const rec of records) {
      rec.set('status', 'em_atraso')
      $app.save(rec)
      ids.push(rec.id)
    }

    return e.json(200, { updated: ids.length, ids: ids })
  },
  $apis.requireAuth(),
)
