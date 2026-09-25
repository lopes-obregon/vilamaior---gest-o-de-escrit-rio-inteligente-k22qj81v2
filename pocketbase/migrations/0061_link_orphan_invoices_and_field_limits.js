/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Ampliar limites em campos de texto que podem conter textos longos reais
    try {
      // contracts: clauses para 100.000 se ainda não estiver
      const contractsCol = app.findCollectionByNameOrId('contracts')
      const clausesField = contractsCol.fields.getByName('clauses')
      if (clausesField) {
        clausesField.max = 100000
      }
      app.save(contractsCol)
    } catch (e) {
      console.log('Aviso ao ajustar limites de contracts:', e)
    }

    try {
      // contract_templates: extracted_content para 100.000
      const templatesCol = app.findCollectionByNameOrId('contract_templates')
      const extField = templatesCol.fields.getByName('extracted_content')
      if (extField) {
        extField.max = 100000
      }
      app.save(templatesCol)
    } catch (e) {
      console.log('Aviso ao ajustar limites de contract_templates:', e)
    }

    // 2. Vinculação conservadora de faturas órfãs aos contratos existentes:
    // Critério:
    // Fatura com contract_id vazio
    // Busca contratos do mesmo cliente (client_id da fatura).
    // Se o cliente tiver exatamente 1 contrato ou exatamente 1 contrato com o mesmo valor,
    // e o valor bater ou for compatível, vinculamos inequívocamente.
    // Se houver ambiguidade (múltiplos contratos conflitantes do mesmo cliente com mesmo valor),
    // deixamos em branco para decisão manual do usuário.
    try {
      const invoices = app.findRecordsByFilter(
        'invoices',
        'contract_id = "" || contract_id = null',
        '',
        1000,
        0,
      )
      console.log('Faturas sem contrato encontradas para normalização:', invoices.length)

      let linkedCount = 0

      for (let i = 0; i < invoices.length; i++) {
        const inv = invoices[i]
        const clientId = inv.getString('client_id')
        if (!clientId) continue

        const invAmount = Number(inv.get('amount')) || 0

        // Busca contratos do cliente
        let clientContracts = []
        try {
          clientContracts = app.findRecordsByFilter(
            'contracts',
            'client_id = {:cid}',
            '-created',
            100,
            0,
            { cid: clientId },
          )
        } catch (_) {}

        if (clientContracts.length === 0) continue

        let targetContract = null

        if (clientContracts.length === 1) {
          // Se só tem 1 contrato do cliente
          const c = clientContracts[0]
          const cFee = Number(c.get('monthly_fee')) || 0
          const cVal = Number(c.get('value')) || 0
          // Se o valor bater com mensalidade ou valor total
          if (
            invAmount === cFee ||
            invAmount === cVal ||
            invAmount === 0 ||
            cVal === 0 ||
            cFee === 0
          ) {
            targetContract = c
          }
        } else {
          // Mais de um contrato: vincular somente se houver exatamente UM contrato cujo valor bata
          const matches = clientContracts.filter((c) => {
            const cFee = Number(c.get('monthly_fee')) || 0
            const cVal = Number(c.get('value')) || 0
            return invAmount > 0 && (invAmount === cFee || invAmount === cVal)
          })

          if (matches.length === 1) {
            targetContract = matches[0]
          }
        }

        if (targetContract) {
          inv.set('contract_id', targetContract.id)
          app.save(inv)
          linkedCount++
        }
      }

      console.log('Faturas normalizadas e vinculadas a contratos:', linkedCount)
    } catch (err) {
      console.log('Aviso ao normalizar faturas órfãs na migração:', err)
    }
  },
  (app) => {
    // Reverter vinculação automática se necessário não é recomendável desfazer dados úteis,
    // mas a estrutura permanece válida.
  },
)
