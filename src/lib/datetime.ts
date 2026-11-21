// Fuso oficial do sistema (decisão do usuário, regra permanente): tudo o que
// é EXIBIDO usa America/Campo_Grande (UTC-4). Dados gravados em UTC são
// convertidos aqui — nenhuma tela deve mostrar horário UTC bruto.
import { OFFICE_TIMEZONE } from './timezone'

const dtfDate = new Intl.DateTimeFormat('pt-BR', {
  timeZone: OFFICE_TIMEZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

const dtfTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: OFFICE_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const dtfTimeSec = new Intl.DateTimeFormat('pt-BR', {
  timeZone: OFFICE_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

const dtfDateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: OFFICE_TIMEZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

/** Interpreta qualquer valor vindo do banco (UTC com ou sem Z) como Date. */
export function parseUtcDate(value: unknown): Date | null {
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value
  const s = String(value ?? '').trim()
  if (!s) return null
  let v = s
  // PocketBase pode gravar sem sufixo Z; nesses casos o valor É UTC.
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(v) && !/[Zz]|[+-]\d{2}:?\d{2}$/.test(v)) {
    v = v.replace(' ', 'T') + 'Z'
  }
  const d = new Date(v)
  return isNaN(d.getTime()) ? null : d
}

/** Data no fuso do escritório: dd/mm/aaaa. */
export function formatOfficeDate(value: unknown): string {
  const d = parseUtcDate(value)
  return d ? dtfDate.format(d) : ''
}

/** Hora no fuso do escritório: HH:mm. */
export function formatOfficeTime(value: unknown): string {
  const d = parseUtcDate(value)
  return d ? dtfTime.format(d) : ''
}

/** Data e hora no fuso do escritório: dd/mm/aaaa HH:mm. */
export function formatOfficeDateTime(value: unknown): string {
  const d = parseUtcDate(value)
  return d ? dtfDateTime.format(d) : ''
}

/** HH:mm:ss no fuso do escritório (logs, auditoria detalhada). */
export function formatOfficeTimeSec(value: unknown): string {
  const d = parseUtcDate(value)
  return d ? dtfTimeSec.format(d) : ''
}
