onRecordAfterCreateSuccess((e) => {
  const name = e.record.getString('name')
  if (!name) return e.next()

  try {
    const aiResult = $ai.chat({
      model: 'fast',
      messages: [
        {
          role: 'system',
          content:
            'Você é um assistente que categoriza documentos de escritório. Analise o nome do arquivo e retorne APENAS uma das seguintes categorias exatas (sem texto adicional, sem aspas, sem pontuação): Fatura, Recibo, Imposto, Contrato, Nota Fiscal, Extrato, Outros. Escolha a categoria mais apropriada baseada no nome do arquivo.',
        },
        {
          role: 'user',
          content: 'Categorize o seguinte documento: ' + name,
        },
      ],
    })

    let category = aiResult.choices[0].message.content.trim()
    const validCategories = [
      'Fatura',
      'Recibo',
      'Imposto',
      'Contrato',
      'Nota Fiscal',
      'Extrato',
      'Outros',
    ]

    let matched = false
    for (let i = 0; i < validCategories.length; i++) {
      if (category.toLowerCase() === validCategories[i].toLowerCase()) {
        category = validCategories[i]
        matched = true
        break
      }
    }

    if (!matched) {
      const lower = category.toLowerCase()
      if (lower.indexOf('fatura') !== -1) category = 'Fatura'
      else if (lower.indexOf('recibo') !== -1) category = 'Recibo'
      else if (lower.indexOf('imposto') !== -1 || lower.indexOf('tribut') !== -1)
        category = 'Imposto'
      else if (lower.indexOf('contrato') !== -1) category = 'Contrato'
      else if (lower.indexOf('nota fiscal') !== -1 || lower.indexOf('nf') !== -1)
        category = 'Nota Fiscal'
      else if (lower.indexOf('extrato') !== -1) category = 'Extrato'
      else category = 'Outros'
    }

    const record = $app.findRecordById('documents', e.record.id)
    const currentType = record.getString('type')
    if (currentType === 'Geral' || currentType === 'Financeiro' || !currentType) {
      record.set('type', category)
      $app.save(record)
    }
  } catch (err) {
    console.log('AI categorization failed for document ' + e.record.id + ': ' + err.message)
  }

  return e.next()
}, 'documents')
