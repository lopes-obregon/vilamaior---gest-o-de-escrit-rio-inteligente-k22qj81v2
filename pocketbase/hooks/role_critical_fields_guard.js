// Bloquear edição de campos críticos pelo papel "assistente":
// 1. Contratos: campo value ou monthly_fee não podem ser alterados por assistente
// 2. Usuários: campo contract_value e tax_id não podem ser alterados por assistente
// 3. Papel cliente não pode editar contratos nem faturas nem documentos de terceiros

// 1. Contratos:
// - Assistente não pode alterar valor/honorários
// - Desenvolvedor não pode alterar valores de honorários nem documentos
// - Marketing e Operacional não podem alterar contratos
onRecordUpdateRequest((e) => {
  const auth = e.auth
  if (!auth) return e.next()

  const role = auth.getString('role')
  if (role === 'ovila_marketing' || role === 'ovila_operacional') {
    throw new BadRequestError('Este perfil não tem permissão para alterar contratos.')
  }

  if (role === 'assistente' || role === 'desenvolvedor') {
    const orig = e.record.original()
    if (orig) {
      const origFee = orig.get('monthly_fee') || orig.get('value')
      const newFee = e.record.get('monthly_fee') || e.record.get('value')
      if (origFee !== newFee && Math.abs((Number(origFee) || 0) - (Number(newFee) || 0)) > 0.001) {
        throw new BadRequestError(
          'Você não tem permissão para alterar valores de honorários ou contrato.',
        )
      }
    }
  }

  return e.next()
}, 'contracts')

onRecordUpdateRequest((e) => {
  const auth = e.auth
  if (!auth) return e.next()

  const role = auth.getString('role')
  if (role === 'ovila_marketing') {
    throw new BadRequestError('Perfil Marketing não tem permissão para editar clientes.')
  }

  if (role === 'assistente' || role === 'desenvolvedor' || role === 'ovila_operacional') {
    const orig = e.record.original()
    if (orig) {
      const origContractVal = Number(orig.get('contract_value')) || 0
      const newContractVal = Number(e.record.get('contract_value')) || 0
      if (Math.abs(origContractVal - newContractVal) > 0.001) {
        throw new BadRequestError(
          'Seu perfil não tem permissão para alterar o valor de contrato ou honorários do cliente.',
        )
      }

      const origTax = (orig.getString('tax_id') || '').trim()
      const newTax = (e.record.getString('tax_id') || '').trim()
      if (origTax && origTax !== newTax) {
        throw new BadRequestError(
          'Seu perfil não tem permissão para alterar dados fiscais (CPF/CNPJ) de clientes.',
        )
      }
    }
  }

  return e.next()
}, 'users')

// 3. Tarefas:
// - Ô Vila Operacional: só cria rascunhos; não exclui nada; não altera status para "Entregue" / "concluido"
onRecordUpdateRequest((e) => {
  const auth = e.auth
  if (!auth) return e.next()

  const role = auth.getString('role')
  if (role === 'ovila_operacional') {
    const orig = e.record.original()
    const newStatus = (e.record.getString('status') || '').toLowerCase()
    const origStatus = (orig?.getString('status') || '').toLowerCase()

    if (newStatus === 'concluido' || newStatus === 'entregue') {
      if (origStatus !== 'concluido' && origStatus !== 'entregue') {
        throw new BadRequestError(
          'Ô Vila Operacional não tem permissão para alterar status para "Entregue" ou "Concluído". Crie ou mantenha como rascunho/pendente.',
        )
      }
    }
  }

  return e.next()
}, 'tasks')

// 4. Bloqueio backend de DELETE em todas as coleções sensíveis: APENAS admin (Proprietário)
const collectionsGuardedDelete = [
  'users',
  'contracts',
  'invoices',
  'transactions',
  'documents',
  'tasks',
  'appointments',
  'contract_templates',
  'task_columns',
]

for (let i = 0; i < collectionsGuardedDelete.length; i++) {
  const colName = collectionsGuardedDelete[i]
  onRecordDeleteRequest((e) => {
    const auth = e.auth
    if (!auth || auth.getString('role') !== 'admin') {
      throw new BadRequestError('Exclusão restrita exclusivamente ao Proprietário do escritório.')
    }
    return e.next()
  }, colName)
}
