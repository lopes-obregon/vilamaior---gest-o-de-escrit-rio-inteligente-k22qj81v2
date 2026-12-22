import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'
import { valorPorExtenso, percentualPorExtenso } from '@/lib/extenso'
import { formatBRDateExtenso, formatBRDate } from '@/lib/date-utils'

export interface ContractTemplateItem {
  id: string
  contract_id?: string
  title?: string
  description?: string
  periodicity?: 'mensal' | 'trimestral' | 'anual'
  default_value?: number
  is_active?: boolean
  file?: string
  extracted_content?: string
  created: string
  updated: string
}

export interface ContractTemplateFormData {
  title: string
  description?: string
  periodicity?: 'mensal' | 'trimestral' | 'anual'
  default_value?: number
  is_active?: boolean
  extracted_content?: string
  contract_id?: string
}

/**
 * Busca templates vinculados a um contrato específico (compatibilidade retroativa)
 */
export const getContractTemplates = (contractId: string) =>
  dedupeRequest(`contract_templates:${contractId}`, () =>
    withRetry(() =>
      pb.collection('contract_templates').getFullList<ContractTemplateItem>({
        filter: `contract_id = "${contractId}"`,
        sort: '-created',
      }),
    ),
  )

/**
 * Busca todos os modelos de contrato reutilizáveis / mestres (onde contract_id é vazio ou nulo)
 * ou todos os templates caso includeContractSpecific seja true.
 */
export const getAllContractTemplates = (includeContractSpecific = false) =>
  dedupeRequest(`contract_templates:all:${includeContractSpecific}`, () =>
    withRetry(() => {
      const filter = includeContractSpecific ? '' : 'contract_id = "" || contract_id = null'
      return pb.collection('contract_templates').getFullList<ContractTemplateItem>({
        filter: filter || undefined,
        sort: '-created',
      })
    }),
  )

export const MAX_CONTRACT_TEMPLATE_LENGTH = 100000

function sanitizeTemplatePayload(
  data: FormData | Record<string, any>,
): FormData | Record<string, any> {
  if (data instanceof FormData) {
    if (data.has('extracted_content')) {
      const val = data.get('extracted_content')
      if (typeof val === 'string' && val.length > MAX_CONTRACT_TEMPLATE_LENGTH) {
        data.set('extracted_content', val.slice(0, MAX_CONTRACT_TEMPLATE_LENGTH))
      }
    }
    return data
  }

  if (data && typeof data === 'object') {
    if (
      typeof data.extracted_content === 'string' &&
      data.extracted_content.length > MAX_CONTRACT_TEMPLATE_LENGTH
    ) {
      return {
        ...data,
        extracted_content: data.extracted_content.slice(0, MAX_CONTRACT_TEMPLATE_LENGTH),
      }
    }
  }

  return data
}

export const createContractTemplate = (data: FormData | Record<string, any>) =>
  pb.collection('contract_templates').create<ContractTemplateItem>(sanitizeTemplatePayload(data))

export const updateContractTemplate = (id: string, data: FormData | Record<string, any>) =>
  pb
    .collection('contract_templates')
    .update<ContractTemplateItem>(id, sanitizeTemplatePayload(data))

export const deleteContractTemplate = (id: string) => pb.collection('contract_templates').delete(id)

export interface ExtractContractResponse {
  success: boolean
  extracted_content?: string
  file_name?: string
  file_size?: number
  error?: string
}

export const extractContractWithAI = async (file: File): Promise<ExtractContractResponse> => {
  const formData = new FormData()
  formData.append('file', file)

  const url = `${import.meta.env.VITE_POCKETBASE_URL || ''}/backend/v1/extract-contract-template`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: pb.authStore.token,
    },
    body: formData,
  })

  if (!res.ok) {
    const errText = await res.text()
    let msg = 'Erro ao processar o arquivo com IA'
    try {
      const errJson = JSON.parse(errText)
      if (errJson.message || errJson.error) msg = errJson.message || errJson.error
    } catch {
      /* intentionally ignored */
    }
    throw new Error(msg)
  }

  return res.json()
}

/**
 * Variáveis padrão para interpolação nos modelos de contrato
 */
export const CONTRACT_TEMPLATE_VARIABLES = [
  {
    key: '{{cliente_nome}}',
    label: 'Nome / Razão Social do Cliente',
    description: 'Nome do cliente contratante',
  },
  {
    key: '{{cliente_cpf_cnpj}}',
    label: 'CPF / CNPJ do Cliente',
    description: 'Documento formatado do contratante',
  },
  {
    key: '{{cliente_email}}',
    label: 'E-mail do Cliente',
    description: 'E-mail cadastrado do contratante',
  },
  {
    key: '{{cliente_telefone}}',
    label: 'Telefone do Cliente',
    description: 'Telefone com DDD do contratante',
  },
  {
    key: '{{cliente_endereco}}',
    label: 'Endereço / Obs do Cliente',
    description: 'Endereço ou dados da Receita/descrição',
  },
  {
    key: '{{representante_nome}}',
    label: 'Nome do Representante Legal',
    description: 'Nome completo do representante/sócio',
  },
  {
    key: '{{representante_cpf}}',
    label: 'CPF do Representante Legal',
    description: 'CPF formatado do representante',
  },
  {
    key: '{{representante_cargo}}',
    label: 'Cargo / Qualificação do Representante',
    description: 'Ex: Sócio-Administrador, Procurador',
  },
  {
    key: '{{representante_endereco}}',
    label: 'Endereço do Representante',
    description: 'Endereço próprio ou da empresa',
  },
  {
    key: '{{representante_endereco_completo}}',
    label: 'Endereço Completo do Representante',
    description: 'Endereço estruturado e legível do representante',
  },
  {
    key: '{{valor_mensal}}',
    label: 'Valor do Contrato (Formatado)',
    description: 'Ex: R$ 1.500,00',
  },
  {
    key: '{{valor_extenso}}',
    label: 'Valor por Extenso',
    description: 'Ex: um mil e quinhentos reais',
  },
  {
    key: '{{multa_atraso}}',
    label: 'Multa por Atraso (%)',
    description: 'Ex: 10% (DEZ POR CENTO) definido no contrato',
  },
  {
    key: '{{periodicidade}}',
    label: 'Periodicidade (mensal/trimestral/anual)',
    description: 'Frequência de faturamento',
  },
  {
    key: '{{dia_vencimento}}',
    label: 'Dia de Vencimento',
    description: 'Dia do mês para faturamento (ex: 10)',
  },
  {
    key: '{{data_inicio}}',
    label: 'Data de Início',
    description: 'Data de início da vigência em formato BR',
  },
  {
    key: '{{data_fim}}',
    label: 'Data de Fim / Vencimento',
    description: 'Data de término ou indeterminado',
  },
  {
    key: '{{data_atual}}',
    label: 'Data Atual por Extenso',
    description: 'Data de hoje para assinatura (Ex: 01 de Julho de 2024)',
  },
  {
    key: '{{escritorio_nome}}',
    label: 'Nome da Contratada (Escritório)',
    description: 'Razão social da contabilidade',
  },
  {
    key: '{{escritorio_cnpj}}',
    label: 'CNPJ do Escritório',
    description: 'Documento da contratada',
  },
  {
    key: '{{escritorio_endereco}}',
    label: 'Endereço da Sede do Escritório',
    description: 'Endereço completo configurado para a sede do escritório contábil',
  },
  {
    key: '{{escritorio_cidade_uf}}',
    label: 'Cidade/UF do Escritório',
    description: 'Localidade do escritório',
  },
  {
    key: '{{escritorio_responsavel}}',
    label: 'Responsável Técnico',
    description: 'Nome e CRC/CRA do contador',
  },
] as const

/**
 * Preenche as variáveis {{tag}} de um modelo com os dados concretos do cliente e contrato
 */
export function renderContractTemplate(
  templateContent: string,
  params: {
    client: {
      name?: string
      tax_id?: string
      email?: string
      phone?: string
      description?: string
      contract_billing_day?: number | string
      address_street?: string
      address_number?: string
      address_complement?: string
      address_neighborhood?: string
      address_city?: string
      address_uf?: string
      address_zip?: string
      has_representative?: boolean
      representative_name?: string
      representative_cpf?: string
      representative_position?: string
      representative_same_address?: boolean
      representative_address_street?: string
      representative_address_number?: string
      representative_address_complement?: string
      representative_address_neighborhood?: string
      representative_address_city?: string
      representative_address_uf?: string
      representative_address_zip?: string
    }
    contract: {
      value?: number
      billing_period?: string
      late_fee_percent?: number
      start_date?: string
      end_date?: string
    }
    office?: {
      office_name?: string
      tax_id?: string
      address?: string
      city_state?: string
      representative_name?: string
      representative_role?: string
      contract_variables?: Array<{ name: string; default_value?: string }>
    }
    customVariables?: Record<string, string>
  },
): string {
  if (!templateContent) return ''

  const fmtNumberBR = (val: number) =>
    new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
      val || 0,
    )

  const fmtCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  const fmtDate = (d?: string) => {
    if (!d) return 'Indeterminado'
    try {
      const s = d.slice(0, 10).split('-')
      if (s.length === 3) return `${s[2]}/${s[1]}/${s[0]}`
      return formatBRDate(d)
    } catch {
      return d
    }
  }

  // Montagem do endereço formatado do cliente — usa APENAS campos de endereço estruturados
  // NUNCA usa params.client.description como fallback para evitar que a atividade da empresa vire endereço.
  const clientParts = [
    params.client.address_street,
    params.client.address_number ? `nº ${params.client.address_number}` : '',
    params.client.address_complement,
    params.client.address_neighborhood,
    params.client.address_city && params.client.address_uf
      ? `${params.client.address_city}/${params.client.address_uf}`
      : params.client.address_city || params.client.address_uf,
    params.client.address_zip ? `CEP: ${params.client.address_zip}` : '',
  ]
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean)

  const hasClientAddress = clientParts.length > 0
  const clientAddressStr = hasClientAddress ? clientParts.join(', ') : ''

  // Montagem do endereço formatado do representante
  let repAddressStr = ''
  if (params.client.has_representative) {
    if (params.client.representative_same_address !== false) {
      repAddressStr = clientAddressStr
    } else {
      const repParts = [
        params.client.representative_address_street,
        params.client.representative_address_number
          ? `nº ${params.client.representative_address_number}`
          : '',
        params.client.representative_address_complement,
        params.client.representative_address_neighborhood,
        params.client.representative_address_city && params.client.representative_address_uf
          ? `${params.client.representative_address_city}/${params.client.representative_address_uf}`
          : params.client.representative_address_city || params.client.representative_address_uf,
        params.client.representative_address_zip
          ? `CEP: ${params.client.representative_address_zip}`
          : '',
      ]
        .map((p) => (typeof p === 'string' ? p.trim() : ''))
        .filter(Boolean)
      repAddressStr = repParts.length > 0 ? repParts.join(', ') : clientAddressStr
    }
  }

  // Formatação de CPF do representante
  let repCpfFmt = (params.client.representative_cpf || '').trim()
  const cleanRepCpf = repCpfFmt.replace(/\D/g, '')
  if (cleanRepCpf.length === 11) {
    repCpfFmt = `${cleanRepCpf.slice(0, 3)}.${cleanRepCpf.slice(3, 6)}.${cleanRepCpf.slice(6, 9)}-${cleanRepCpf.slice(9)}`
  }

  // Garantir que cliente_cpf_cnpj contenha apenas o CPF ou CNPJ formatado do cliente.
  // BLINDAGEM LGPD/QUALIDADE: tax_id gravado sujo (ex.: "49.811.004 ROGERIO MARINHO DA SILVA")
  // NUNCA é ecoado cru — se não tem 11 nem 14 dígitos, a variável fica vazia
  // (detectUnfilledPlaceholders marca como não preenchida e o bloqueio de impressão avisa).
  const cleanTax = (params.client.tax_id || '').replace(/\D/g, '')
  let clientTaxIdFmt = ''
  if (cleanTax.length === 11) {
    clientTaxIdFmt = `${cleanTax.slice(0, 3)}.${cleanTax.slice(3, 6)}.${cleanTax.slice(6, 9)}-${cleanTax.slice(9)}`
  } else if (cleanTax.length === 14) {
    clientTaxIdFmt = `${cleanTax.slice(0, 2)}.${cleanTax.slice(2, 5)}.${cleanTax.slice(5, 8)}/${cleanTax.slice(8, 12)}-${cleanTax.slice(12)}`
  }

  const valor = Number(params.contract.value) || 0
  const valorFmt = fmtCurrency(valor)
  const valorNumericoFmt = fmtNumberBR(valor)
  const valorExtensoStr = valorPorExtenso(valor)

  const repNome = (params.client.representative_name || '').trim()
  const repCargo = (params.client.representative_position || '').trim()
  const hasRep = Boolean(
    params.client.has_representative || repNome || cleanRepCpf.length > 0 || repCargo,
  )

  // Tratamento da identificação do responsável técnico do escritório:
  // Evitar duplicações como "Contador Responsável (Contador Responsável)"
  let escritorioRespStr = ''
  const officeNameResp = (params.office?.representative_name || '').trim()
  const officeRoleResp = (params.office?.representative_role || '').trim()

  if (officeNameResp && officeRoleResp) {
    if (officeNameResp.toLowerCase() === officeRoleResp.toLowerCase()) {
      escritorioRespStr = officeNameResp
    } else {
      escritorioRespStr = `${officeNameResp} (${officeRoleResp})`
    }
  } else {
    escritorioRespStr = officeNameResp || officeRoleResp || 'Contador Responsável'
  }

  // Montagem do endereço do escritório (legível, com vírgula e espaço entre logradouro e cidade/UF)
  const officeAddressRaw = (params.office?.address || '').trim()
  const officeCityStateRaw = (params.office?.city_state || '').trim()
  let escritorioEnderecoStr = ''
  if (officeAddressRaw && officeCityStateRaw) {
    // Se o próprio endereço já incluir a cidade/UF no final, não duplica
    if (officeAddressRaw.toLowerCase().includes(officeCityStateRaw.toLowerCase())) {
      escritorioEnderecoStr = officeAddressRaw
    } else {
      const sep = officeAddressRaw.endsWith(',') ? ' ' : ', '
      escritorioEnderecoStr = `${officeAddressRaw}${sep}${officeCityStateRaw}`
    }
  } else {
    escritorioEnderecoStr = officeAddressRaw || officeCityStateRaw || ''
  }

  let result = templateContent

  // 1. Tratamento quando NÃO há endereço do cliente para não gerar "com sede na, " órfão
  if (!hasClientAddress) {
    // Casos em templates: "com sede na,{{cliente_endereco}}," ou "com sede na, {{cliente_endereco}},"
    result = result.replace(/(?:,|;)?\s*com sede na,?\s*\{\{cliente_endereco\}\}\s*,?/gi, ',')
    result = result.replace(/(?:,|;)?\s*sediado\(?a?\)? em\s*\{\{cliente_endereco\}\}\s*,?/gi, ',')
    result = result.replace(/(?:,|;)?\s*com sede em\s*\{\{cliente_endereco\}\}\s*,?/gi, ',')
    result = result.replace(
      /(?:,|;)?\s*estabelecido\(?a?\)? em\s*\{\{cliente_endereco\}\}\s*,?/gi,
      ',',
    )
  }

  // 2. Substituição prévia para blocos condicionais de representação:
  // Se não houver representante declarado, limpa variações de gênero/cargo e vírgulas órfãs
  if (!hasRep) {
    // Regex expandida para cobrir "pelo titular / pelo seu titular", variações de gênero (brasileiro(a), empresário(a), solteiro(a), etc)
    // e trecho do portador do CPF com vírgula órfã no final
    result = result.replace(
      /neste ato representada? pelo titular\s*,\s*(?:brasileir[oa]\(?a?\)?\s*,\s*)?(?:empresári[oa]\(?a?\)?\s*,\s*)?(?:solteir[oa]\(?a?\)?\s*,\s*)?(?:casad[oa]\(?a?\)?\s*,\s*)?portador\(?a?\)? do CPF n\.?[º°]?\s*,?/gi,
      'pelo seu titular',
    )
    result = result.replace(/neste ato representada? pelo titular\s*,\s*,?/gi, 'pelo seu titular')
    result = result.replace(/neste ato representada? pelo titular\s*,/gi, 'pelo seu titular')
    result = result.replace(
      /neste ato representada? por seu Representante Legal:\s*\*\*\{\{representante_nome\}\}\*\*\s*,\s*portador\(a\)? do CPF nº\s*\{\{representante_cpf\}\}\s*,\s*ocupante do cargo de\s*\{\{representante_cargo\}\}\s*,\s*domiciliado\(a\)? em\s*\{\{representante_endereco\}\}\s*,?/gi,
      'por seu representante legal',
    )
    result = result.replace(
      /representad[oa] por\s*\{\{representante_nome\}\}\s*\(CPF nº\s*\{\{representante_cpf\}\}\s*,\s*cargo\s*\{\{representante_cargo\}\}\)\s*,?/gi,
      '',
    )
    result = result.replace(
      /representad[oa] por seu titular\s*,\s*,?/gi,
      'representada por seu titular, ',
    )
  }

  // 3. Proteção contra duplicação de "R$ {{valor_mensal}}"
  // Se o modelo já tiver "R$ {{valor_mensal}}", substitui por "R$ 250,00" sem duplicar
  result = result.replace(/R\$\s*\{\{valor_mensal\}\}/g, `R$ ${valorNumericoFmt}`)
  result = result.replace(/R\$\s*R\$\s*/g, 'R$ ')

  // 4. Preenchimento do titular em clientes MEI/PF sem representante:
  // NUNCA usar CPF/dados do escritório/contador como representante do cliente.
  // Para PJ sem representante cadastrado: variáveis ficam vazias e a minuta usa o bloco de titular.
  const isPFOrMEI =
    cleanTax.length === 11 ||
    Boolean(
      (params.client as any).classification === 'MEI' ||
      (params.client.name && params.client.name.toUpperCase().includes('MEI')),
    )

  const fallbackTitularNome = hasRep
    ? repNome
    : isPFOrMEI && params.client.name
      ? params.client.name
      : ''
  const fallbackTitularCpf = hasRep
    ? repCpfFmt
    : isPFOrMEI && cleanTax.length === 11
      ? clientTaxIdFmt
      : ''

  const replacements: Record<string, string> = {
    '{{cliente_nome}}': params.client.name || 'Contratante',
    '{{cliente_cpf_cnpj}}': clientTaxIdFmt,
    '{{cliente_email}}': params.client.email || '-',
    '{{cliente_telefone}}': params.client.phone || '-',
    '{{cliente_endereco}}': clientAddressStr,
    // Representante Legal (estritamente do CLIENTE: NUNCA preencher com CPF/dados do escritório/contador)
    '{{representante_nome}}': fallbackTitularNome,
    '{{representante_cpf}}': fallbackTitularCpf,
    '{{representante_cargo}}': hasRep ? repCargo : isPFOrMEI ? 'Titular' : '',
    '{{representante_endereco}}': hasRep ? repAddressStr : '',
    '{{representante_endereco_completo}}': hasRep ? repAddressStr : '',
    '{{valor_mensal}}': valorFmt,
    '{{valor_extenso}}': valorExtensoStr,
    '{{multa_atraso}}': percentualPorExtenso(params.contract.late_fee_percent),
    '{{multa_atraso_percentual}}': percentualPorExtenso(params.contract.late_fee_percent),
    '{{periodicidade}}': params.contract.billing_period || 'mensal',
    '{{dia_vencimento}}': String(params.client.contract_billing_day || '10'),
    '{{data_inicio}}': fmtDate(params.contract.start_date),
    '{{data_fim}}': params.contract.end_date ? fmtDate(params.contract.end_date) : 'Indeterminado',
    '{{data_atual}}': formatBRDateExtenso(new Date()),
    '{{escritorio_nome}}': params.office?.office_name || 'Vilamaior Contabilidade',
    '{{escritorio_cnpj}}': params.office?.tax_id || '',
    '{{escritorio_endereco}}': escritorioEnderecoStr,
    '{{escritorio_cidade_uf}}': params.office?.city_state || 'Campo Grande - MS',
    '{{escritorio_responsavel}}': escritorioRespStr,
  }

  for (const [key, val] of Object.entries(replacements)) {
    result = result.replaceAll(key, val)
  }

  // Interpolação de variáveis personalizadas (valores passados na chamada ou padrões em office.contract_variables)
  const customMap: Record<string, string> = {}
  if (Array.isArray(params.office?.contract_variables)) {
    for (const cv of params.office.contract_variables) {
      if (cv && cv.name) {
        // BLINDAGEM N2: Jamais injetar CPF ou nome do contador/escritório em variáveis de representante do cliente
        const lowerName = cv.name.toLowerCase()
        if (
          lowerName === 'representante_cpf' ||
          lowerName === 'representante_nome' ||
          lowerName === 'representante_cargo' ||
          lowerName === 'representante_endereco' ||
          lowerName === 'representante_endereco_completo'
        ) {
          continue
        }
        customMap[cv.name] = cv.default_value || ''
      }
    }
  }

  if (params.customVariables) {
    for (const [k, v] of Object.entries(params.customVariables)) {
      if (k) {
        const lowerK = k.toLowerCase()
        // BLINDAGEM N2: Se o cliente não tem representante próprio, não permitir sobrescrita acidental por variáveis de escritório
        if (
          !hasRep &&
          (lowerK === 'representante_cpf' ||
            lowerK === 'representante_nome' ||
            lowerK === 'responsavel_cpf')
        ) {
          continue
        }
        customMap[k] = v ?? ''
      }
    }
  }

  for (const [varName, varVal] of Object.entries(customMap)) {
    const key = `{{${varName}}}`
    result = result.replaceAll(key, varVal ?? '')
  }

  // Limpeza de resíduos de duplicação monetária e espaços / vírgulas órfãos
  result = result.replace(/R\$\s*R\$\s*/g, 'R$ ')
  result = result.replace(/\b(R\$\s*[\d.,]+)\s+\1\b/g, '$1') // ex: "R$ 250,00 R$ 250,00" -> "R$ 250,00"
  result = result.replace(
    /Contador Responsável\s*\(Contador Responsável\)/gi,
    'Contador Responsável',
  )

  // Limpeza de junções com sede / escritório tipo "com sede na," ou "com escritório na," sem endereço
  result = result.replace(/com sede na\s*,\s*,/gi, '')
  result = result.replace(/com sede na\s*,\s*/gi, '')
  result = result.replace(/com escritório na\s*,\s*/gi, '')
  result = result.replace(/sediad[oa] em\s*,\s*/gi, '')

  // Limpeza de espaços antes de pontuação e vírgulas duplicadas/órfãs
  result = result.replace(/,\s*,+/g, ', ')
  result = result.replace(/\s+,/g, ',')
  result = result.replace(/,\s*\./g, '.')
  result = result.replace(/([A-Za-zÀ-ÿ0-9])\s{2,}([A-Za-zÀ-ÿ0-9])/g, '$1 $2')

  return result
}

/**
 * P10 fechamento: detecta placeholders {{variavel}} que permaneceram SEM
 * substituição na minuta renderizada (campo do cliente/representante vazio
 * ou variável personalizada sem valor). Retorna nomes únicos, na ordem de
 * aparição. Consumida pelo ContractDialog como bloqueio suave antes de
 * salvar/imprimir — a lista vazia significa minuta completamente preenchida.
 */
export function detectUnfilledPlaceholders(rendered: string): string[] {
  if (!rendered) return []
  const found: string[] = []
  const re = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g
  let m: RegExpExecArray | null
  while ((m = re.exec(rendered)) !== null) {
    if (!found.includes(m[1])) found.push(m[1])
  }
  return found
}
