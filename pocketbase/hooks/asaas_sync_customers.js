// Endpoint para sincronização de clientes locais com o Asaas
// POST /backend/v1/asaas/sync-customers
// Regras obrigatórias da documentação oficial Asaas e contexto do usuário:
// 1. A API permite clientes duplicados — consultar clientes existentes por cpfCnpj antes de criar
// 2. Se já existir por cpfCnpj no Asaas ou tiver asaas_customer_id, ATUALIZAR (PUT /v3/customers/{id}) em vez de criar
// 3. Em caso de timeout/resposta inconclusiva, verificar se o cadastro foi criado antes de repetir
// 4. postalCode com addressNumber separado
// 5. foreignCustomer: true/false
// 6. externalReference = id interno do registro no Ô Vila!
// 7. Retornar resumo: N criados, N atualizados, N ignorados (sem CPF/CNPJ), N com erro (formatado errors[].description)

routerAdd(
  'POST',
  '/backend/v1/asaas/sync-customers',
  (e) => {
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('auth required')

    const userRole = e.auth.getString('role')
    if (userRole !== 'admin' && userRole !== 'contador') {
      return e.forbiddenError('Apenas administradores e contadores podem sincronizar clientes')
    }

    // Carregar configurações de office_settings
    let office = null
    try {
      const records = $app.findRecordsByFilter('office_settings', '', '-created', 1, 0)
      if (records && records.length > 0) office = records[0]
    } catch (_) {}

    let baseUrl = office ? office.getString('asaas_base_url') : ''
    let apiKey = office ? office.getString('asaas_api_key') : ''

    if (baseUrl.endsWith('/')) baseUrl = baseUrl.slice(0, -1)

    if (!baseUrl || !apiKey) {
      return e.json(400, {
        success: false,
        message:
          'Integração com Asaas não configurada. Configure a URL base e a chave de API do Asaas antes de sincronizar.',
      })
    }

    // Buscar clientes ativos no sistema (coleção users com role = 'client')
    let clients = []
    try {
      clients = $app.findRecordsByFilter(
        '_pb_users_auth_',
        "role = 'client' && (contract_status = 'ativo' || is_active = true)",
        'name',
        500,
        0,
      )
    } catch (err) {
      return e.json(500, {
        success: false,
        message: 'Erro ao consultar clientes no sistema: ' + (err?.message || err),
      })
    }

    if (!clients || clients.length === 0) {
      return e.json(200, {
        success: true,
        message: 'Nenhum cliente ativo encontrado para sincronização.',
        result: {
          total: 0,
          created: 0,
          updated: 0,
          ignored: 0,
          errors: 0,
          timestamp: new Date().toISOString(),
          details: [],
        },
      })
    }

    let createdCount = 0
    let updatedCount = 0
    let ignoredCount = 0
    let errorCount = 0
    const details = []

    const cleanDigits = (str) => {
      if (!str) return ''
      return String(str).replace(/\D/g, '')
    }

    const sanitizePhone = (phoneStr) => {
      if (!phoneStr) return ''
      let digits = cleanDigits(phoneStr)
      if (digits.startsWith('55') && digits.length >= 12) {
        digits = digits.slice(2)
      }
      return digits
    }

    // Headers comuns para requisições ao Asaas
    const requestHeaders = {
      access_token: apiKey,
      'Content-Type': 'application/json',
      'User-Agent': 'OVila-GestaoEscritorio/1.0',
    }

    for (let i = 0; i < clients.length; i++) {
      const client = clients[i]
      const clientId = client.id || client.getString('id') || `client_${i}`
      const clientName = client.getString('name') || 'Cliente Sem Nome'
      const rawTaxId = client.getString('tax_id') || ''
      const cpfCnpj = cleanDigits(rawTaxId)

      // Regra da doc Asaas: CPF/CNPJ é obrigatório
      if (!cpfCnpj || (cpfCnpj.length !== 11 && cpfCnpj.length !== 14)) {
        ignoredCount++
        details.push({
          client_id: clientId,
          name: clientName,
          status: 'ignored',
          reason: 'CPF/CNPJ ausente ou com tamanho inválido (obrigatório pelo Asaas)',
        })
        continue
      }

      // Montar payload com dados do cliente
      const rawEmail = client.getString('email') || ''
      const isPlaceholder = !rawEmail || /client_[0-9a-f-]+@placeholder\.com/.test(rawEmail)
      const email = isPlaceholder ? '' : rawEmail.trim()

      const phoneRaw = client.getString('phone') || ''
      const phoneDigits = sanitizePhone(phoneRaw)
      let phone = ''
      let mobilePhone = ''
      if (phoneDigits.length === 10) {
        phone = phoneDigits
      } else if (phoneDigits.length === 11) {
        mobilePhone = phoneDigits
      } else if (phoneDigits.length > 0) {
        mobilePhone = phoneDigits
      }

      const address = client.getString('address_street') || ''
      const addressNumber = client.getString('address_number') || ''
      const complement = client.getString('address_complement') || ''
      const province = client.getString('address_neighborhood') || ''
      const postalCode = cleanDigits(client.getString('address_zip') || '')
      const observations = client.getString('description') || ''
      const isForeign = Boolean(client.getBool('foreign_customer'))

      const payload = {
        name: clientName,
        cpfCnpj: cpfCnpj,
        externalReference: clientId,
      }
      if (email) payload.email = email
      if (phone) payload.phone = phone
      if (mobilePhone) payload.mobilePhone = mobilePhone
      if (address) payload.address = address
      if (addressNumber) payload.addressNumber = addressNumber
      if (complement) payload.complement = complement
      if (province) payload.province = province
      if (postalCode) payload.postalCode = postalCode
      if (observations) payload.observations = observations
      if (isForeign) payload.foreignCustomer = true

      let existingAsaasId = (client.getString('asaas_customer_id') || '').trim()

      // Se ainda não temos o asaas_customer_id salvo, consultar Asaas por cpfCnpj para evitar duplicados
      if (!existingAsaasId) {
        try {
          const searchRes = $http.send({
            url: `${baseUrl}/v3/customers?cpfCnpj=${cpfCnpj}`,
            method: 'GET',
            headers: requestHeaders,
            timeout: 12,
          })

          if (searchRes.statusCode === 200) {
            const listJson = searchRes.json || {}
            if (Array.isArray(listJson.data) && listJson.data.length > 0) {
              existingAsaasId = listJson.data[0].id
            }
          }
        } catch (searchErr) {
          console.log('Aviso: falha na busca prévia por cpfCnpj:', searchErr)
        }
      }

      // Se já possui cadastro no Asaas, executar PUT (atualização)
      if (existingAsaasId) {
        try {
          const putRes = $http.send({
            url: `${baseUrl}/v3/customers/${existingAsaasId}`,
            method: 'PUT',
            headers: requestHeaders,
            body: JSON.stringify(payload),
            timeout: 15,
          })

          if (putRes.statusCode >= 200 && putRes.statusCode < 300) {
            const resData = putRes.json || {}
            const returnedId = resData.id || existingAsaasId

            client.set('asaas_customer_id', returnedId)
            client.set('asaas_synced_at', new Date().toISOString())
            try {
              $app.save(client)
            } catch (saveErr) {
              console.log('Erro ao salvar asaas_customer_id no cliente:', saveErr)
            }

            updatedCount++
            details.push({
              client_id: clientId,
              name: clientName,
              asaas_id: returnedId,
              status: 'updated',
              cpfCnpj: cpfCnpj,
            })
            continue
          }

          // Se deu 404 (cliente foi removido no Asaas), tentar criar abaixo
          if (putRes.statusCode === 404) {
            existingAsaasId = ''
          } else {
            let errMsg = `HTTP ${putRes.statusCode}`
            try {
              const errBody = putRes.json || {}
              if (Array.isArray(errBody.errors) && errBody.errors.length > 0) {
                errMsg = errBody.errors.map((it) => it.description || it.code).join('; ')
              }
            } catch (_) {}

            errorCount++
            details.push({
              client_id: clientId,
              name: clientName,
              status: 'error',
              error: errMsg,
            })
            continue
          }
        } catch (putErr) {
          errorCount++
          details.push({
            client_id: clientId,
            name: clientName,
            status: 'error',
            error: putErr?.message || 'Erro de comunicação ao atualizar cliente no Asaas',
          })
          continue
        }
      }

      // Criar novo cliente: POST /v3/customers
      let createdOk = false
      try {
        const postRes = $http.send({
          url: `${baseUrl}/v3/customers`,
          method: 'POST',
          headers: requestHeaders,
          body: JSON.stringify(payload),
          timeout: 15,
        })

        if (postRes.statusCode >= 200 && postRes.statusCode < 300) {
          const resData = postRes.json || {}
          const newId = resData.id

          if (newId) {
            client.set('asaas_customer_id', newId)
            client.set('asaas_synced_at', new Date().toISOString())
            try {
              $app.save(client)
            } catch (saveErr) {
              console.log('Erro ao salvar asaas_customer_id após criação:', saveErr)
            }

            createdCount++
            createdOk = true
            details.push({
              client_id: clientId,
              name: clientName,
              asaas_id: newId,
              status: 'created',
              cpfCnpj: cpfCnpj,
            })
          }
        } else {
          let errMsg = `HTTP ${postRes.statusCode}`
          try {
            const errBody = postRes.json || {}
            if (Array.isArray(errBody.errors) && errBody.errors.length > 0) {
              errMsg = errBody.errors.map((it) => it.description || it.code).join('; ')
            }
          } catch (_) {}

          errorCount++
          details.push({
            client_id: clientId,
            name: clientName,
            status: 'error',
            error: errMsg,
          })
          continue
        }
      } catch (postErr) {
        // Regra recomendada da documentação do Asaas:
        // "Em caso de timeout ou resposta inconclusiva, consulte os clientes existentes antes de repetir a criação."
        console.log('Timeout/erro ao criar cliente no Asaas. Reconsultando por cpfCnpj...', postErr)
        try {
          const checkRes = $http.send({
            url: `${baseUrl}/v3/customers?cpfCnpj=${cpfCnpj}`,
            method: 'GET',
            headers: requestHeaders,
            timeout: 12,
          })
          if (checkRes.statusCode === 200) {
            const listJson = checkRes.json || {}
            if (Array.isArray(listJson.data) && listJson.data.length > 0) {
              const foundId = listJson.data[0].id
              client.set('asaas_customer_id', foundId)
              client.set('asaas_synced_at', new Date().toISOString())
              try {
                $app.save(client)
              } catch (_) {}

              createdCount++
              createdOk = true
              details.push({
                client_id: clientId,
                name: clientName,
                asaas_id: foundId,
                status: 'created',
                note: 'Recuperado com sucesso após verificação de timeout',
              })
            }
          }
        } catch (_) {}

        if (!createdOk) {
          errorCount++
          details.push({
            client_id: clientId,
            name: clientName,
            status: 'error',
            error: postErr?.message || 'Timeout/falha de rede na criação',
          })
        }
      }
    }

    const nowIso = new Date().toISOString()
    const syncSummary = {
      total: clients.length,
      created: createdCount,
      updated: updatedCount,
      ignored: ignoredCount,
      errors: errorCount,
      timestamp: nowIso,
      details: details.slice(0, 50),
    }

    // Persistir o log do último sync em office_settings
    if (office) {
      try {
        office.set('asaas_last_sync', nowIso)
        office.set('asaas_last_sync_result', syncSummary)
        $app.save(office)
      } catch (err) {
        console.log('Erro ao salvar asaas_last_sync em office_settings:', err)
      }
    }

    return e.json(200, {
      success: true,
      message: `Sincronização concluída: ${createdCount} criados, ${updatedCount} atualizados, ${ignoredCount} ignorados, ${errorCount} erros.`,
      result: syncSummary,
    })
  },
  $apis.requireAuth(),
)
