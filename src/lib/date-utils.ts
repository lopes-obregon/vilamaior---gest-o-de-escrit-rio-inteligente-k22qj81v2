/**
 * Timezone-safe date helpers.
 *
 * Fuso do escritório: America/Campo_Grande (UTC-4). Formatações de data/hora
 * completas usam esse fuso explicitamente (ver src/lib/timezone.ts).
 *
 * The backend stores dates as `YYYY-MM-DD` strings. The previous code parsed
 * them with `new Date(t.date)` which (in Node/JS) is treated as UTC midnight,
 * and `toLocaleDateString('pt-BR')` then shifts the day backwards in negative
 * timezones — causing the displayed date to be one day earlier than what is in
 * the database.
 *
 * These helpers always operate on the YYYY-MM-DD string directly, never going
 * through a `Date` for display purposes, so the date shown is EXACTLY the one
 * stored in the database.
 */

import { OFFICE_TIMEZONE } from './timezone'

/** Extract the YYYY-MM-DD part from any date-like string the API may return. */
export function toISODate(dateStr?: string | null): string {
  if (!dateStr || typeof dateStr !== 'string') return ''
  const trimmed = dateStr.trim()
  if (!trimmed) return ''
  // Already YYYY-MM-DD (PocketBase date field default)
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10)
  // dd/MM/yyyy
  if (trimmed.includes('/')) {
    const parts = trimmed.split('/')
    if (parts.length >= 3) {
      const day = parts[0]?.trim() || ''
      const month = parts[1]?.trim() || ''
      const year = parts[2]?.trim()?.slice(0, 4) || ''
      if (
        day &&
        month &&
        year &&
        !isNaN(Number(day)) &&
        !isNaN(Number(month)) &&
        !isNaN(Number(year))
      ) {
        return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
      }
    }
  }
  try {
    const parsed = new Date(trimmed)
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10)
    }
  } catch {
    // fallback
  }
  return trimmed.slice(0, 10)
}

/** Extract the YYYY-MM (month) key from a date-like string, timezone-safe. */
export function toYearMonth(dateStr?: string | null): string {
  try {
    const iso = toISODate(dateStr)
    return iso && iso.length >= 7 ? iso.slice(0, 7) : ''
  } catch {
    return ''
  }
}

/** Format a YYYY-MM-DD as dd/MM/yyyy — NEVER uses the local timezone offset. */
export function formatBRDate(dateStr?: string | Date | null): string {
  try {
    if (!dateStr) return '-'
    let str = ''
    if (typeof dateStr === 'string') {
      str = dateStr
    } else if (dateStr instanceof Date) {
      if (isNaN(dateStr.getTime())) return '-'
      str = dateStr.toISOString()
    } else {
      return '-'
    }
    const iso = toISODate(str)
    if (!iso) return '-'
    const parts = iso.split('-')
    if (parts.length < 3) return '-'
    const [year, month, day] = parts
    if (!year || !month || !day || isNaN(Number(year))) return '-'
    return `${day}/${month}/${year}`
  } catch {
    return '-'
  }
}

export const MESES_EXTENSO = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

/**
 * Formata data por extenso no padrão pt-BR ("DD de Mês de AAAA", ex: "01 de Julho de 2024")
 */
export function formatBRDateExtenso(dateInput?: Date | string | null): string {
  let d: Date
  if (!dateInput) {
    d = new Date()
  } else if (typeof dateInput === 'string') {
    const s = dateInput.slice(0, 10).split('-')
    if (s.length === 3 && !isNaN(Number(s[0])) && !isNaN(Number(s[1])) && !isNaN(Number(s[2]))) {
      d = new Date(Number(s[0]), Number(s[1]) - 1, Number(s[2]))
    } else {
      d = new Date(dateInput)
    }
  } else {
    d = dateInput
  }

  if (isNaN(d.getTime())) {
    d = new Date()
  }

  const dia = String(d.getDate()).padStart(2, '0')
  const mes = MESES_EXTENSO[d.getMonth()]
  const ano = d.getFullYear()
  return `${dia} de ${mes} de ${ano}`
}

const MONTH_NAMES = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
]

/** Short month label "Mmm/AA" for a YYYY-MM string, timezone-safe. */
export function shortMonthLabel(yearMonth?: string | null): string {
  if (!yearMonth || typeof yearMonth !== 'string') return ''
  const parts = yearMonth.split('-')
  if (parts.length < 2) return yearMonth
  const [year, month] = parts
  const m = parseInt(month, 10) - 1
  if (isNaN(m) || m < 0 || m > 11) return yearMonth
  return `${MONTH_NAMES[m]}/${String(year).slice(2)}`
}

/**
 * Formata data e hora de forma segura para pt-BR ("DD/MM/AAAA HH:mm:ss" ou "DD/MM/AAAA HH:mm"),
 * SEMPRE no fuso do escritório (America/Campo_Grande), independentemente do fuso do dispositivo.
 * Nunca lança exceção com valores nulos, strings vazias ou datas inválidas.
 */
export function formatBRDateTime(
  dateInput?: string | Date | null,
  options?: { includeSeconds?: boolean; fallback?: string },
): string {
  const fallback = options?.fallback ?? '-'
  if (!dateInput) return fallback
  try {
    const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
    if (isNaN(d.getTime())) return fallback
    const fmt = new Intl.DateTimeFormat('pt-BR', {
      timeZone: OFFICE_TIMEZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      ...(options?.includeSeconds ? { second: '2-digit' } : {}),
      hour12: false,
    })
    const parts = fmt.formatToParts(d)
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
    const day = get('day')
    const month = get('month')
    const year = get('year')
    const hours = get('hour') === '24' ? '00' : get('hour')
    const minutes = get('minute')
    const seconds = get('second')
    if (options?.includeSeconds) {
      return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`
    }
    return `${day}/${month}/${year} ${hours}:${minutes}`
  } catch {
    return fallback
  }
}

/**
 * Formata apenas a hora de forma segura para pt-BR ("HH:mm"),
 * SEMPRE no fuso do escritório (America/Campo_Grande).
 * Nunca lança exceção com valores nulos ou inválidos.
 */
export function formatBRTime(
  dateInput?: string | Date | null,
  options?: { fallback?: string },
): string {
  const fallback = options?.fallback ?? '-'
  if (!dateInput) return fallback
  try {
    const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
    if (isNaN(d.getTime())) return fallback
    const fmt = new Intl.DateTimeFormat('pt-BR', {
      timeZone: OFFICE_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    const parts = fmt.formatToParts(d)
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
    const hours = get('hour') === '24' ? '00' : get('hour')
    return `${hours}:${get('minute')}`
  } catch {
    return fallback
  }
}

export { MONTH_NAMES }
