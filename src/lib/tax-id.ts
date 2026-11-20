/**
 * Validação e formatação de CNPJ/CPF (dígitos verificadores).
 * Puro, sem dependências — reutilizável em dialogs e serviços.
 */

export function onlyDigits(value: string | undefined | null): string {
  return (value || '').replace(/\D/g, '')
}

/** Formata CNPJ como 00.000.000/0001-00 (ou retorna como veio se incompleto). */
export function formatCnpj(value: string): string {
  const d = onlyDigits(value)
  if (d.length !== 14) return value || ''
  return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
}

/** Formata CPF como 000.000.000-00 (ou retorna como veio se incompleto). */
export function formatCpf(value: string): string {
  const d = onlyDigits(value)
  if (d.length !== 11) return value || ''
  return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
}

export function isValidCnpj(value: string): boolean {
  const cnpj = onlyDigits(value)
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false
  const calc = (base: string): number => {
    let weight = base.length - 7 // 5,4,3,2,9,8,7,6,5,4,3,2
    let sum = 0
    for (let i = 0; i < base.length; i++) {
      sum += Number(base[i]) * weight--
      if (weight < 2) weight = 9
    }
    const r = sum % 11
    return r < 2 ? 0 : 11 - r
  }
  const d1 = calc(cnpj.slice(0, 12))
  const d2 = calc(cnpj.slice(0, 13))
  return Number(cnpj[12]) === d1 && Number(cnpj[13]) === d2
}

/** Valida CNPJ ou CPF conforme o tipo informado (dígitos verificadores). */
export function isValidTaxId(docType: string | undefined | null, value: string): boolean {
  return docType === 'CPF' ? isValidCpf(value) : isValidCnpj(value)
}

export function isValidCpf(value: string): boolean {
  const cpf = onlyDigits(value)
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false
  const calc = (base: string): number => {
    let weight = base.length + 1
    let sum = 0
    for (let i = 0; i < base.length; i++) {
      sum += Number(base[i]) * weight--
    }
    const r = (sum * 10) % 11
    return r === 10 ? 0 : r
  }
  const d1 = calc(cpf.slice(0, 9))
  const d2 = calc(cpf.slice(0, 10))
  return Number(cpf[9]) === d1 && Number(cpf[10]) === d2
}
