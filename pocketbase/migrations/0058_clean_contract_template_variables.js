migrate(
  (app) => {
    try {
      // 1. Limpeza em todos os registros de contract_templates:
      // - Eliminar duplicações "R$ R$", "R$ 250,00 R$ 250,00"
      // - Eliminar duplicação "Contador Responsável (Contador Responsável)"
      // - Corrigir cláusulas com espaços órfãos caso não haja representante
      const allTemplates = app.findRecordsByFilter('contract_templates', '', '-created', 200, 0)

      for (const tpl of allTemplates) {
        let content = tpl.getString('extracted_content')
        if (!content) continue

        let updated = content
        // Duplicação de moeda
        updated = updated.replace(/R\$\s*R\$\s*/g, 'R$ ')
        updated = updated.replace(/R\$\s*\{\{valor_mensal\}\}/g, '{{valor_mensal}}')
        updated = updated.replace(/R\$\s*\{\{valor_extenso\}\}/g, '{{valor_extenso}}')
        updated = updated.replace(/\b(R\$\s*[\d.,]+)\s+\1\b/g, '$1')

        // Duplicação de cargo do responsável técnico
        updated = updated.replace(
          /Contador Responsável\s*\(Contador Responsável\)/gi,
          'Contador Responsável',
        )

        // Limpeza de vírgulas e espaços duplos
        updated = updated.replace(/,\s*,/g, ', ')
        updated = updated.replace(/\s+,/g, ',')
        updated = updated.replace(/,\s*\./g, '.')

        // Cláusula de representante órfã sem valor
        updated = updated.replace(
          /neste ato representada pelo titular\s*,\s*brasileiro\s*,\s*portador do CPF n\.?[º°]?\s*,?/gi,
          'pelo seu titular',
        )

        if (updated !== content) {
          tpl.set('extracted_content', updated)
          app.save(tpl)
        }
      }

      // 2. Limpar também possíveis ocorrências em office_settings (se houver representative_role repetido)
      try {
        const officeSettings = app.findRecordsByFilter('office_settings', '', '-created', 1, 0)
        if (officeSettings.length > 0) {
          const off = officeSettings[0]
          const repName = (off.getString('representative_name') || '').trim()
          const repRole = (off.getString('representative_role') || '').trim()
          if (repName && repRole && repName.toLowerCase() === repRole.toLowerCase()) {
            off.set('representative_role', '')
            app.save(off)
          }
        }
      } catch (_) {}
    } catch (err) {
      console.log('Aviso ao aplicar migração 0058_clean_contract_template_variables:', err)
    }
  },
  () => {
    // Idempotente / reversão vazia
  },
)
