migrate(
  (app) => {
    try {
      const invoicesCol = app.findCollectionByNameOrId('invoices')

      // Identificador único da cobrança no Asaas (ex: pay_080225913252)
      if (!invoicesCol.fields.getByName('asaas_payment_id')) {
        invoicesCol.fields.add(new TextField({ name: 'asaas_payment_id' }))
      }

      // URL pública da fatura/checkout Asaas (ex: https://www.asaas.com/i/xxx)
      if (!invoicesCol.fields.getByName('asaas_payment_url')) {
        invoicesCol.fields.add(new TextField({ name: 'asaas_payment_url' }))
      }

      // Status da cobrança retornado pelo Asaas (ex: PENDING, RECEIVED, CONFIRMED, OVERDUE)
      if (!invoicesCol.fields.getByName('asaas_payment_status')) {
        invoicesCol.fields.add(new TextField({ name: 'asaas_payment_status' }))
      }

      // Forma de cobrança gerada (ex: BOLETO, PIX, CREDIT_CARD, UNDEFINED)
      if (!invoicesCol.fields.getByName('asaas_billing_type')) {
        invoicesCol.fields.add(new TextField({ name: 'asaas_billing_type' }))
      }

      // Valor líquido após taxa Asaas
      if (!invoicesCol.fields.getByName('asaas_net_value')) {
        invoicesCol.fields.add(new NumberField({ name: 'asaas_net_value' }))
      }

      // Valor da multa por atraso configurada na cobrança
      if (!invoicesCol.fields.getByName('asaas_late_fee_value')) {
        invoicesCol.fields.add(new NumberField({ name: 'asaas_late_fee_value' }))
      }

      // Linha digitável do boleto
      if (!invoicesCol.fields.getByName('asaas_identification_field')) {
        invoicesCol.fields.add(new TextField({ name: 'asaas_identification_field' }))
      }

      // URL de download em PDF do boleto bancário
      if (!invoicesCol.fields.getByName('asaas_bank_slip_url')) {
        invoicesCol.fields.add(new TextField({ name: 'asaas_bank_slip_url' }))
      }

      // Código copia-e-cola Pix (payload)
      if (!invoicesCol.fields.getByName('asaas_pix_payload')) {
        invoicesCol.fields.add(new TextField({ name: 'asaas_pix_payload' }))
      }

      // Imagem do QR Code Pix (Base64)
      if (!invoicesCol.fields.getByName('asaas_pix_qr_code')) {
        invoicesCol.fields.add(new TextField({ name: 'asaas_pix_qr_code' }))
      }

      // Data de criação da cobrança no Asaas
      if (!invoicesCol.fields.getByName('asaas_created_at')) {
        invoicesCol.fields.add(new TextField({ name: 'asaas_created_at' }))
      }

      // Data da última sincronização ou consulta de status
      if (!invoicesCol.fields.getByName('asaas_last_checked_at')) {
        invoicesCol.fields.add(new TextField({ name: 'asaas_last_checked_at' }))
      }

      // Adicionar índice para busca ágil por asaas_payment_id
      try {
        invoicesCol.addIndex('idx_invoices_asaas_payment_id', false, 'asaas_payment_id', '')
      } catch (_) {}

      app.save(invoicesCol)
    } catch (err) {
      console.log('Erro ao adicionar campos Asaas na coleção invoices:', err)
      throw err
    }
  },
  (app) => {
    try {
      const invoicesCol = app.findCollectionByNameOrId('invoices')
      const fields = [
        'asaas_payment_id',
        'asaas_payment_url',
        'asaas_payment_status',
        'asaas_billing_type',
        'asaas_net_value',
        'asaas_late_fee_value',
        'asaas_identification_field',
        'asaas_bank_slip_url',
        'asaas_pix_payload',
        'asaas_pix_qr_code',
        'asaas_created_at',
        'asaas_last_checked_at',
      ]
      fields.forEach((f) => {
        if (invoicesCol.fields.getByName(f)) {
          invoicesCol.fields.removeByName(f)
        }
      })
      try {
        invoicesCol.removeIndex('idx_invoices_asaas_payment_id')
      } catch (_) {}
      app.save(invoicesCol)
    } catch (_) {}
  },
)
