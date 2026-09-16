// Validação de contratos sem serviço:
// 1. Ao criar contrato: se não houver serviços associados, permitir criação apenas em status "rascunho" e registrar aviso.
// 2. Ao atualizar contrato para status "ativo": bloquear a transição se o contrato não tiver pelo menos 1 serviço vinculado
//    em contract_services. Retornar erro claro em português:
//    "Contrato não pode ser ativado sem nenhum serviço vinculado."

onRecordCreateRequest((e) => {
  const status = e.record.getString('status')
  if (status === 'ativo') {
    // Ao criar, ainda não há contract_services vinculados a esse id recém-gerado
    // Forçar criação como rascunho com aviso claro
    e.record.set('status', 'rascunho')
    console.log(
      'Aviso: Novo contrato inicializado como rascunho para vinculação prévia de serviços.',
    )
  }
  return e.next()
}, 'contracts')

onRecordUpdateRequest((e) => {
  const newStatus = e.record.getString('status')
  if (newStatus === 'ativo') {
    const contractId = e.record.id
    try {
      const services = $app.findRecordsByFilter(
        'contract_services',
        'contract_id = {:contractId}',
        '',
        1,
        0,
        { contractId },
      )

      if (services.length === 0) {
        throw new BadRequestError('Contrato não pode ser ativado sem nenhum serviço vinculado.')
      }
    } catch (err) {
      if (err instanceof BadRequestError) {
        throw err
      }
      throw new BadRequestError('Contrato não pode ser ativado sem nenhum serviço vinculado.')
    }
  }

  return e.next()
}, 'contracts')
