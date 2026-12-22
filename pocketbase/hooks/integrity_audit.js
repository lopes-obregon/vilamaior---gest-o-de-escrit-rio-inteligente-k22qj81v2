/// <reference path="../pb_data/types.d.ts" />
/**
 * Hook: Auditoria de Integridade de Dados (cron diário, 06:30 America/Campo_Grande)
 *
 * O sistema já viveu anomalias reais de integridade: escritório duplicado criado
 * por backfill (id i33ad3lxmk19snz), dados misturados PF×PJ (account_type vazio),
 * contrato com valor negativo (FINANCE PROJETOS, R$ -0,01) e dono de escritório
 * com is_active=false. Este job é a resposta permanente: roda TODO DIA e verifica
 * se uma situação parecida voltou a existir.
 *
 * PRINCÍPIO: a rotina é APENAS LEITORA + ALERTAS. Nenhuma alteração de dados de
 * negócio é feita aqui — o único registro gravado é um alerta na coleção
 * `notifications` (user_id do admin, type='integrity'), que é o canal de leitura
 * do frontend. Nunca apaga, nunca reponta, nunca corrige registro de negócio.
 *
 * CORREÇÃO 0.0.255 (causa raiz do GoError "cannot be blank"): `notifications`
 * tem DOIS campos obrigatórios — user_id (relation) e message (text). Quando a
 * rotina montava o alerta com valor undefined/null (ou destinatário vazio), o
 * $app.save() explodia com "cannot be blank" e o job inteiro falhava. Agora:
 *  - user_id e message recebem GUARD com fallback seguro (sempre string não-vazia);
 *  - alerta sem ids ou sem destinatário válido é PULADO (nunca monta record vazio);
 *  - "nenhuma anomalia" termina sem criar notificação nenhuma.
 *
 * Anti-spam: um alerta só é gravado se ainda NÃO existir alerta em aberto
 * (não lido) do MESMO tipo, mesmo destinatário e MESMO conjunto de ids — rodar
 * 2× seguidas não duplica nada. Alerta dispensado (read=true) pode reaparecer
 * no dia seguinte de propósito, se a anomalia persistir.
 *
 * Log: UMA linha de resumo por execução ("Auditoria: N anomalias novas, M em
 * aberto") — nada por item (regra do projeto contra ruído de logs).
 *
 * Trigger manual (ops): POST /backend/v1/integrity-audit/run (requireAuth) —
 * executa a MESMA função do cron, para prova em runtime sem esperar 06:30.
 */

// JSVM: nenhuma variável top-level é referenciada DENTRO dos callbacks
// (limitação conhecida do PocketBase JSVM) — a lógica vive em UMA função
// publicada em globalThis, chamada pelo cron e pela rota de trigger manual.
globalThis.__runIntegrityAudit = function () {
  const alerts = [] // { type, severity, message, ids }

  // ================================================================
  // 1. ESCRITÓRIOS DUPLICADOS
  // ================================================================
  let escritorios = []
  try {
    escritorios = $app.findRecordsByFilter('escritorios', '', '', 200, 0)
  } catch (err) {
    console.log('[integrity_audit] erro ao ler escritorios:', err)
  }

  const byDono = {}
  const byDoc = {}
  for (const e of escritorios) {
    const dono = e.getString('dono_usuario_id')
    if (dono) {
      if (!byDono[dono]) byDono[dono] = []
      byDono[dono].push(e)
    }
    const doc = e.getString('cnpj') || e.getString('cpf')
    if (doc) {
      if (!byDoc[doc]) byDoc[doc] = []
      byDoc[doc].push(e)
    }
  }

  const duplicateOfficeIds = new Set()
  for (const dono in byDono) {
    if (byDono[dono].length > 1) {
      const ids = byDono[dono].map((e) => e.id)
      ids.forEach((id) => duplicateOfficeIds.add(id))
      const nomes = byDono[dono]
        .map((e) => `${e.getString('nome') || '(sem nome)'} [${e.id}] (${e.getString('status')})`)
        .join(', ')
      alerts.push({
        type: 'escritorio_duplicado_dono',
        severity: 'alta',
        message:
          `Escritórios duplicados: o mesmo usuário dono [${dono}] está vinculado a ` +
          `mais de um escritório: ${nomes}. Manter apenas o escritório correto como ativo ` +
          `(correção padrão: repontar o duplicado e deixá-lo inativo — nunca apagar).`,
        ids: ids,
      })
    }
  }
  for (const doc in byDoc) {
    if (byDoc[doc].length > 1) {
      const ids = byDoc[doc].map((e) => e.id)
      const naoCobertos = ids.filter((id) => !duplicateOfficeIds.has(id))
      if (naoCobertos.length === 0) continue // já coberto pelo alerta de mesmo dono
      ids.forEach((id) => duplicateOfficeIds.add(id))
      const nomes = byDoc[doc]
        .map((e) => `${e.getString('nome') || '(sem nome)'} [${e.id}] (${e.getString('status')})`)
        .join(', ')
      alerts.push({
        type: 'escritorio_duplicado_doc',
        severity: 'alta',
        message:
          `Escritórios duplicados: o documento fiscal ${doc} aparece em mais de um ` +
          `registro: ${nomes}. Confirmar qual é o registro correto e repontar o outro.`,
        ids: ids,
      })
    }
  }

  // Escritório INATIVO ainda com vínculos preenchidos
  for (const e of escritorios) {
    if (e.getString('status') !== 'inativo') continue
    const dono = e.getString('dono_usuario_id')
    const limite = e.getInt('limite_usuarios')
    if (dono || limite > 0) {
      alerts.push({
        type: 'escritorio_inativo_com_vinculos',
        severity: 'media',
        message:
          `Escritório inativo ainda com vínculos: "${e.getString('nome') || '(sem nome)'}" ` +
          `[${e.id}] está inativo mas mantém dono_usuario_id=${dono || '(vazio)'}` +
          `${limite > 0 ? ` e limite_usuarios=${limite}` : ''}. Se foi apenas repontado ` +
          `(era um duplicado), os vínculos restantes deveriam estar limpos.`,
        ids: [e.id],
      })
    }
  }

  // ================================================================
  // 2. REGISTROS ÓRFÃOS (escritorio_id inexistente ou vazio)
  // ================================================================
  const officeIds = new Set(escritorios.map((e) => e.id))
  const orphanCollections = [
    'transactions',
    'invoices',
    'contracts',
    'documents',
    'tasks',
    'appointments',
  ]
  for (const colName of orphanCollections) {
    let all = []
    try {
      all = $app.findRecordsByFilter(colName, '', '', 10000, 0)
    } catch (err) {
      console.log(`[integrity_audit] erro ao ler ${colName}:`, err)
      continue
    }
    const orphansEmpty = []
    const orphansBad = []
    for (const r of all) {
      const oid = r.getString('escritorio_id')
      if (!oid) {
        orphansEmpty.push(r.id)
      } else if (!officeIds.has(oid)) {
        orphansBad.push(r.id)
      }
    }
    if (orphansEmpty.length > 0) {
      const sample = orphansEmpty.slice(0, 5).join(', ')
      alerts.push({
        type: `orfaos_${colName}_vazio`,
        severity: 'alta',
        message:
          `Registros órfãos em ${colName}: ${orphansEmpty.length} registro(s) com ` +
          `escritorio_id VAZIO (invisíveis para usuários com visão por escritório). ` +
          `Primeiros ids: ${sample}${orphansEmpty.length > 5 ? '…' : ''}`,
        ids: orphansEmpty.slice(0, 50),
      })
    }
    if (orphansBad.length > 0) {
      const sample = orphansBad.slice(0, 5).join(', ')
      alerts.push({
        type: `orfaos_${colName}_inexistente`,
        severity: 'alta',
        message:
          `Registros órfãos em ${colName}: ${orphansBad.length} registro(s) apontam para ` +
          `escritorio_id que NÃO existe na coleção escritorios. Primeiros ids: ${sample}` +
          `${orphansBad.length > 5 ? '…' : ''}`,
        ids: orphansBad.slice(0, 50),
      })
    }
  }

  // ================================================================
  // 3. USUÁRIOS INCONSISTENTES
  // ================================================================
  for (const e of escritorios) {
    if (e.getString('status') !== 'ativo') continue
    const dono = e.getString('dono_usuario_id')
    if (!dono) continue
    try {
      const donoUser = $app.findRecordById('users', dono)
      if (donoUser.getBool('is_active') === false) {
        alerts.push({
          type: 'dono_inativo',
          severity: 'alta',
          message:
            `Usuário inconsistente: ${donoUser.getString('name') || donoUser.getString('email') || dono} ` +
            `[${dono}] é o DONO do escritório ativo "${e.getString('nome')}" [${e.id}] mas está ` +
            `com is_active=false. Corrigir o vínculo (ativar o usuário ou trocar o dono).`,
          ids: [dono, e.id],
        })
      }
    } catch (_) {
      alerts.push({
        type: 'dono_inexistente',
        severity: 'alta',
        message:
          `Escritório ativo "${e.getString('nome')}" [${e.id}] aponta para dono_usuario_id ` +
          `[${dono}] que NÃO existe na coleção users.`,
        ids: [e.id, dono],
      })
    }
  }

  // Valor negativo: o caso real (FINANCE PROJETOS, R$ -0,01) vive em
  // users.contract_value (os honorários do cliente), não em contracts.
  try {
    const clientesNeg = $app.findRecordsByFilter('users', 'contract_value < 0', '', 100, 0)
    if (clientesNeg.length > 0) {
      const detalhe = clientesNeg
        .slice(0, 5)
        .map((u) => {
          const val = u.getFloat('contract_value')
          return `${u.getString('name') || u.getString('email') || u.id} [${u.id}] (R$ ${val.toFixed(2)})`
        })
        .join(', ')
      alerts.push({
        type: 'cliente_contract_value_negativo',
        severity: 'alta',
        message:
          `Clientes/usuários com contract_value NEGATIVO: ${clientesNeg.length} registro(s). ` +
          `Exemplos: ${detalhe}${clientesNeg.length > 5 ? '…' : ''}. Um contrato de honorários ` +
          `não pode ser negativo (caso real: FINANCE PROJETOS com R$ -0,01).`,
        ids: clientesNeg.map((u) => u.id),
      })
    }
  } catch (err) {
    console.log('[integrity_audit] erro ao checar contract_value negativo:', err)
  }

  // ================================================================
  // 3b. SALDO DIVERGENTE (item 6 do mapa): transações PJ pagas/efetivadas
  // vs. entradas registradas — usa a MESMA fonte do Fluxo de Caixa
  // (front-end cashflow-data.ts): PJ, ativas, com paid_date preenchido OU
  // type='entrada' (baixa de fatura) OU type='saida' (conta fixa),
  // competência dentro da janela de 90 dias. O front-end soma por data;
  // aqui comparamos o que está efetivado (com movimentação real de caixa)
  // contra o que está pendente de baixa, sinalizando quando a conta PJ tem
  // valor pendente acumulado muito acima do saldo do próprio mês — indício
  // clássico de divergência de saldo que o usuário já relatou.
  // ================================================================
  try {
    const nowDate = new Date()
    const startIso = new Date(nowDate.getTime() - 90 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10)
    const endExclusive = new Date(nowDate.getTime() + 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10)
    const cfFilter =
      "(is_active = true || is_active = null) && account_type = 'pj' && " +
      "date >= '" +
      startIso +
      "' && date < '" +
      endExclusive +
      "' && " +
      "(paid_date != '' || type = 'entrada' || type = 'saida')"
    const cfTx = $app.findRecordsByFilter('transactions', cfFilter, '', 10000, 0)
    let entradas = 0
    let saidas = 0
    let semBaixa = 0
    let valorSemBaixa = 0
    for (const t of cfTx) {
      const amt = t.getFloat('amount')
      const tipo = t.getString('type')
      if (tipo === 'entrada') {
        entradas += amt
      } else {
        saidas += amt
        if (!t.getString('paid_date')) {
          semBaixa++
          valorSemBaixa += amt
        }
      }
    }
    const saldoPJ = entradas - saidas
    // Sinaliza quando as saídas PJ sem baixa acumulam valor relevante — é a
    // divergência que o usuário vê entre "saldo do mês" e o caixa real.
    if (semBaixa > 0 && valorSemBaixa >= 1000) {
      alerts.push({
        type: 'saldo_pj_divergente',
        severity: 'media',
        message:
          `Saldo PJ (fonte única Fluxo de Caixa, janela 90 dias): entradas R$ ` +
          entradas.toFixed(2) +
          ', saídas R$ ' +
          saidas.toFixed(2) +
          ', saldo R$ ' +
          saldoPJ.toFixed(2) +
          '. Há ' +
          semBaixa +
          ' saída(s) PJ ainda SEM baixa ' +
          '(paid_date vazio) somando R$ ' +
          valorSemBaixa.toFixed(2) +
          ' — mesma conta vista no Fluxo de Caixa. Conferir baixas em aberto se o ' +
          'saldo exibido divergir do esperado pelo escritório.',
        ids: [],
      })
    }
  } catch (err) {
    console.log('[integrity_audit] erro ao checar saldo PJ (fonte cashflow):', err)
  }

  // Valor negativo em contracts (defensivo: value e monthly_fee)
  try {
    const contratosNeg = $app.findRecordsByFilter(
      'contracts',
      'value < 0 || monthly_fee < 0',
      '',
      100,
      0,
    )
    if (contratosNeg.length > 0) {
      const detalhe = contratosNeg
        .slice(0, 5)
        .map((c) => {
          const val = Math.min(c.getFloat('value'), c.getFloat('monthly_fee'))
          return `${c.getString('title') || c.id} [${c.id}] (R$ ${val.toFixed(2)})`
        })
        .join(', ')
      alerts.push({
        type: 'contrato_valor_negativo',
        severity: 'alta',
        message:
          `Contratos com valor NEGATIVO: ${contratosNeg.length} registro(s). ` +
          `Exemplos: ${detalhe}${contratosNeg.length > 5 ? '…' : ''}.`,
        ids: contratosNeg.map((c) => c.id),
      })
    }
  } catch (err) {
    console.log('[integrity_audit] erro ao checar contratos com valor negativo:', err)
  }

  // ================================================================
  // 4. CONTATOS PLACEHOLDER (e-mail contendo "placeholder.com")
  // ================================================================
  try {
    const placeholders = $app.findRecordsByFilter('users', "email ~ 'placeholder.com'", '', 100, 0)
    if (placeholders.length > 0) {
      const detalhe = placeholders
        .slice(0, 5)
        .map((u) => `${u.getString('name') || '(sem nome)'} [${u.id}] <${u.getString('email')}>`)
        .join(', ')
      alerts.push({
        type: 'email_placeholder',
        severity: 'media',
        message:
          `Contatos placeholder: ${placeholders.length} usuário(s) com e-mail contendo ` +
          `"placeholder.com" (dados de teste/seed que vazaram para a base real). ` +
          `Exemplos: ${detalhe}${placeholders.length > 5 ? '…' : ''}`,
        ids: placeholders.map((u) => u.id),
      })
    }
  } catch (err) {
    console.log('[integrity_audit] erro ao checar e-mails placeholder:', err)
  }

  // ================================================================
  // 5. TRANSAÇÕES COM ACCOUNT_TYPE VAZIO
  // ================================================================
  try {
    const semTipo = $app.findRecordsByFilter('transactions', "account_type = ''", '', 500, 0)
    if (semTipo.length > 0) {
      const sample = semTipo
        .slice(0, 5)
        .map((t) => t.id)
        .join(', ')
      alerts.push({
        type: 'transacao_account_type_vazio',
        severity: 'media',
        message:
          `Transações com account_type vazio: ${semTipo.length} registro(s) sem conta definida ` +
          `(pessoal/pj). Ficam FORA da contagem de contas pendentes do dashboard. ` +
          `Primeiros ids: ${sample}${semTipo.length > 5 ? '…' : ''}`,
        ids: semTipo.slice(0, 50).map((t) => t.id),
      })
    }
  } catch (err) {
    console.log('[integrity_audit] erro ao checar account_type vazio:', err)
  }

  // ================================================================
  // 6. GRAVAÇÃO DOS ALERTAS (dedup anti-spam) + log de resumo
  // ================================================================
  // Nenhuma anomalia: termina SEM criar notificação nenhuma (nunca grava
  // alerta vazio — campo obrigatório 'message' explodiria o $app.save).
  if (alerts.length === 0) {
    console.log('[integrity_audit] Auditoria: 0 anomalias novas, 0 em aberto.')
    return
  }

  // Destinatários: usuários admin/desenvolvedor (ativos primeiro). A base real
  // pode não ter admin ativo — nesse caso, alerta para todos admin/dev mesmo assim.
  const recipientIds = []
  try {
    const adminsAtivos = $app.findRecordsByFilter(
      'users',
      "role = 'admin' && is_active = true",
      'created',
      10,
      0,
    )
    adminsAtivos.forEach((u) => {
      if (u.id) recipientIds.push(u.id)
    })
  } catch (_) {}
  if (recipientIds.length === 0) {
    try {
      const adminsTodos = $app.findRecordsByFilter('users', "role = 'admin'", 'created', 10, 0)
      adminsTodos.forEach((u) => {
        if (u.id) recipientIds.push(u.id)
      })
    } catch (_) {}
  }
  try {
    const devs = $app.findRecordsByFilter('users', "role = 'desenvolvedor'", 'created', 10, 0)
    devs.forEach((u) => {
      if (u.id && recipientIds.indexOf(u.id) === -1) recipientIds.push(u.id)
    })
  } catch (_) {}
  if (recipientIds.length === 0 && escritorios.length > 0) {
    const dono = escritorios[0].getString('dono_usuario_id')
    if (dono) recipientIds.push(dono)
  }
  if (recipientIds.length === 0) {
    // Anomalias existem mas ninguém para notificar: loga e sai SEM salvar
    // (notifications.user_id é obrigatório — sem destinatário, o record não pode existir).
    console.log(
      `[integrity_audit] Auditoria: ${alerts.length} anomalia(s) detectada(s), mas nenhum destinatário admin/dev/dono encontrado — nada gravado.`,
    )
    return
  }

  let novas = 0
  let emAberto = 0
  let notifCol = null
  try {
    notifCol = $app.findCollectionByNameOrId('notifications')
  } catch (err) {
    console.log('[integrity_audit] coleção notifications inacessível:', err)
    return
  }

  for (const a of alerts) {
    const idsKey = (a.ids || []).filter(Boolean).slice(0, 20).join(',')
    // saldo_pj_divergente é agregado (sem ids de registro): dedupe por
    // tipo+bucket do mês — rodar 2× no mesmo mês não duplica o alerta.
    const isSaldoAgg = a.type === 'saldo_pj_divergente'
    if (!idsKey && !isSaldoAgg) continue // sem ids não há dedupe possível — não grava
    if (isSaldoAgg && !idsKey) idsKey = '90d'

    // GUARDS dos campos obrigatórios (causa raiz do "cannot be blank"):
    // type, message e título SEMPRE string não-vazia, com fallback legível.
    const typeSafe = String(a.type || '').trim() || 'anomalia_integridade'
    const msgSafe =
      String(a.message || '').trim() ||
      `Anomalia de integridade "${typeSafe}" detectada na base (sem detalhes).`
    const titleSafe = `Integridade dos dados: ${typeSafe}`.slice(0, 200)

    for (const recipientId of recipientIds) {
      // Guard do campo obrigatório user_id: destinatário vazio/undefined NUNCA
      // chega ao $app.save (era o segundo caminho do GoError "cannot be blank").
      if (!recipientId || String(recipientId).trim() === '') continue

      // Anti-spam: já existe alerta em aberto (não lido) do mesmo tipo, para o
      // mesmo destinatário, com o mesmo conjunto de ids? Não grava de novo.
      let jaExiste = false
      try {
        const existentes = $app.findRecordsByFilter(
          'notifications',
          `type = 'integrity' && entity_id = '${typeSafe}' && user_id = '${recipientId}' && read = false`,
          '',
          20,
          0,
        )
        for (const ex of existentes) {
          let body = ''
          try {
            body = JSON.stringify(ex.get('body') || '')
          } catch (_) {
            body = String(ex.get('body') || '')
          }
          if (body.indexOf(`[IDS: ${idsKey}]`) !== -1) {
            jaExiste = true
            emAberto++
            break
          }
        }
      } catch (err) {
        console.log(`[integrity_audit] erro ao deduplicar ${typeSafe}:`, err)
      }
      if (jaExiste) continue

      try {
        const rec = new Record(notifCol)
        rec.set('user_id', recipientId)
        rec.set('title', titleSafe)
        rec.set('message', msgSafe)
        rec.set(
          'body',
          `[SEVERIDADE: ${String(a.severity || 'media').toUpperCase()}] [IDS: ${idsKey}] ${msgSafe}`,
        )
        rec.set('type', 'integrity')
        rec.set('entity_id', typeSafe)
        rec.set('read', false)
        $app.save(rec)
        novas++
      } catch (err) {
        console.log(`[integrity_audit] erro ao gravar alerta ${typeSafe}:`, err)
      }
    }
  }

  console.log(`[integrity_audit] Auditoria: ${novas} anomalias novas, ${emAberto} em aberto.`)
}

// Agenda definitiva: DIÁRIA às 06:30 America/Campo_Grande = 10:30 UTC.
cronAdd('integrity_audit_daily', '30 10 * * *', () => {
  if (globalThis.__runIntegrityAudit) globalThis.__runIntegrityAudit()
})

// Trigger manual (ops/prova em runtime): mesma função do cron, sob autenticação.
routerAdd(
  'POST',
  '/backend/v1/integrity-audit/run',
  (e) => {
    try {
      const run = globalThis.__runIntegrityAudit
      if (!run) return e.json(500, { success: false, error: 'rotina de auditoria não carregada' })
      run()
      return e.json(200, {
        success: true,
        message:
          'Auditoria de integridade executada. Ver o card Integridade dos dados e os logs [integrity_audit].',
      })
    } catch (err) {
      console.error('[integrity_audit] falha no trigger manual:', err)
      return e.json(500, { success: false, error: (err && err.message) || String(err) })
    }
  },
  $apis.requireAuth(),
)
