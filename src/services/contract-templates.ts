import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'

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

export const MAX_CONTRACT_TEMPLATE_LENGTH = 50000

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
    }
    contract: {
      value?: number
      billing_period?: string
      start_date?: string
      end_date?: string
    }
    office?: {
      office_name?: string
      tax_id?: string
      city_state?: string
      representative_name?: string
      representative_role?: string
      contract_variables?: Array<{ name: string; default_value?: string }>
    }
    customVariables?: Record<string, string>
  },
): string {
  if (!templateContent) return ''

  const fmtCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  const fmtDate = (d?: string) => {
    if (!d) return 'Indeterminado'
    try {
      const s = d.slice(0, 10).split('-')
      if (s.length === 3) return `${s[2]}/${s[1]}/${s[0]}`
      return new Date(d).toLocaleDateString('pt-BR')
    } catch {
      return d
    }
  }

  const valor = Number(params.contract.value) || 0
  const valorFmt = fmtCurrency(valor)

  const replacements: Record<string, string> = {
    '{{cliente_nome}}': params.client.name || 'Contratante',
    '{{cliente_cpf_cnpj}}': params.client.tax_id || '-',
    '{{cliente_email}}': params.client.email || '-',
    '{{cliente_telefone}}': params.client.phone || '-',
    '{{cliente_endereco}}': params.client.description || '-',
    '{{valor_mensal}}': valorFmt,
    '{{valor_extenso}}': valorFmt,
    '{{periodicidade}}': params.contract.billing_period || 'mensal',
    '{{dia_vencimento}}': String(params.client.contract_billing_day || '10'),
    '{{data_inicio}}': fmtDate(params.contract.start_date),
    '{{data_fim}}': params.contract.end_date ? fmtDate(params.contract.end_date) : 'Indeterminado',
    '{{escritorio_nome}}': params.office?.office_name || 'Vilamaior Contabilidade',
    '{{escritorio_cnpj}}': params.office?.tax_id || '',
    '{{escritorio_cidade_uf}}': params.office?.city_state || 'Campo Grande - MS',
    '{{escritorio_responsavel}}': `${params.office?.representative_name || 'Contador Responsável'}${
      params.office?.representative_role ? ` (${params.office.representative_role})` : ''
    }`,
  }

  let result = templateContent
  for (const [key, val] of Object.entries(replacements)) {
    result = result.replaceAll(key, val)
  }

  // Interpolação de variáveis personalizadas (valores passados na chamada ou padrões em office.contract_variables)
  const customMap: Record<string, string> = {}
  if (Array.isArray(params.office?.contract_variables)) {
    for (const cv of params.office.contract_variables) {
      if (cv.name) {
        customMap[cv.name] = cv.default_value || ''
      }
    }
  }

  if (params.customVariables) {
    for (const [k, v] of Object.entries(params.customVariables)) {
      if (k) customMap[k] = v
    }
  }

  for (const [varName, varVal] of Object.entries(customMap)) {
    const key = `{{${varName}}}`
    result = result.replaceAll(key, varVal ?? '')
  }

  return result
}
