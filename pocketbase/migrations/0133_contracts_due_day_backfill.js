/// <reference path="../pb_data/types.d.ts" />
// ITEM 7 (doc 16/12, rodada 22/12) — dia de vencimento real em cada contrato.
// Os 12 contratos ativos estavam todos com due_day = 0 e o gerador caia no
// fallback dia 10. Preenche por idempotência a partir de:
//   1. contracts.due_day atual (não sobrescreve se já 1-28);
//   2. users.contract_billing_day do cliente (se 1-28);
//   3. fallback 10.
// NÃO gera faturas — a geração de dezembro é passo do usuário.
migrate(
  (app) => {
    const contracts = app.findCollectionByNameOrId('contracts')
    const users = app.findCollectionByNameOrId('users')

    const ativos = app.findRecordsByFilter(contracts.id, 'status = {:st}', '', 0, 0, {
      st: 'ativo',
    })
    let filled = 0

    for (const c of ativos) {
      const cur = Math.floor(Number(c.get('due_day')) || 0)
      if (cur >= 1 && cur <= 28) continue

      let day = 0
      const clientId = String(c.get('client_id') || '')
      if (clientId) {
        try {
          const client = app.findRecordById(users.id, clientId)
          const billDay = Math.floor(Number(client.get('contract_billing_day')) || 0)
          if (billDay >= 1 && billDay <= 28) day = billDay
        } catch (_) {
          // cliente apagado/ausente: cai no fallback
        }
      }
      if (!(day >= 1 && day <= 28)) day = 10

      c.set('due_day', day)
      app.save(c)
      filled++
    }
  },
  (app) => {
    // Down: não reverter due_day preenchido (data derivada, sem valor original).
  },
)
