/// <reference path="../pb_data/types.d.ts" />
// 0121 — Correção de dados APROVADA pelo usuário (21/11/2026):
// as 12 faturas do lote FAT-202610 estão com status 'em_atraso' e devem voltar
// para 'pendente'. Backup pré-alteração: pocketbase/backups/2026-11-21_fat-202610-antes.json
// FAT-202608 (caso JAKSON) NÃO é tocado. Idempotente: só altera o que está em
// 'em_atraso' com invoice_number começando por FAT-202610.
migrate(
  (app) => {
    const alvo = app.findRecordsByFilter(
      'invoices',
      "invoice_number ~ 'FAT-202610' && status = 'em_atraso'",
      'invoice_number',
      0,
      0,
    )
    let n = 0
    for (const inv of alvo) {
      inv.set('status', 'pendente')
      app.save(inv)
      n++
    }
    console.log('[0121] FAT-202610 devolvidas para pendente: ' + n)

    // Prova: nenhuma FAT-202610 pode continuar em_atraso
    const restantes = app.findRecordsByFilter(
      'invoices',
      "invoice_number ~ 'FAT-202610' && status = 'em_atraso'",
      'invoice_number',
      0,
      0,
    )
    if (restantes.length > 0) {
      throw new Error('[0121] Falha: ainda existem FAT-202610 em_atraso: ' + restantes.length)
    }
    console.log('[0121] OK')
  },
  (app) => {
    // Down: devolve as FAT-202610 pendente (sem transação vinculada) para em_atraso,
    // estado em que estavam antes desta correção.
    const alvo = app.findRecordsByFilter(
      'invoices',
      "invoice_number ~ 'FAT-202610' && status = 'pendente' && transaction_id = ''",
      'invoice_number',
      0,
      0,
    )
    for (const inv of alvo) {
      inv.set('status', 'em_atraso')
      app.save(inv)
    }
  },
)
