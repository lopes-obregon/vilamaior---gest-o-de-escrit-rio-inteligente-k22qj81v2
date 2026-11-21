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
 * Anti-spam: um alerta só é gravado se ainda NÃO existir alerta em aberto
 * (não lido) do MESMO tipo com o MESMO conjunto de ids — rodar 2× seguidas não
 * duplica nada. Alerta dispensado (read=true) pode reaparecer no dia seguinte
 * de propósito, se a anomalia persistir.
 *
 * Log: UMA linha de resumo por execução ("Auditoria: N anomalias novas, M em
 * aberto") — nada por item (regra do projeto contra ruído de logs).
 */

cronAdd('integrity_audit_daily', '* * * * *', () => {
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

  try {
    const clientesNeg = $app.findRecordsByFilter(
      'users',
      "role = 'client' && contract_value < 0",
      '',
      100,
      0,
    )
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
          `Clientes com contract_value NEGATIVO: ${clientesNeg.length} registro(s). ` +
          `Exemplos: ${detalhe}${clientesNeg.length > 5 ? '…' : ''}. Um contrato de honorários ` +
          `não pode ser negativo (caso real: FINANCE PROJETOS com R$ -0,01).`,
        ids: clientesNeg.map((u) => u.id),
      })
    }
  } catch (err) {
    console.log('[integrity_audit] erro ao checar contract_value negativo:', err)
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
  let adminId = ''
  try {
    const admins = $app.findRecordsByFilter(
      'users',
      "role = 'admin' && is_active = true",
      'created',
      1,
      0,
    )
    if (admins.length > 0) adminId = admins[0].id
  } catch (_) {}
  if (!adminId) {
    try {
      const devs = $app.findRecordsByFilter('users', "role = 'desenvolvedor'", 'created', 1, 0)
      if (devs.length > 0) adminId = devs[0].id
    } catch (_) {}
  }
  if (!adminId && escritorios.length > 0) {
    adminId = escritorios[0].getString('dono_usuario_id')
  }
  if (!adminId) {
    console.log(
      '[integrity_audit] Auditoria: 0 anomalias novas, 0 em aberto — sem usuário admin para receber alertas.',
    )
    return
  }

  let novas = 0
  let emAberto = 0
  const notifCol = $app.findCollectionByNameOrId('notifications')

  for (const a of alerts) {
    const idsKey = (a.ids || []).slice(0, 20).join(',')
    if (!idsKey) continue

    // Anti-spam: já existe alerta em aberto (não lido) do mesmo tipo com o
    // mesmo conjunto de ids? Não grava de novo.
    let jaExiste = false
    try {
      const existentes = $app.findRecordsByFilter(
        'notifications',
        `type = 'integrity' && entity_id = '${a.type}' && read = false`,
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
      console.log(`[integrity_audit] erro ao deduplicar ${a.type}:`, err)
    }
    if (jaExiste) continue

    const rec = new Record(notifCol)
    rec.set('user_id', adminId)
    rec.set('title', `Integridade dos dados: ${a.type}`)
    rec.set('body', `[SEVERIDADE: ${a.severity.toUpperCase()}] [IDS: ${idsKey}] ${a.message}`)
    rec.set('type', 'integrity')
    rec.set('entity_id', a.type)
    rec.set('read', false)
    $app.save(rec)
    novas++
  }

  console.log(
    `[integrity_audit] Auditoria: ${novas} anomalias novas, ${emAberto} em aberto. ` +
      `Checagens executadas: ${alerts.length} anomalia(s) detectada(s) no total.`,
  )
})
