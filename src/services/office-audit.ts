import type { EscritorioFormData } from '@/services/escritorios'

export interface OfficeFieldChange {
  field: string
  from: string
  to: string
}

/** Labels legíveis dos campos da Configuração do Escritório (trilha de auditoria). */
export const OFFICE_FIELD_LABELS: Record<string, string> = {
  nome: 'Nome / Razão Social',
  doc_type: 'Tipo de Documento',
  cnpj: 'CNPJ',
  cpf: 'CPF',
  email: 'E-mail de Contato',
  telefone: 'Telefone / WhatsApp',
  endereco_logradouro: 'Logradouro',
  endereco_numero: 'Número',
  endereco_complemento: 'Complemento',
  endereco_bairro: 'Bairro',
  endereco_cidade: 'Cidade',
  endereco_uf: 'UF',
  endereco_cep: 'CEP',
  registro_crc: 'Registro CRC',
  logo_url: 'Logo',
  representante_nome: 'Nome do Responsável',
  representante_cargo: 'Cargo do Responsável',
}

/** Compara o estado anterior com o payload salvo e retorna só os campos que mudaram. */
export function diffOfficeData(
  before: Record<string, unknown> | null | undefined,
  after: Partial<EscritorioFormData> | Record<string, unknown>,
): OfficeFieldChange[] {
  const changes: OfficeFieldChange[] = []
  for (const [field, label] of Object.entries(OFFICE_FIELD_LABELS)) {
    const prev = String((before as Record<string, unknown>)?.[field] ?? '')
    const next = String((after as Record<string, unknown>)[field] ?? '')
    if (prev !== next) {
      changes.push({ field, from: prev, to: next })
    }
  }
  return changes
}

/** Monta o texto do log de auditoria: "Campo: de X para Y; ..." (limite de 800 chars). */
export function formatOfficeChangeDetail(changes: OfficeFieldChange[]): string {
  if (changes.length === 0) return ''
  const text = changes
    .map((c) => {
      const label = OFFICE_FIELD_LABELS[c.field] || c.field
      const from = c.from ? `"${c.from}"` : '(vazio)'
      const to = c.to ? `"${c.to}"` : '(vazio)'
      return `${label}: de ${from} para ${to}`
    })
    .join('; ')
  return text.length > 800 ? text.slice(0, 797) + '...' : text
}
