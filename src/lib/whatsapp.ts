export function sanitizePhone(phone: string): string | null {
  if (!phone) return null
  let digits = phone.replace(/\D/g, '')
  while (digits.startsWith('0')) {
    digits = digits.slice(1)
  }
  if (!digits) return null

  // Já possui DDI 55
  if (digits.startsWith('55')) {
    if (digits.length === 12 || digits.length === 13) {
      return digits
    }
    // Caso com prefixo 55 duplicado (ex: 5555...)
    if (digits.startsWith('5555') && (digits.length === 14 || digits.length === 15)) {
      digits = digits.slice(2)
      return digits
    }
  }

  // Número brasileiro padrão sem 55 (DDD + 8 ou 9 dígitos)
  if (digits.length === 10 || digits.length === 11) {
    return '55' + digits
  }

  // Se tem entre 10 e 15 dígitos mas não é padrão BR, retorna dígitos puros
  if (digits.length >= 10 && digits.length <= 15) {
    return digits
  }

  return null
}

export function buildWhatsAppUrl(phone: string, text?: string): string | null {
  const sanitized = sanitizePhone(phone)
  if (!sanitized) return null
  if (text) {
    return `https://wa.me/${sanitized}?text=${encodeURIComponent(text)}`
  }
  return `https://wa.me/${sanitized}`
}
