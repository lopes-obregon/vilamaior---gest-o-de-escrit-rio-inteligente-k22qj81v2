/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    const MESES_EXTENSO = [
      'Janeiro',
      'Fevereiro',
      'Março',
      'Abril',
      'Maio',
      'Junho',
      'Julho',
      'Agosto',
      'Setembro',
      'Outubro',
      'Novembro',
      'Dezembro',
    ]

    function getFormattedDateBR(d) {
      const dateObj = d ? new Date(d) : new Date()
      const validDate = isNaN(dateObj.getTime()) ? new Date() : dateObj
      const dia = String(validDate.getDate()).padStart(2, '0')
      const mes = MESES_EXTENSO[validDate.getMonth()]
      const ano = validDate.getFullYear()
      return `${dia} de ${mes} de ${ano}`
    }

    const todayStr = getFormattedDateBR(new Date())

    // 1. Sanear coleção contract_templates onde extracted_content possui {{data_atual}}
    try {
      const templates = app.findRecordsByFilter(
        'contract_templates',
        'extracted_content ~ "data_atual"',
        '',
        500,
        0,
      )

      for (let i = 0; i < templates.length; i++) {
        const tpl = templates[i]
        const content = tpl.getString('extracted_content')
        if (content && content.includes('{{data_atual}}')) {
          const updatedDate = tpl.get('created') ? getFormattedDateBR(tpl.get('created')) : todayStr
          const sanitized = content.replaceAll('{{data_atual}}', updatedDate)
          tpl.set('extracted_content', sanitized)
          app.save(tpl)
        }
      }
    } catch (err) {
      console.log('Aviso ao sanear {{data_atual}} em contract_templates:', err)
    }

    // 2. Sanear coleção contracts onde clauses possui {{data_atual}}
    try {
      const contracts = app.findRecordsByFilter('contracts', 'clauses ~ "data_atual"', '', 500, 0)

      for (let i = 0; i < contracts.length; i++) {
        const c = contracts[i]
        const content = c.getString('clauses')
        if (content && content.includes('{{data_atual}}')) {
          const updatedDate = c.get('created') ? getFormattedDateBR(c.get('created')) : todayStr
          const sanitized = content.replaceAll('{{data_atual}}', updatedDate)
          c.set('clauses', sanitized)
          app.save(c)
        }
      }
    } catch (err) {
      console.log('Aviso ao sanear {{data_atual}} em contracts:', err)
    }
  },
  () => {
    // Migração de sanitização irreversível de texto
  },
)
