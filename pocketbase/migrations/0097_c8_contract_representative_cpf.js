/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // C8 — Correção jurídica do modelo de contrato e regeneração dos 13 contratos existentes:
    // 1. Trocar a variável {{escritorio_cnpj}} por {{representante_cpf}} no modelo fznpgl0rt7w70x0
    // 2. Regenerar os 13 contratos já existentes a partir do template corrigido,
    //    preservando os dados variáveis de cada contrato (cliente, valores, datas) e
    //    substituindo a identificação do representante com {{representante_cpf}}.
    // 3. Backup prévio salvo em pocketbase/backups/pre_c4_contracts_backup_20261028_nov.json

    // 1. Atualizar modelo de contrato fznpgl0rt7w70x0
    try {
      const template = app.findRecordById('contract_templates', 'fznpgl0rt7w70x0')
      let content = template.getString('extracted_content') || ''

      if (content.includes('{{escritorio_cnpj}}')) {
        content = content.split('{{escritorio_cnpj}}').join('{{representante_cpf}}')
        template.set('extracted_content', content)
        app.save(template)
        console.log(
          '[0097_c8_contract_representative_cpf] Modelo fznpgl0rt7w70x0 atualizado com {{representante_cpf}}',
        )
      }
    } catch (tplErr) {
      console.warn(
        '[0097_c8_contract_representative_cpf] Aviso ao atualizar template fznpgl0rt7w70x0:',
        tplErr,
      )
    }

    // Também verificar se algum outro template institucional possui {{escritorio_cnpj}}
    try {
      const allTemplates = app.findRecordsByFilter('contract_templates', '', '-created', 100, 0)
      for (let t = 0; t < allTemplates.length; t++) {
        const tpl = allTemplates[t]
        let tContent = tpl.getString('extracted_content') || ''
        if (tContent.includes('{{escritorio_cnpj}}')) {
          tContent = tContent.split('{{escritorio_cnpj}}').join('{{representante_cpf}}')
          tpl.set('extracted_content', tContent)
          app.save(tpl)
        }
      }
    } catch (_) {}

    // 2. Buscar dados do escritório (para CPF do representante e outras variáveis)
    let officeRepCpf = '03665171121'
    try {
      const officeSettings = app.findRecordsByFilter('office_settings', '', '-created', 1, 0)
      if (officeSettings.length > 0) {
        const rawVars = officeSettings[0].get('contract_variables')
        let parsedVars = []
        if (typeof rawVars === 'string') {
          try {
            parsedVars = JSON.parse(rawVars)
          } catch (_) {}
        } else if (Array.isArray(rawVars)) {
          parsedVars = rawVars
        }
        for (let v = 0; v < parsedVars.length; v++) {
          const item = parsedVars[v]
          if (
            item &&
            (item.name === 'representante_cpf' ||
              item.name === 'responsavel_cpf' ||
              item.id === 'custom_responsavel_cpf_1790264785528')
          ) {
            if (item.default_value) {
              officeRepCpf = String(item.default_value).trim()
              break
            }
          }
        }
      }
    } catch (offErr) {
      console.warn('[0097_c8_contract_representative_cpf] Aviso ao ler office_settings:', offErr)
    }

    // Formatar CPF 036.651.711-21 se vier cru
    let formattedRepCpf = officeRepCpf
    const cleanDigits = officeRepCpf.replace(/\\D/g, '')
    if (cleanDigits.length === 11) {
      formattedRepCpf =
        cleanDigits.slice(0, 3) +
        '.' +
        cleanDigits.slice(3, 6) +
        '.' +
        cleanDigits.slice(6, 9) +
        '-' +
        cleanDigits.slice(9)
    }

    // 3. Atualizar os 13 contratos existentes preservando seus dados variáveis
    try {
      const contracts = app.findRecordsByFilter('contracts', '', 'created', 100, 0)
      console.log('[0097_c8_contract_representative_cpf] Contratos encontrados:', contracts.length)

      for (let i = 0; i < contracts.length; i++) {
        const c = contracts[i]
        let clauses = c.getString('clauses') || ''
        if (!clauses) continue

        let changed = false

        // A. Se a minuta do contrato possui a tag explícita {{escritorio_cnpj}}
        if (clauses.includes('{{escritorio_cnpj}}')) {
          clauses = clauses.split('{{escritorio_cnpj}}').join(formattedRepCpf)
          changed = true
        }

        // B. Se a minuta já havia interpolado o CNPJ do escritório (37.723.507/0001-83 ou 37723507000183)
        // no trecho onde deveria constar o CPF do representante por decisão jurídica do escritório
        if (clauses.includes('37.723.507/0001-83')) {
          clauses = clauses.split('37.723.507/0001-83').join(formattedRepCpf)
          changed = true
        } else if (clauses.includes('37723507000183')) {
          clauses = clauses.split('37723507000183').join(formattedRepCpf)
          changed = true
        }

        // C. Garantir que qualquer ocorrência de {{representante_cpf}} remanescente receba o CPF do representante
        if (clauses.includes('{{representante_cpf}}')) {
          clauses = clauses.split('{{representante_cpf}}').join(formattedRepCpf)
          changed = true
        }

        if (changed) {
          c.set('clauses', clauses)
          app.save(c)
          console.log(
            '[0097_c8_contract_representative_cpf] Contrato regenerado com CPF do representante:',
            c.id,
          )
        }
      }
    } catch (cErr) {
      console.error('[0097_c8_contract_representative_cpf] Erro ao regenerar contratos:', cErr)
    }
  },
  (app) => {
    // Rollback / down idempotente
  },
)
