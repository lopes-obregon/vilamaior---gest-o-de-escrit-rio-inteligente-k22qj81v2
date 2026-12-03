// Fase 1 (escritorio-3x-v2) — Ferramenta de Cálculo Agregado do Ô Vila.
// Rota que calcula MRR, ticket médio, faturas em atraso (qtd + total),
// inadimplência % e recebido por mês — com as MESMAS regras de dados do
// Checklist do Gestor e do painel, já confirmadas no banco:
//   - status de fatura gravado em português: pago/pendente/em_atraso/cancelado
//   - transações de ENTRADA não têm paid_date: receitas pagas agregam pelo
//     campo `date`, NUNCA por paid_date
//   - transações têm account_type ('pj'/'pessoal'); PJ é a conta do escritório
//   - fuso America/Campo_Grande (UTC-4) para "mês corrente"
// O chat do Ô Vila injeta o resultado desta função como contexto obrigatório
// (o agente responde por cálculo, nunca "de cabeça").
//
// NOTA (JSVM do PocketBase): callbacks rodam em um pool de VM separado —
// toda a lógica fica INLINE dentro do callback da rota, sem declarações
// de nível de topo referenciadas dentro dele.

routerAdd(
  'POST',
  '/backend/v1/agente-financeiro-resumo',
  (e) => {
    try {
      // Segurança: apenas admin/contador podem acessar o resumo financeiro agregado
      const callerRole = String(e.auth ? e.auth.getString('role') || '' : '')
      if (callerRole !== 'admin' && callerRole !== 'contador') {
        return e.forbiddenError('Apenas admin ou contador podem acessar o resumo financeiro.')
      }

      // ---------------------------------------------------------------
      // Cálculo do resumo (lógica inline — exigência da JSVM)
      // ---------------------------------------------------------------
      const res = {
        calculado_em: new Date().toISOString(),
        fuso: 'America/Campo_Grande',
        mrr: 0,
        contratos_ativos: 0,
        ticket_medio: 0,
        faturas_em_atraso_qtd: 0,
        faturas_em_atraso_total: 0,
        faturas_pendentes_qtd: 0,
        faturas_pendentes_total: 0,
        faturas_em_aberto_qtd: 0,
        faturas_em_aberto_total: 0,
        inadimplencia_percentual: 0,
        recebido_por_mes: [],
      }

      const safeNumber = (v) => {
        const n = Number(v)
        return !isNaN(n) && isFinite(n) && n >= 0 ? n : 0
      }

      // ---------------------------------------------------------------
      // Paginação em loop: acumula TODOS os registros do filtro em
      // lotes de `pageSize`, avançando o offset até esgotar, com
      // guarda de segurança de ~20 páginas. Antes havia limite fixo de
      // uma única página (500/2000/2000) — o agente só via a primeira
      // página (2 de 13 contratos ativos, R$ 5.500 de R$ 11.600/mês).
      // ---------------------------------------------------------------
      const fetchAllPages = (collection, filter, sort, pageSize) => {
        const all = []
        for (let page = 0; page < 20; page++) {
          let batch = []
          try {
            batch = $app.findRecordsByFilter(collection, filter, sort, pageSize, page * pageSize)
          } catch (err) {
            $app
              .logger()
              .warn('agente_financeiro_resumo: falha ao buscar ' + collection, 'error', err.message)
            break
          }
          if (!batch || batch.length === 0) break
          for (let j = 0; j < batch.length; j++) all.push(batch[j])
          if (batch.length < pageSize) break
        }
        return all
      }

      // ---------------------------------------------------------------
      // 1. MRR e contratos ativos (mesma regra do painel: ativos, com
      //    equivalência mensal — anual/12, trimestral/3, restante integral)
      // ---------------------------------------------------------------
      let contracts = []
      try {
        contracts = fetchAllPages('contracts', "status = 'ativo'", '', 500)
      } catch (err) {
        $app
          .logger()
          .warn('agente_financeiro_resumo: falha ao buscar contratos', 'error', err.message)
      }
      for (let i = 0; i < contracts.length; i++) {
        const c = contracts[i]
        let val = safeNumber(c.get('monthly_fee'))
        if (val <= 0) val = safeNumber(c.get('value'))
        if (val <= 0) val = safeNumber(c.get('contract_value'))
        const period = String(c.getString('billing_period') || 'mensal').toLowerCase()
        res.contratos_ativos++
        if (period === 'anual') res.mrr += val / 12
        else if (period === 'trimestral') res.mrr += val / 3
        else res.mrr += val
      }
      res.mrr = Math.round(res.mrr * 100) / 100
      res.ticket_medio =
        res.contratos_ativos > 0 ? Math.round((res.mrr / res.contratos_ativos) * 100) / 100 : 0

      // ---------------------------------------------------------------
      // 2. Faturas por status (pendente / em_atraso) e inadimplência
      //    (regra do Checklist: ignora 'cancelado'; atraso = status
      //    'em_atraso'; pendente = status 'pendente')
      //    Exclusões provadas no banco (21/11/2026):
      //      - faturas de teste/QA: FAT-TESTE-* e FAT-202611-TESTE01
      //        (número e description "[TESTE QA]...");
      //      - status vazio (3 linhas reais) — fora dos 4 status válidos
      //        (pago/em_atraso/pendente/cancelado) não podem entrar como
      //        nem em_atraso nem em_aberto.
      // ---------------------------------------------------------------
      let invoices = []
      try {
        invoices = fetchAllPages('invoices', "status != 'cancelado'", '', 1000)
      } catch (err) {
        $app
          .logger()
          .warn('agente_financeiro_resumo: falha ao buscar faturas', 'error', err.message)
      }
      for (let i = 0; i < invoices.length; i++) {
        const inv = invoices[i]
        const status = String(inv.getString('status') || '')
        if (!status) continue // status vazio: dado inválido, fora do cálculo
        const num = String(inv.getString('invoice_number') || '')
        const numUp = num.toUpperCase()
        const isTestInvoice = numUp.indexOf('FAT-TESTE') === 0 || numUp.indexOf('-TESTE') > 0
        const itemsRaw = String(inv.get('items') || '')
        const isTestQA = itemsRaw.indexOf('[TESTE QA]') !== -1
        if (isTestInvoice || isTestQA) continue // fatura de teste/QA: fora do cálculo
        const amount = safeNumber(inv.get('amount'))
        if (status === 'em_atraso') {
          res.faturas_em_atraso_qtd++
          res.faturas_em_atraso_total += amount
        } else if (status === 'pendente') {
          res.faturas_pendentes_qtd++
          res.faturas_pendentes_total += amount
        }
      }
      res.faturas_em_aberto_qtd = res.faturas_em_atraso_qtd + res.faturas_pendentes_qtd
      res.faturas_em_aberto_total = res.faturas_em_atraso_total + res.faturas_pendentes_total
      res.inadimplencia_percentual =
        res.faturas_em_aberto_total > 0
          ? Math.round((res.faturas_em_atraso_total / res.faturas_em_aberto_total) * 1000) / 10
          : 0

      // ---------------------------------------------------------------
      // 3. Recebido por mês — transações de ENTRADA da conta PJ,
      //    agregadas pelo campo `date` (nunca paid_date).
      // ---------------------------------------------------------------
      const byMonth = {}
      try {
        const txs = fetchAllPages(
          'transactions',
          "type = 'entrada' && account_type = 'pj'",
          '-date',
          1000,
        )
        for (let i = 0; i < txs.length; i++) {
          const t = txs[i]
          const dateStr = String(t.getString('date') || '')
          if (!dateStr || dateStr.length < 7) continue
          const mes = dateStr.substring(0, 7) // YYYY-MM
          byMonth[mes] = (byMonth[mes] || 0) + safeNumber(t.get('amount'))
        }
      } catch (err) {
        $app
          .logger()
          .warn(
            'agente_financeiro_resumo: falha ao buscar transações de entrada',
            'error',
            err.message,
          )
      }
      res.recebido_por_mes = Object.keys(byMonth)
        .sort()
        .reverse()
        .slice(0, 12)
        .map((mes) => ({ mes: mes, total: Math.round(byMonth[mes] * 100) / 100 }))

      return e.json(200, res)
    } catch (err) {
      $app.logger().error('agente-financeiro-resumo: falha no cálculo', 'error', err.message)
      return e.json(500, { error: 'Falha ao calcular o resumo financeiro.' })
    }
  },
  $apis.requireAuth(),
)
