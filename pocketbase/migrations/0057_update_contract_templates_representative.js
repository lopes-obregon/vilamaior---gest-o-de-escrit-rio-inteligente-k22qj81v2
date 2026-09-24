migrate(
  (app) => {
    try {
      const templates = app.findRecordsByFilter(
        'contract_templates',
        'contract_id = "" || contract_id = null',
        '-created',
        50,
        0,
      )

      for (const tpl of templates) {
        let content = tpl.getString('extracted_content')
        if (!content) continue

        // Se a minuta ainda tem a redação antiga sem menção ao representante e endereço do contratante
        if (
          tpl.getString('title') === 'Prestação de Serviços Contábeis Mensais' &&
          content.includes('{{cliente_cpf_cnpj}}') &&
          !content.includes('{{representante_nome}}')
        ) {
          content = content.replace(
            `**CONTRATANTE:** {{cliente_nome}}, inscrito no CPF/CNPJ sob o nº {{cliente_cpf_cnpj}}, com endereço de correspondência e e-mail {{cliente_email}}, telefone {{cliente_telefone}}, doravante denominado simplesmente **CONTRATANTE**.`,
            `**CONTRATANTE:** {{cliente_nome}}, pessoa jurídica de direito privado, inscrita sob o CNPJ nº {{cliente_cpf_cnpj}}, com sede em {{cliente_endereco}}, neste ato representada por seu Representante Legal: **{{representante_nome}}**, portador(a) do CPF nº {{representante_cpf}}, ocupante do cargo de {{representante_cargo}}, domiciliado(a) em {{representante_endereco}}, doravante denominada simplesmente **CONTRATANTE**.`,
          )
          tpl.set('extracted_content', content)
          app.save(tpl)
        } else if (
          tpl.getString('title') ===
            'Assessoria Contábil para Microempreendedor Individual (MEI)' &&
          content.includes('{{cliente_cpf_cnpj}}') &&
          !content.includes('{{representante_nome}}')
        ) {
          content = content.replace(
            `**CONTRATANTE:** {{cliente_nome}}, CPF/CNPJ nº {{cliente_cpf_cnpj}}, e-mail {{cliente_email}}, telefone {{cliente_telefone}}.`,
            `**CONTRATANTE:** {{cliente_nome}}, CNPJ/CPF nº {{cliente_cpf_cnpj}}, sediado em {{cliente_endereco}}, representado por {{representante_nome}} (CPF nº {{representante_cpf}}, cargo {{representante_cargo}}), e-mail {{cliente_email}}, telefone {{cliente_telefone}}.`,
          )
          tpl.set('extracted_content', content)
          app.save(tpl)
        }
      }
    } catch (err) {
      console.log('Aviso ao atualizar modelos de contrato com dados de representante:', err)
    }
  },
  () => {
    // Reversão não necessária / idempotente
  },
)
