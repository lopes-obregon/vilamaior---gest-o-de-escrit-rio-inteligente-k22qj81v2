// fiscal_status_cron.js — cron fiscal_status_sync (*/15): varre fiscal_documents
// com status = 'processando' e consulta o provedor (Focus NFe) por documento,
// usando o adapter globalThis.__fiscal* de fiscal_nfe.js (NÃO alterado aqui).
//
// Flag de desligamento: FISCAL_SYNC_DISABLED=true (via set_env) — avaliada
// DENTRO do callback (pool de VM do JSVM não compartilha top-level).
// Regras do JSVM: aspas simples + {:param}; nenhum throw fora do catch.

cronAdd('fiscal_status_sync', '*/15 * * * *', () => {
  try {
    const disabled = String($os.getenv('FISCAL_SYNC_DISABLED') || '') === 'true'
    if (disabled) {
      console.log('[fiscal_status_sync] desligado por FISCAL_SYNC_DISABLED=true')
      return
    }

    let docs = []
    try {
      docs = $app.findRecordsByFilter('fiscal_documents', 'status = {:st}', '-created', 50, 0, {
        st: 'processando',
      })
    } catch (findErr) {
      console.error('[fiscal_status_sync] falha ao buscar documentos processando:', findErr)
      return
    }

    if (!docs || docs.length === 0) {
      console.log('[fiscal_status_sync] nenhum documento em processamento')
      return
    }

    console.log('[fiscal_status_sync] consultando ' + docs.length + ' documento(s)')

    for (let i = 0; i < docs.length; i++) {
      const doc = docs[i]
      const docId = String(doc.id || '')
      try {
        const resultado = globalThis.__fiscalQueryStatus(doc)
        if (resultado && resultado.ok) {
          const novoStatus = String(
            (resultado.doc && resultado.doc.getString('status')) || doc.getString('status') || '',
          )
          console.log(
            '[fiscal_status_sync] documento ' + docId + ' atualizado para status: ' + novoStatus,
          )
        } else {
          console.log(
            '[fiscal_status_sync] documento ' +
              docId +
              ' sem alteração: ' +
              String((resultado && resultado.error) || 'motivo não informado'),
          )
        }
      } catch (docErr) {
        // erro por documento não interrompe o lote
        console.error('[fiscal_status_sync] erro no documento ' + docId + ':', docErr)
      }
    }
  } catch (cronErr) {
    // nenhum throw fora do catch — o cron nunca derruba o processo
    console.error('[fiscal_status_sync] erro geral do cron:', cronErr)
  }
})
