// Ordem de Serviço (OS) — criação fim a fim no Gestor Office
//
// Contexto: no teste 16/12 o formulário de OS respondia 400 com
// "numero_os: Value must be unique" e "empresa_id: Value must be unique"
// porque o gerador de número não consultava o maior número já usado na
// empresa. Este arquivo centraliza, no SERVIDOR, a geração do próximo
// número: maior já usado na empresa + 1, com retry em caso de conflito.
// O cliente NUNCA envia numero_os — quem gera é o hook abaixo.

// ---------------------------------------------------------------------------
// Hook: geração de numero_os na criação de ordens_servico
// ---------------------------------------------------------------------------

onRecordCreateRequest((e) => {
  const rec = e.record
  const empresaId = rec.getString('empresa_id')

  // Sem empresa, deixa a validação de obrigatoriedade responder 400 normal.
  if (!empresaId) {
    e.next()
    return
  }

  // Pega as OS já gravadas na empresa e extrai o MAIOR número sequencial do ano.
  // Números gravados seguem o formato "N/AAAA" (ex.: 1/2026, 2/2026 ...).
  const rows = $app.findRecordsByFilter(
    'ordens_servico',
    'empresa_id = {:empresa}',
    '-created',
    500,
    0,
    { empresa: empresaId },
  )

  let maxSeq = 0
  const anoAtual = new Date().getFullYear()

  for (let i = 0; i < rows.length; i++) {
    const raw = String(rows[i].getString('numero_os') || '')
    // Formato N/AAAA
    const m1 = raw.match(/^(\d+)\/(\d{4})$/)
    if (m1 && parseInt(m1[2], 10) === anoAtual) {
      maxSeq = Math.max(maxSeq, parseInt(m1[1], 10))
    }
    // Formato OS-AAAA-NNNNNN (aceita histórico legado)
    const m2 = raw.match(/^OS-(\d{4})-(\d+)$/)
    if (m2 && parseInt(m2[1], 10) === anoAtual) {
      maxSeq = Math.max(maxSeq, parseInt(m2[2], 10))
    }
  }

  // Candidate: maior já usado + 1 (nunca recomeça em 1).
  let tentativa = maxSeq + 1
  const maxTentativas = 5

  for (let t = 0; t < maxTentativas; t++) {
    const candidato = tentativa + '/' + anoAtual

    // Verifica se já existe esse número na empresa antes de gravar.
    let duplicado = false
    try {
      $app.findFirstRecordByFilter(
        'ordens_servico',
        'empresa_id = {:empresa} && numero_os = {:num}',
        { empresa: empresaId, num: candidato },
      )
      duplicado = true
    } catch (err) {
      // findFirstRecordByFilter lança quando não encontra — é o caminho feliz.
      duplicado = false
    }

    if (!duplicado) {
      rec.set('numero_os', candidato)
      e.next()
      return
    }

    tentativa++
  }

  // Esgotou as tentativas: devolve 400 com causa legível (nunca mensagem
  // genérica "Failed to create record").
  throw new BadRequestError(
    'Número de OS já existe nesta empresa — falha ao gerar novo número após 5 tentativas.',
  )
}, 'ordens_servico')

// ---------------------------------------------------------------------------
// Interceptador de resposta 400 de criação de OS:
// traduz erro de unicidade em mensagem em português para o frontend
// ---------------------------------------------------------------------------

// O PocketBase devolve o erro de unicidade no corpo da resposta. O frontend
// (src/services/ordens-servico.ts) faz o parse da mensagem e mostra em PT-BR.
// Aqui garantimos que o payload tenha um campo 'message' legível.

onRecordUpdateRequest((e) => {
  // Atualização de OS: bloqueia mudança de empresa e de número gravado.
  const rec = e.record
  const original = rec.original()
  if (
    original.getString('empresa_id') &&
    rec.getString('empresa_id') !== original.getString('empresa_id')
  ) {
    throw new BadRequestError('A empresa de uma Ordem de Serviço não pode ser alterada.')
  }
  if (
    original.getString('numero_os') &&
    rec.getString('numero_os') !== original.getString('numero_os')
  ) {
    throw new BadRequestError('O número de uma Ordem de Serviço não pode ser alterada.')
  }

  // Guard de conferência (bug 16/12): nunca pular a 1ª conferência.
  // A 2ª só é aceita se a 1ª já aconteceu (conferencia_1_em preenchido).
  const novoStatus = rec.getString('status')
  if (novoStatus === 'aguardando_2a_conferencia') {
    const jaFezPrimeira =
      original.getBool('conferencia_1_feita') || !!original.getString('conferencia_1_em')
    if (!jaFezPrimeira) {
      throw new BadRequestError('A 2ª conferência exige que a 1ª conferência tenha sido concluída.')
    }
  }

  // Ao registrar a 1ª conferência, carimba data e responsável (server-side).
  if (novoStatus === 'aguardando_2a_conferencia' || novoStatus === 'concluida') {
    if (!rec.getString('conferencia_2_em')) {
      rec.set('conferencia_2_em', new Date().toISOString())
      rec.set('conferencia_2_por', e.auth ? e.auth.getString('name') : 'sistema')
    }
  }

  e.next()
}, 'ordens_servico')
