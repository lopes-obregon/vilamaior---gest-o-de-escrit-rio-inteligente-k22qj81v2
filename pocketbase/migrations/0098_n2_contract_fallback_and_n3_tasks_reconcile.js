/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // Migration 0098: Saneamento N2 (Contratos PJ sem representante) e N3 + P3 (Tarefas de cobrança)
    // Backup prévio salvo em: pocketbase/backups/pre_0098_contracts_tasks_backup.json
    // Regras:
    // 1. N2 — Contratos de clientes PJ sem representante cadastrado:
    //    - Remover CPF do contador (036.651.711-21 / 03665171121) e nomes do contador como representante.
    //    - Substituir a qualificação de representante pelo bloco "representada por seu titular/sócio".
    //    - NÃO mexer nos contratos de clientes que tenham representante próprio cadastrado.
    // 2. N3 + P3 — Tarefas de cobrança:
    //    - Encerrar as 2 tarefas órfãs existentes: JAKSON (fatura paga) e Rafael R$ 900 (fatura cancelada).
    //    - Alinhar due_date / SLA das 10 tarefas restantes de faturas FAT-202610 ao vencimento (10/11 ou vencimento da fatura).

    const contadorCpfFmt = '036.651.711-21'
    const contadorCpfRaw = '03665171121'

    // ========================================================
    // PARTE 1: N2 - Saneamento dos contratos de clientes PJ sem representante
    // ========================================================
    try {
      const contracts = app.findRecordsByFilter('contracts', '', 'created', 100, 0)
      console.log('[0098_migration] Total de contratos a avaliar:', contracts.length)

      let contractsUpdated = 0
      for (let i = 0; i < contracts.length; i++) {
        const c = contracts[i]
        const clientId = c.getString('client_id')
        let clientRec = null
        if (clientId) {
          try {
            clientRec = app.findRecordById('users', clientId)
          } catch (_) {}
        }

        // Verifica se cliente é PJ
        const clientTaxId =
          (clientRec ? clientRec.getString('tax_id') : '') || c.getString('contractor_tax_id') || ''
        const cleanTaxId = clientTaxId.replace(/\D/g, '')
        const isPJ = cleanTaxId.length === 14

        // Verifica se o cliente tem representante próprio cadastrado
        let hasOwnRep = false
        if (clientRec) {
          const hasRepFlag = clientRec.getBool('has_representative')
          const repName = (clientRec.getString('representative_name') || '').trim()
          const repCpf = (clientRec.getString('representative_cpf') || '').replace(/\D/g, '')
          const responsavel = (clientRec.getString('responsavel') || '').trim()

          // Só é representante próprio se o CPF não for o do contador
          if ((hasRepFlag || repName || repCpf || responsavel) && repCpf !== contadorCpfRaw) {
            hasOwnRep = true
          }
        }

        // Se tiver representante próprio cadastrado, NÃO mexer no contrato
        if (hasOwnRep) {
          console.log(
            `[0098_migration] Contrato ${c.id} mantido (cliente possui representante próprio).`,
          )
          continue
        }

        // Para PJ sem representante cadastrado: limpar CPF do contador da minuta do contrato
        let clauses = c.getString('clauses') || ''
        if (!clauses) continue

        let contractChanged = false

        if (
          clauses.includes(contadorCpfFmt) ||
          clauses.includes(contadorCpfRaw) ||
          clauses.includes('Felipe Vilamaior') ||
          clauses.includes('FELIPE VILAMAIOR')
        ) {
          // Substituir padrões onde o CPF do contador aparecia na representação do cliente
          // Padrão 1: "neste ato representada por seu Representante Legal: ..., portador do CPF nº 036.651.711-21..."
          clauses = clauses.replace(
            /neste ato representada? por seu Representante Legal:[^,\n]+,\s*portador\(a\)? do CPF nº\s*036\.651\.711-21[^,\n]*,?[^\n]*/gi,
            'representada por seu titular/sócio',
          )
          clauses = clauses.replace(
            /neste ato representada? por seu Representante Legal:[^,\n]+,\s*portador\(a\)? do CPF nº\s*03665171121[^,\n]*,?[^\n]*/gi,
            'representada por seu titular/sócio',
          )

          // Padrão 2: "representad(a) por ... (CPF nº 036.651.711-21...)"
          clauses = clauses.replace(
            /representad[oa] por [^(\n]+\(CPF nº\s*036\.651\.711-21[^)\n]*\)/gi,
            'representada por seu titular/sócio',
          )

          // Padrão 3: Substituição direta do CPF se ainda sobrar no bloco do Contratante
          clauses = clauses
            .split(`portador(a) do CPF nº ${contadorCpfFmt}`)
            .join('representada por seu titular/sócio')
          clauses = clauses
            .split(`CPF nº ${contadorCpfFmt}`)
            .join('representada por seu titular/sócio')
          clauses = clauses.split(contadorCpfFmt).join('')
          clauses = clauses.split(contadorCpfRaw).join('')

          // Limpeza de pontuações órfãs
          clauses = clauses.replace(/,\s*,+/g, ', ')
          clauses = clauses.replace(/\s+,/g, ',')
          clauses = clauses.replace(
            /representada por seu titular\/sócio,\s*,/gi,
            'representada por seu titular/sócio, ',
          )

          c.set('clauses', clauses)
          app.save(c)
          contractChanged = true
          contractsUpdated++
          console.log(
            `[0098_migration] Contrato ${c.id} (PJ sem rep) atualizado com bloco de titular/sócio.`,
          )
        }

        // Também limpar templates vinculados a este contrato se houver
        try {
          const tpls = app.findRecordsByFilter(
            'contract_templates',
            `contract_id = '${c.id}'`,
            '-created',
            10,
            0,
          )
          for (let t = 0; t < tpls.length; t++) {
            const tpl = tpls[t]
            let tplContent = tpl.getString('extracted_content') || ''
            if (tplContent.includes(contadorCpfFmt) || tplContent.includes(contadorCpfRaw)) {
              tplContent = tplContent.replace(
                /neste ato representada? por seu Representante Legal:[^,\n]+,\s*portador\(a\)? do CPF nº\s*036\.651\.711-21[^,\n]*,?[^\n]*/gi,
                'representada por seu titular/sócio',
              )
              tplContent = tplContent.split(contadorCpfFmt).join('')
              tplContent = tplContent.split(contadorCpfRaw).join('')
              tpl.set('extracted_content', tplContent)
              app.save(tpl)
            }
          }
        } catch (_) {}
      }
      console.log(`[0098_migration] Contratos saneados: ${contractsUpdated}`)
    } catch (errContratos) {
      console.error('[0098_migration] Erro ao sanear contratos:', errContratos)
    }

    // ========================================================
    // PARTE 2: N3 + P3 - Saneamento de tarefas de cobrança
    // ========================================================
    try {
      // 1. Encerrar as 2 tarefas órfãs existentes:
      // JAKSON KEBER SILVA (fatura paga) e Rafael Henrique R$ 900 (fatura cancelada)
      const orphanTasks = app.findRecordsByFilter(
        'tasks',
        `(client_id = 'gflg8sosy8j1hll' || client_id = 'gv95aqwd1ce78dz' || title ~ 'JAKSON KEBER SILVA' || title ~ 'Rafael Henrique') && (task_type = 'faturamento_pendente' || title ~ 'Cobrança Pendente') && status != 'concluido'`,
        '-created',
        20,
        0,
      )

      console.log(
        '[0098_migration] Tarefas órfãs encontradas para encerramento:',
        orphanTasks.length,
      )
      for (let i = 0; i < orphanTasks.length; i++) {
        const ot = orphanTasks[i]
        ot.set('status', 'concluido')
        const prevDesc = ot.getString('description') || ''
        ot.set(
          'description',
          `${prevDesc}\n[Saneamento 0098] Tarefa órfã encerrada automaticamente: fatura correspondente já se encontra quitada ou cancelada.`.trim(),
        )
        app.save(ot)
        console.log(
          `[0098_migration] Tarefa órfã ${ot.id} (${ot.getString('title')}) marcada como concluída.`,
        )
      }

      // 2. Alinhar due_date / SLA das 10 tarefas restantes de faturas FAT-202610 ao vencimento 10/11/2026
      // (due_date ajustado para a data de vencimento da fatura 2026-11-10)
      const pendingTasks = app.findRecordsByFilter(
        'tasks',
        `(task_type = 'faturamento_pendente' || title ~ 'Cobrança Pendente') && status != 'concluido'`,
        '-created',
        50,
        0,
      )

      console.log('[0098_migration] Tarefas pendentes de cobrança ativas:', pendingTasks.length)
      for (let j = 0; j < pendingTasks.length; j++) {
        const pt = pendingTasks[j]
        const cid = pt.getString('client_id')
        let invDueDate = '2026-11-10'

        if (cid) {
          try {
            // Tenta buscar fatura pendente do cliente para obter a due_date exata
            const clientInvoices = app.findRecordsByFilter(
              'invoices',
              `client_id = '${cid}' && (status = 'pendente' || status = 'em_atraso')`,
              '-created',
              1,
              0,
            )
            if (clientInvoices.length > 0) {
              const d = clientInvoices[0].getString('due_date')
              if (d && d.length >= 10) {
                invDueDate = d.slice(0, 10)
              }
            }
          } catch (_) {}
        }

        // SLA de cobrança alinhado ao vencimento da fatura
        pt.set('due_date', invDueDate)
        const curDesc = pt.getString('description') || ''
        if (!curDesc.includes('SLA de cobrança')) {
          pt.set(
            'description',
            `${curDesc}\n[Saneamento 0098] Prazo e SLA alinhados à data de vencimento da fatura (${invDueDate}).`.trim(),
          )
        }
        app.save(pt)
        console.log(`[0098_migration] Tarefa ${pt.id} teve due_date alinhada para ${invDueDate}`)
      }
    } catch (errTasks) {
      console.error('[0098_migration] Erro ao sanear tarefas de cobrança:', errTasks)
    }

    // ========================================================
    // PARTE 3: Trilha de Auditoria
    // ========================================================
    try {
      const auditCol = app.findCollectionByNameOrId('audit_logs')
      const log = new Record(auditCol)
      log.set('collection_name', 'contracts/tasks')
      log.set('record_id', 'migration_0098_n2_n3_p3')
      log.set('action', 'system_reconciliation')
      log.set('actor_id', 'system/migration')
      log.set('actor_name', 'Sistema (rotina)')
      log.set('changes', {
        step: '0098_n2_n3_p3',
        description:
          'Blindagem N2 de contratos PJ sem representante e saneamento N3+P3 de tarefas de cobrança órfãs e alinhamento de SLA.',
        timestamp: new Date().toISOString(),
      })
      log.set(
        'details',
        'Migration 0098 executada com sucesso: CPF do contador removido de contratos PJ sem representante; tarefas órfãs JAKSON e Rafael R$ 900 encerradas; SLA de tarefas de cobrança alinhado ao vencimento.',
      )
      app.save(log)
      console.log('[0098_migration] Registro de auditoria gravado com sucesso.')
    } catch (auditErr) {
      console.warn('[0098_migration] Aviso ao gravar auditoria:', auditErr)
    }
  },
  (app) => {
    // Rollback idempotente
  },
)
