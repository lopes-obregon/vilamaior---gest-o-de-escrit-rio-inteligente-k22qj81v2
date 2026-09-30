export function sanitizePhone(phone: string): string | null {
  if (!phone) return null
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) return null
  return digits
}

export function buildWhatsAppUrl(phone: string, text?: string): string | null {
  const sanitized = sanitizePhone(phone)
  if (!sanitized) return null
  if (text) {
    return `https://wa.me/${sanitized}?text=${encodeURIComponent(text)}`
  }
  return `https://wa.me/${sanitized}`
}
