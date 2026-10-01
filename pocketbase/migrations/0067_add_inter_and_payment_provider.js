migrate(
  (app) => {
    // 1. Atualizar office_settings com campos do Banco Inter e Provedor Preferido
    try {
      const officeCol = app.findCollectionByNameOrId('office_settings')

      if (!officeCol.fields.getByName('default_payment_provider')) {
        officeCol.fields.add(new TextField({ name: 'default_payment_provider' }))
      }
      if (!officeCol.fields.getByName('inter_base_url')) {
        officeCol.fields.add(new TextField({ name: 'inter_base_url' }))
      }
      if (!officeCol.fields.getByName('inter_client_id')) {
        officeCol.fields.add(new TextField({ name: 'inter_client_id' }))
      }
      if (!officeCol.fields.getByName('inter_client_secret')) {
        officeCol.fields.add(new TextField({ name: 'inter_client_secret' }))
      }
      if (!officeCol.fields.getByName('inter_cert_pem')) {
        officeCol.fields.add(new TextField({ name: 'inter_cert_pem' }))
      }
      if (!officeCol.fields.getByName('inter_key_pem')) {
        officeCol.fields.add(new TextField({ name: 'inter_key_pem' }))
      }
      if (!officeCol.fields.getByName('inter_pix_key')) {
        officeCol.fields.add(new TextField({ name: 'inter_pix_key' }))
      }
      if (!officeCol.fields.getByName('inter_environment')) {
        officeCol.fields.add(new TextField({ name: 'inter_environment' }))
      }
      if (!officeCol.fields.getByName('inter_last_sync')) {
        officeCol.fields.add(new TextField({ name: 'inter_last_sync' }))
      }
      if (!officeCol.fields.getByName('inter_account_number')) {
        officeCol.fields.add(new TextField({ name: 'inter_account_number' }))
      }

      app.save(officeCol)
    } catch (err) {
      console.log('Erro ao atualizar office_settings com campos Banco Inter:', err)
      throw err
    }

    // 2. Atualizar invoices com campos do Banco Inter e campos unificados de cobrança
    try {
      const invCol = app.findCollectionByNameOrId('invoices')

      // Provedor ativo da cobrança ('asaas' | 'inter')
      if (!invCol.fields.getByName('payment_provider')) {
        invCol.fields.add(new TextField({ name: 'payment_provider' }))
      }

      // Campos unificados/normalizados para WhatsApp, e-mail e exibição
      if (!invCol.fields.getByName('linha_digitavel')) {
        invCol.fields.add(new TextField({ name: 'linha_digitavel' }))
      }
      if (!invCol.fields.getByName('codigo_barras')) {
        invCol.fields.add(new TextField({ name: 'codigo_barras' }))
      }
      if (!invCol.fields.getByName('pix_copia_cola')) {
        invCol.fields.add(new TextField({ name: 'pix_copia_cola' }))
      }
      if (!invCol.fields.getByName('link_pagamento')) {
        invCol.fields.add(new TextField({ name: 'link_pagamento' }))
      }
      if (!invCol.fields.getByName('link_pdf_boleto')) {
        invCol.fields.add(new TextField({ name: 'link_pdf_boleto' }))
      }

      // Campos específicos do Banco Inter
      if (!invCol.fields.getByName('inter_nosso_numero')) {
        invCol.fields.add(new TextField({ name: 'inter_nosso_numero' }))
      }
      if (!invCol.fields.getByName('inter_codigo_solicitacao')) {
        invCol.fields.add(new TextField({ name: 'inter_codigo_solicitacao' }))
      }
      if (!invCol.fields.getByName('inter_status')) {
        invCol.fields.add(new TextField({ name: 'inter_status' }))
      }
      if (!invCol.fields.getByName('inter_txid')) {
        invCol.fields.add(new TextField({ name: 'inter_txid' }))
      }
      if (!invCol.fields.getByName('inter_created_at')) {
        invCol.fields.add(new TextField({ name: 'inter_created_at' }))
      }
      if (!invCol.fields.getByName('inter_last_checked_at')) {
        invCol.fields.add(new TextField({ name: 'inter_last_checked_at' }))
      }

      try {
        invCol.addIndex('idx_invoices_inter_nosso_numero', false, 'inter_nosso_numero', '')
      } catch (_) {}

      app.save(invCol)
    } catch (err) {
      console.log('Erro ao atualizar invoices com campos Banco Inter:', err)
      throw err
    }
  },
  (app) => {
    try {
      const officeCol = app.findCollectionByNameOrId('office_settings')
      const officeFields = [
        'default_payment_provider',
        'inter_base_url',
        'inter_client_id',
        'inter_client_secret',
        'inter_cert_pem',
        'inter_key_pem',
        'inter_pix_key',
        'inter_environment',
        'inter_last_sync',
        'inter_account_number',
      ]
      officeFields.forEach((f) => {
        if (officeCol.fields.getByName(f)) officeCol.fields.removeByName(f)
      })
      app.save(officeCol)
    } catch (_) {}

    try {
      const invCol = app.findCollectionByNameOrId('invoices')
      const invFields = [
        'payment_provider',
        'linha_digitavel',
        'codigo_barras',
        'pix_copia_cola',
        'link_pagamento',
        'link_pdf_boleto',
        'inter_nosso_numero',
        'inter_codigo_solicitacao',
        'inter_status',
        'inter_txid',
        'inter_created_at',
        'inter_last_checked_at',
      ]
      invFields.forEach((f) => {
        if (invCol.fields.getByName(f)) invCol.fields.removeByName(f)
      })
      try {
        invCol.removeIndex('idx_invoices_inter_nosso_numero')
      } catch (_) {}
      app.save(invCol)
    } catch (_) {}
  },
)
