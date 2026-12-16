/// <reference path="../pb_data/types.d.ts" />
// Migration 0130 — prompt v0.3 do agente-atendimento: inclui 'pausado' no
// dicionário de status de contracts.
//
// Verificado por db_query (16/12/2026): o prompt v0.2 ativo NÃO contém o valor
// 'pausado' — perguntas sobre contratos pausados/suspensos retornam vazio mesmo
// havendo contratos nesses status na base real (valores usados na base:
// 'ativo', 'inativo', 'suspenso', 'rascunho', 'encerrado').
//
// O que esta migration faz (a 0129 NÃO é editada):
//   1. Lê o prompt v0.2 ativo em ovila_prompt_history (fonte da verdade,
//      sem duplicar texto aqui) e remove TODAS as seções de filtro de status
//      legadas (a v0.2 carregava mais de uma — resíduo que estourava o limite
//      de caracteres), anexando UMA seção v0.3 única e compacta, com os
//      valores exatos em português — incluindo 'pausado' — e a proibição de
//      filtros em inglês ('active'/'suspended').
//   2. Grava a v0.3 no histórico (is_active=true) e desativa a v0.2.
//   3. Redefine o agente nativo com o prompt v0.3 e as MESMAS tools da 0129.
//
// GUARD: se o prompt resultante exceder 4900 caracteres (limite duro — a 0129
// já foi bloqueada por exceder), lança erro com o tamanho real.
migrate(
  (app) => {
    // Seção v0.3: valores exatos de status, com 'pausado' explícito.
    // COMPACTA de propósito: a base v0.2 limpa fica em ~4651 chars e o limite
    // duro é 4900 — a seção tem de caber em ~245 caracteres.
    const SECTION_V03 = `

## FILTRO DE STATUS (v0.3)
contracts.status usa SOMENTE estes valores EXATOS: 'ativo','pausado','inativo','suspenso','encerrado','rascunho'. Inglês ('active','suspended') não existe. Ativos = status 'ativo'.`

    // Remove TODAS as seções que tratem de filtro/status antigo: cabeçalho
    // '## ...' contendo 'FILTRO' (uma seção vai do cabeçalho até o próximo
    // '\n## ' ou o fim da string), OU qualquer trecho que ainda mencione
    // "contracts.status" fora de seção com cabeçalho (págrafo solto de
    // migration anterior). Idempotente: pode rodar de novo sem duplicar.
    const stripFilterSections = (prompt) => {
      let out = String(prompt || '')
      let idx = out.indexOf('## ')
      while (idx >= 0) {
        const lineEnd = out.indexOf('\n', idx)
        const header = lineEnd >= 0 ? out.substring(idx, lineEnd) : out.substring(idx)
        if (header.indexOf('FILTRO') >= 0) {
          const nextHeader = out.indexOf('\n## ', lineEnd >= 0 ? lineEnd : idx)
          out =
            nextHeader >= 0
              ? out.substring(0, idx) + out.substring(nextHeader + 1)
              : out.substring(0, idx)
          idx = out.indexOf('## ', idx)
        } else {
          idx = out.indexOf('## ', lineEnd >= 0 ? lineEnd + 1 : idx + 3)
        }
      }
      // Págrafos soltos com 'contracts.status' (fora de seção '## ...')
      let loose = out.indexOf('contracts.status')
      while (loose >= 0) {
        const prevBr = out.lastIndexOf('\n', loose)
        const nextBr = out.indexOf('\n', loose)
        out =
          out.substring(0, prevBr >= 0 ? prevBr : 0) + (nextBr >= 0 ? out.substring(nextBr) : '')
        loose = out.indexOf('contracts.status')
      }
      return out
    }

    const histCol = app.findCollectionByNameOrId('ovila_prompt_history')

    // 1. Base = prompt v0.2 ativo do espelho governado
    let basePrompt = ''
    let v02 = null
    const foundV02 = app.findRecordsByFilter(
      histCol.id,
      "agent_slug = 'agente-atendimento' && version = '0.2'",
      '',
      1,
      0,
    )
    if (foundV02 && foundV02.length > 0) {
      v02 = foundV02[0]
      basePrompt = v02.getString('system_prompt') || ''
    }
    if (!basePrompt) {
      throw new Error(
        '[migration 0130] prompt v0.2 do agente-atendimento não encontrado em ovila_prompt_history',
      )
    }

    // Guard: idempotente (remove seções antigas antes de anexar UMA) e valida
    // o limite duro de 4900 caracteres antes de gravar.
    const newPrompt = stripFilterSections(basePrompt).trimEnd() + SECTION_V03
    if (newPrompt.length > 4900) {
      throw new Error(
        '[migration 0130] prompt v0.3 excede 4900 caracteres (tamanho real: ' +
          newPrompt.length +
          ') — reduza a seção antes de aplicar.',
      )
    }

    // 2. Histórico: desativa a v0.2, grava/atualiza a v0.3 como ativa
    if (v02.getBool('is_active')) {
      v02.set('is_active', false)
      app.save(v02)
    }

    let v03 = null
    try {
      const foundV03 = app.findRecordsByFilter(
        histCol.id,
        "agent_slug = 'agente-atendimento' && version = '0.3'",
        '',
        1,
        0,
      )
      if (foundV03 && foundV03.length > 0) v03 = foundV03[0]
    } catch (_) {}
    if (!v03) {
      v03 = new Record(histCol)
      v03.set('agent_slug', 'agente-atendimento')
      v03.set('version', '0.3')
    }
    v03.set('effective_date', new Date().toISOString().replace('T', ' ').substring(0, 19) + '.000Z')
    v03.set(
      'source_document',
      'Correção do dicionário de status do agente-atendimento (migration 0130, 16/12/2026) — v0.2 + valor pausado',
    )
    v03.set('system_prompt', newPrompt)
    v03.set('is_active', true)
    app.save(v03)

    // 3. Redefine o agente nativo com o prompt v0.3 e as tools da 0129
    if (typeof $ai !== 'undefined' && $ai && $ai.agents) {
      $ai.agents.define(app, {
        slug: 'agente-atendimento',
        name: 'Agente de Atendimento e Triagem (Ô Vila!)',
        description:
          'Assistente virtual do escritório VILAMAIOR: triagem, encaminhamento e preparo de ações com validação humana. Prompt v0.3 (16/12/2026) — dicionário de status com pausado.',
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
        '[migration 0130] agente-atendimento redefinido com prompt v0.3 (status com pausado).',
      )
    } else {
      console.warn(
        '[migration 0130] $ai.agents indisponível — v0.3 gravada apenas em ovila_prompt_history.',
      )
    }
  },
  (app) => {
    // Down: restaura v0.2 como ativa e redefine o agente com o prompt v0.2.
    const histCol = app.findCollectionByNameOrId('ovila_prompt_history')
    let v02 = null
    let v03 = null
    try {
      const f2 = app.findRecordsByFilter(
        histCol.id,
        "agent_slug = 'agente-atendimento' && version = '0.2'",
        '',
        1,
        0,
      )
      if (f2 && f2.length > 0) v02 = f2[0]
      const f3 = app.findRecordsByFilter(
        histCol.id,
        "agent_slug = 'agente-atendimento' && version = '0.3'",
        '',
        1,
        0,
      )
      if (f3 && f3.length > 0) v03 = f3[0]
    } catch (_) {}

    if (v03) {
      v03.set('is_active', false)
      app.save(v03)
    }
    if (v02) {
      v02.set('is_active', true)
      app.save(v02)
      if (typeof $ai !== 'undefined' && $ai && $ai.agents) {
        $ai.agents.define(app, {
          slug: 'agente-atendimento',
          name: 'Agente de Atendimento e Triagem (Ô Vila!)',
          description:
            'Assistente virtual do escritório VILAMAIOR: triagem, encaminhamento e preparo de ações com validação humana. Prompt v0.2 (16/12/2026) — valores de status em português.',
          systemPrompt: v02.getString('system_prompt'),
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
