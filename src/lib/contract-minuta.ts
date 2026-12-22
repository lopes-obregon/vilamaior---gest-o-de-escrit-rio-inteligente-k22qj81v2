import type { ContractDocumentData } from './contract-document'
import type { OfficeSettings } from '../services/office-settings'

/**
 * Fonte única de verdade para a minuta de contratos (itens 1–4 do mapa 16/12):
 * - detecta CPF x CNPJ pelo tipo de pessoa (nº de dígitos);
 * - formata documentos crus gravados em cláusulas sem editar histórico;
 * - detecta variáveis sem valor ([placeholder]) e bloqueia a impressão;
 * - resolve a CONTRATADA sempre a partir dos Dados do Escritório.
 */

export type PersonType = 'fisica' | 'juridica'

export function digitsOf(value?: string | null): string {
  return (value || '').replace(/\D/g, '')
}

/** Pessoa física: 11 dígitos (CPF). Jurídica: 14 (CNPJ) ou sem documento. */
export function detectPersonType(taxId?: string | null): PersonType {
  const d = digitsOf(taxId)
  if (d.length === 11) return 'fisica'
  return 'juridica'
}

/** Formata CPF ou CNPJ conforme a quantidade de dígitos. Devolve o original se incompleto. */
export function formatTaxIdSmart(value?: string | null): string {
  const d = digitsOf(value)
  if (d.length === 11) {
    return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  }
  if (d.length === 14) {
    return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  }
  return (value || '').trim()
}

export function docTypeLabel(type: PersonType): 'CPF' | 'CNPJ' {
  return type === 'fisica' ? 'CPF' : 'CNPJ'
}

export interface MinutaIssue {
  /** O que falta */
  label: string
  /** Onde preencher */
  where: 'Dados do Escritório' | 'Cadastro do cliente' | 'Minuta do contrato'
}

const PLACEHOLDER_RE = /\[([^\[\]]{3,80})\]/g

/** Lista placeholders sem valor, ex.: "[Razão Social do Escritório Contábil]". */
export function findUnfilledVariables(text?: string | null): string[] {
  if (!text) return []
  const found: string[] = []
  const re = new RegExp(PLACEHOLDER_RE.source, 'g')
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    const name = m[1].trim()
    if (name && !found.includes(name)) found.push(name)
  }
  return found
}

function whereForVariable(name: string): MinutaIssue['where'] {
  const n = name.toLowerCase()
  if (
    n.includes('escritório') ||
    n.includes('escritorio') ||
    n.includes('contratada') ||
    n.includes('razão social') ||
    n.includes('razao social')
  ) {
    return 'Dados do Escritório'
  }
  return 'Cadastro do cliente'
}

function isBlank(value?: string | null): boolean {
  return !value || !value.trim()
}

/** Dados faltantes que impedem a impressão de um documento sem buracos. */
export function collectMinutaIssues(data: ContractDocumentData): MinutaIssue[] {
  const issues: MinutaIssue[] = []

  if (isBlank(data.clientName) || /\[/.test(data.clientName || '')) {
    issues.push({ label: 'Nome do cliente (contratante)', where: 'Cadastro do cliente' })
  }
  if (isBlank(data.clientTaxId)) {
    issues.push({ label: 'CPF/CNPJ do cliente', where: 'Cadastro do cliente' })
  }
  if (!data.contractor || isBlank(data.contractor.name) || /\[/.test(data.contractor.name)) {
    issues.push({ label: 'Nome/Razão Social da contratada', where: 'Dados do Escritório' })
  }
  if (!data.contractor || isBlank(data.contractor.taxId)) {
    issues.push({ label: 'CNPJ/CPF da contratada', where: 'Dados do Escritório' })
  }

  const minuta = data.templateContent || ''
  for (const variable of findUnfilledVariables(minuta)) {
    issues.push({
      label: `Variável sem valor na minuta: [${variable}]`,
      where: whereForVariable(variable),
    })
  }
  return issues
}

export interface MinutaSanitizeContext {
  clientTaxId?: string | null
  clientName?: string | null
}

/**
 * Corrige APENAS a exibição/impressão (nunca o histórico gravado):
 * - reescreve "inscrita no CNPJ" quando o contratante é pessoa física;
 * - reformata documentos crus completos (11/14 dígitos) encontrados no texto.
 */
export function sanitizeMinutaForPrint(
  text?: string | null,
  ctx: MinutaSanitizeContext = {},
): string {
  if (!text) return ''
  let out = text
  const personType = detectPersonType(ctx.clientTaxId)

  if (personType === 'fisica') {
    out = out.replace(
      /inscrita no CNPJ\b/gi,
      'inscrito(a) no CPF sob o nº ' + (formatTaxIdSmart(ctx.clientTaxId) || '_______________'),
    )
  }
  if (personType === 'juridica' && /inscrita no CPF\b/i.test(out)) {
    out = out.replace(
      /inscrita no CPF\b/gi,
      'inscrita no CNPJ sob o nº ' + (formatTaxIdSmart(ctx.clientTaxId) || '_______________'),
    )
  }

  // Documento cru seguido/precedido de texto ("49.811.004 ROGERIO..." → formatado quando completo)
  out = out.replace(/(\d[\d.\/-]{8,17}\d)/g, (raw) => {
    const formatted = formatTaxIdSmart(raw)
    return formatted || raw
  })

  // "das partes": garante o rótulo do documento conforme o tipo de pessoa
  if (personType === 'fisica') {
    out = out.replace(/CPF\/CNPJ/g, 'CPF')
  }
  return out
}

/**
 * Fonte única: a CONTRATADA da minuta SEMPRE vem dos Dados do Escritório,
 * mesmo em contratos já gravados com placeholder ou dado antigo.
 */
export function resolveOfficeContractor(
  office: OfficeSettings | null | undefined,
): NonNullable<ContractDocumentData['contractor']> {
  const docType = (office?.doc_type as 'CNPJ' | 'CPF' | undefined) || 'CNPJ'
  return {
    name: office?.office_name || '',
    docType,
    taxId: office?.tax_id || '',
    email: office?.email || '',
    phone: office?.phone || '',
    address: office?.address || '',
    cityState: office?.city_state || '',
    representativeName: office?.representative_name || '',
    representativeRole: office?.representative_role || '',
  }
}
