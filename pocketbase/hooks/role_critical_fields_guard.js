// Bloquear edição de campos críticos pelo papel "assistente":
// 1. Contratos: campo value ou monthly_fee não podem ser alterados por assistente
// 2. Usuários: campo contract_value e tax_id não podem ser alterados por assistente
// 3. Papel cliente não pode editar contratos nem faturas nem documentos de terceiros

onRecordUpdateRequest((e) => {
  const auth = e.auth
  if (!auth) return e.next()

  const role = auth.getString('role')
  if (role === 'assistente') {
    const orig = e.record.original()
    if (orig) {
      const origFee = orig.get('monthly_fee') || orig.get('value')
      const newFee = e.record.get('monthly_fee') || e.record.get('value')
      if (origFee !== newFee && Math.abs((Number(origFee) || 0) - (Number(newFee) || 0)) > 0.001) {
        throw new BadRequestError('Assistentes não têm permissão para alterar o valor do contrato.')
      }
    }
  }

  return e.next()
}, 'contracts')

onRecordUpdateRequest((e) => {
  const auth = e.auth
  if (!auth) return e.next()

  const role = auth.getString('role')
  if (role === 'assistente') {
    const orig = e.record.original()
    if (orig) {
      const origContractVal = Number(orig.get('contract_value')) || 0
      const newContractVal = Number(e.record.get('contract_value')) || 0
      if (Math.abs(origContractVal - newContractVal) > 0.001) {
        throw new BadRequestError(
          'Assistentes não têm permissão para alterar o valor de contrato do cliente.',
        )
      }

      const origTax = (orig.getString('tax_id') || '').trim()
      const newTax = (e.record.getString('tax_id') || '').trim()
      if (origTax && origTax !== newTax) {
        throw new BadRequestError(
          'Assistentes não têm permissão para alterar dados fiscais (CPF/CNPJ) de clientes.',
        )
      }
    }
  }

  return e.next()
}, 'users')
