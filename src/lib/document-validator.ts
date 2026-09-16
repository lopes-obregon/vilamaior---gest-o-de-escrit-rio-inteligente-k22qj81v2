// Brazilian Document Utilities: CPF and CNPJ validation, formatting, and BrasilAPI fetching

export function cleanDocument(doc: string): string {
  return (doc || '').replace(/\D/g, '')
}

export function formatCPF(cpf: string): string {
  const clean = cleanDocument(cpf)
  if (clean.length !== 11) return cpf
  return clean.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}

export function formatCNPJ(cnpj: string): string {
  const clean = cleanDocument(cnpj)
  if (clean.length !== 14) return cnpj
  return clean.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
}

export function formatDocument(doc: string): string {
  const clean = cleanDocument(doc)
  if (clean.length === 11) return formatCPF(clean)
  if (clean.length === 14) return formatCNPJ(clean)
  return doc
}

export function isValidCPF(cpf: string): boolean {
  const clean = cleanDocument(cpf)
  if (clean.length !== 11) return false
  // Reject repetitive numbers (e.g. 111.111.111-11)
  if (/^(\d)\1{10}$/.test(clean)) return false

  let sum = 0
  let remainder: number

  for (let i = 1; i <= 9; i++) {
    sum += parseInt(clean.substring(i - 1, i), 10) * (11 - i)
  }
  remainder = (sum * 10) % 11
  if (remainder === 10 || remainder === 11) remainder = 0
  if (remainder !== parseInt(clean.substring(9, 10), 10)) return false

  sum = 0
  for (let i = 1; i <= 10; i++) {
    sum += parseInt(clean.substring(i - 1, i), 10) * (12 - i)
  }
  remainder = (sum * 10) % 11
  if (remainder === 10 || remainder === 11) remainder = 0
  if (remainder !== parseInt(clean.substring(10, 11), 10)) return false

  return true
}

export function isValidCNPJ(cnpj: string): boolean {
  const clean = cleanDocument(cnpj)
  if (clean.length !== 14) return false
  if (/^(\d)\1{13}$/.test(clean)) return false

  let size = clean.length - 2
  let numbers = clean.substring(0, size)
  const digits = clean.substring(size)
  let sum = 0
  let pos = size - 7

  for (let i = size; i >= 1; i--) {
    sum += parseInt(numbers.charAt(size - i), 10) * pos--
    if (pos < 2) pos = 9
  }

  let result = sum % 11 < 2 ? 0 : 11 - (sum % 11)
  if (result !== parseInt(digits.charAt(0), 10)) return false

  size = size + 1
  numbers = clean.substring(0, size)
  sum = 0
  pos = size - 7

  for (let i = size; i >= 1; i--) {
    sum += parseInt(numbers.charAt(size - i), 10) * pos--
    if (pos < 2) pos = 9
  }

  result = sum % 11 < 2 ? 0 : 11 - (sum % 11)
  if (result !== parseInt(digits.charAt(1), 10)) return false

  return true
}

export function validateTaxId(taxId: string): {
  valid: boolean
  type: 'CPF' | 'CNPJ' | 'invalid'
  message?: string
} {
  const clean = cleanDocument(taxId)
  if (!clean) return { valid: false, type: 'invalid', message: 'Documento não informado' }

  if (clean.length === 11) {
    if (isValidCPF(clean)) return { valid: true, type: 'CPF' }
    return { valid: false, type: 'CPF', message: 'CPF inválido (dígitos verificadores incorretos)' }
  }

  if (clean.length === 14) {
    if (isValidCNPJ(clean)) return { valid: true, type: 'CNPJ' }
    return {
      valid: false,
      type: 'CNPJ',
      message: 'CNPJ inválido (dígitos verificadores incorretos)',
    }
  }

  return {
    valid: false,
    type: 'invalid',
    message: 'O documento deve ter 11 dígitos (CPF) ou 14 dígitos (CNPJ)',
  }
}

export interface BrasilApiCnpjResponse {
  cnpj: string
  razao_social: string
  nome_fantasia?: string
  ddd_telefone_1?: string
  ddd_telefone_2?: string
  email?: string
  logradouro?: string
  numero?: string
  bairro?: string
  municipio?: string
  uf?: string
  cep?: string
  descricao_situacao_cadastral?: string
  cnae_fiscal_descricao?: string
  natureza_juridica?: string
  opcao_pelo_simples?: boolean
  opcao_pelo_mei?: boolean
}

export async function fetchCnpjBrasilApi(cnpj: string): Promise<BrasilApiCnpjResponse> {
  const clean = cleanDocument(cnpj)
  if (clean.length !== 14) {
    throw new Error('CNPJ deve conter 14 dígitos para consulta')
  }

  const response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${clean}`)
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('CNPJ não encontrado na base pública da Receita Federal')
    }
    if (response.status === 429) {
      throw new Error('Limite de consultas temporariamente excedido. Preencha manualmente.')
    }
    throw new Error(`Erro ao consultar CNPJ na BrasilAPI (Status ${response.status})`)
  }

  return response.json()
}
