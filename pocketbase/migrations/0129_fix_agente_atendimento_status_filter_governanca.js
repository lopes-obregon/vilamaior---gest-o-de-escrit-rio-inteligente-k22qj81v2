/// <reference path="../pb_data/types.d.ts" />
// Migration 0129 (corretiva à 0128) — governança completa da correção do
// agente-atendimento ("0 contratos ativos" com 12 na base).
//
// Causa raiz: a LLM montava o filtro da tool `contracts` com status='active'
// (inglês) — valor inexistente. Valores REAIS confirmados por db_query em
// 16/12/2026: contracts.status só contém 'ativo' (12) e 'encerrado' (3); o
// enum da coleção aceita 'ativo | inativo | suspenso | rascunho | encerrado'.
//
// O que esta migration faz (a 0078/0085/0104 NÃO são editadas):
//   1. Lê o prompt v0.1 ativo em ovila_prompt_history (fonte da verdade
//      governada, sem duplicar texto) e anexa a seção de valores exatos de
//      status → v0.2.
//   2. Grava a v0.2 no histórico (is_active=true) e desativa a v0.1.
//   3. Redefine o agente nativo com o prompt v0.2 e as MESMAS tools da 0104
//      (define sobrescreve a lista; memória existente é preservada — a chave
//      de domínio já foi garantida pela 0128, deduplicada por payload).
migrate(
  (app) => {
    const SECTION = `

## FILTRO DE STATUS
contracts.status, valores EXATOS em português: 'ativo'|'encerrado'|'inativo'|'suspenso'|'rascunho'. 'active' NÃO EXISTE (contrato ativo = 'ativo'). Demais coleções: memória. Nunca dê totais sem consultar.`

    const histCol = app.findCollectionByNameOrId('ovila_prompt_history')

    // 1. Base = prompt v0.1 ativo do espelho governado
    let basePrompt = ''
    const found = app.findRecordsByFilter(
      histCol.id,
      "agent_slug = 'agente-atendimento' && version = '0.1'",
      '',
      1,
      0,
    )
    if (found && found.length > 0) {
      basePrompt = found[0].getString('system_prompt') || ''
    }
    if (!basePrompt) {
      throw new Error(
        '[migration 0129] prompt v0.1 do agente-atendimento não encontrado em ovila_prompt_history',
      )
    }

    // Guard: substitui a seção se já existir (idempotente) e valida o limite
    // de 5.000 caracteres do serviço de agentes antes de gravar.
    let newPrompt
    const sectionIdx = basePrompt.indexOf('## FILTRO DE STATUS')
    if (sectionIdx >= 0) {
      newPrompt = basePrompt.substring(0, sectionIdx).trimEnd() + SECTION
    } else {
      newPrompt = basePrompt.trimEnd() + SECTION
    }
    if (newPrompt.length > 4900) {
      throw new Error('[migration 0129] prompt v0.2 excede 4900 caracteres: ' + newPrompt.length)
    }

    // 2. Histórico: desativa v0.1, grava/atualiza v0.2 ativa
    const v01 = found[0]
    if (v01.getBool('is_active')) {
      v01.set('is_active', false)
      app.save(v01)
    }

    let v02 = null
    try {
      const foundV02 = app.findRecordsByFilter(
        histCol.id,
        "agent_slug = 'agente-atendimento' && version = '0.2'",
        '',
        1,
        0,
      )
      if (foundV02 && foundV02.length > 0) v02 = foundV02[0]
    } catch (_) {}
    if (!v02) {
      v02 = new Record(histCol)
      v02.set('agent_slug', 'agente-atendimento')
      v02.set('version', '0.2')
    }
    v02.set('effective_date', new Date().toISOString().replace('T', ' ').substring(0, 19) + '.000Z')
    v02.set(
      'source_document',
      'Correção do filtro de status do agente-atendimento (migration 0129, 16/12/2026) — v0.1 + valores exatos de status em português',
    )
    v02.set('system_prompt', newPrompt)
    v02.set('is_active', true)
    app.save(v02)

    // 3. Redefine o agente nativo com o prompt v0.2 e as tools da 0104
    if (typeof $ai !== 'undefined' && $ai && $ai.agents) {
      $ai.agents.define(app, {
        slug: 'agente-atendimento',
        name: 'Agente de Atendimento e Triagem (Ô Vila!)',
        description:
          'Assistente virtual do escritório VILAMAIOR: triagem, encaminhamento e preparo de ações com validação humana. Prompt v0.2 (16/12/2026) — valores de status em português.',
        systemPrompt: newPrompt,
        tier: 'fast',
        tools: [
          { collection: 'users', perms: { list: true, read: true }, actAs: 'admin' },
          { collection: 'contracts', perms: { list: true, read: true }, actAs: 'admin' },
          { collection: 'contract_services', perms: { list: true, read: true }, actAs: 'admin' },
          { collection: 'client_groups', perms: { list: true, read: true }, actAs: 'admin' },
          { collection: 'group_members', perms: { list: true, read: true }, actAs: 'admin' },
          { collection: 'appointments', perms: { list: true, read: true }, actAs: 'admin' },
          { collection: 'knowledge_base', perms: { list: true, read: true }, actAs: 'admin' },
          { collection: 'office_settings', perms: { list: true, read: true }, actAs: 'admin' },
          { collection: 'ovila_faq', perms: { list: true, read: true }, actAs: 'admin' },
          { collection: 'tasks', perms: { list: true, read: true, create: true }, actAs: 'admin' },
          {
            collection: 'ai_usage_logs',
            perms: { list: true, read: true, create: true },
            actAs: 'admin',
          },
        ],
      })
      console.log(
        '[migration 0129] agente-atendimento redefinido com prompt v0.2 (dicionário de status).',
      )
    } else {
      console.warn(
        '[migration 0129] $ai.agents indisponível — v0.2 gravada apenas em ovila_prompt_history.',
      )
    }
  },
  (app) => {
    // Down: restaura v0.1 como ativa e redefine o agente com o prompt v0.1.
    const histCol = app.findCollectionByNameOrId('ovila_prompt_history')
    let v01 = null
    let v02 = null
    try {
      const f1 = app.findRecordsByFilter(
        histCol.id,
        "agent_slug = 'agente-atendimento' && version = '0.1'",
        '',
        1,
        0,
      )
      if (f1 && f1.length > 0) v01 = f1[0]
      const f2 = app.findRecordsByFilter(
        histCol.id,
        "agent_slug = 'agente-atendimento' && version = '0.2'",
        '',
        1,
        0,
      )
      if (f2 && f2.length > 0) v02 = f2[0]
    } catch (_) {}

    if (v02) {
      v02.set('is_active', false)
      app.save(v02)
    }
    if (v01) {
      v01.set('is_active', true)
      app.save(v01)
      if (typeof $ai !== 'undefined' && $ai && $ai.agents) {
        $ai.agents.define(app, {
          slug: 'agente-atendimento',
          name: 'Agente de Atendimento e Triagem (Ô Vila!)',
          description:
            'Assistente virtual do escritório VILAMAIOR: triagem, encaminhamento e preparo de ações com validação humana. Prompt v0.1 (17/11/2026) — OV-01.',
          systemPrompt: v01.getString('system_prompt'),
          tier: 'fast',
          tools: [
            { collection: 'users', perms: { list: true, read: true }, actAs: 'admin' },
            { collection: 'contracts', perms: { list: true, read: true }, actAs: 'admin' },
            { collection: 'contract_services', perms: { list: true, read: true }, actAs: 'admin' },
            { collection: 'client_groups', perms: { list: true, read: true }, actAs: 'admin' },
            { collection: 'group_members', perms: { list: true, read: true }, actAs: 'admin' },
            { collection: 'appointments', perms: { list: true, read: true }, actAs: 'admin' },
            { collection: 'knowledge_base', perms: { list: true, read: true }, actAs: 'admin' },
            { collection: 'office_settings', perms: { list: true, read: true }, actAs: 'admin' },
            { collection: 'ovila_faq', perms: { list: true, read: true }, actAs: 'admin' },
            {
              collection: 'tasks',
              perms: { list: true, read: true, create: true },
              actAs: 'admin',
            },
            {
              collection: 'ai_usage_logs',
              perms: { list: true, read: true, create: true },
              actAs: 'admin',
            },
          ],
        })
      }
    }
  },
)
