/**
 * Utilitário único de tempo do escritório — fuso America/Campo_Grande (UTC-4, sem horário de verão).
 *
 * Regra do projeto: TODA competência, vencimento, atraso e filtro de mês usam o fuso LOCAL
 * do escritório, nunca o UTC do servidor. Ex.: uma fatura vencida em 30/11 às 23h não pode
 * aparecer "em atraso" antes de virar o dia 30/11 no fuso America/Campo_Grande.
 *
 * Frontend: Intl está disponível. Backend (JSVM PocketBase): Intl.DateTimeFormat com
 * timeZone também está disponível (usado em scheduler_tasks.js); sempre proteger com try/catch
 * e cair para UTC-4 fixo em caso de falha.
 */

export const OFFICE_TIMEZONE = 'America/Campo_Grande'

/**
 * Data de "hoje" (YYYY-MM-DD) no fuso do escritório.
 * Não usa toISOString() (que é UTC) — usa Intl com timeZone explícito.
 */
export function todayInOfficeTZ(now?: Date): string {
  const d = now || new Date()
  try {
    // en-CA formata como YYYY-MM-DD
    return new Intl.DateTimeFormat('en-CA', { timeZone: OFFICE_TIMEZONE }).format(d)
  } catch {
    // Fallback: Campo_Grande é UTC-4 fixo (sem horário de verão)
    return new Date(d.getTime() - 4 * 60 * 60 * 1000).toISOString().slice(0, 10)
  }
}

/** A partir de um Date/ISO completo, devolve o YYYY-MM-DD no fuso do escritório. */
export function toOfficeDateStr(dateLike: Date | string): string {
  const d = typeof dateLike === 'string' ? new Date(dateLike) : dateLike
  if (isNaN(d.getTime())) return ''
  return todayInOfficeTZ(d)
}

/** "YYYY-MM" (competência) de hoje no fuso do escritório. */
export function currentOfficeYearMonth(now?: Date): string {
  return todayInOfficeTZ(now).slice(0, 7)
}

/**
 * Diferença em dias inteiros entre duas datas YYYY-MM-DD (a - b), sem fuso envolvido
 * (compara dia civil a dia civil via Date.UTC — ambos os lados já vieram do fuso local).
 */
export function diffDaysISO(a: string, b: string): number {
  const parse = (s: string) => {
    const p = s.slice(0, 10).split('-').map(Number)
    if (p.length !== 3 || p.some(isNaN)) return NaN
    return Date.UTC(p[0], p[1] - 1, p[2])
  }
  const ta = parse(a)
  const tb = parse(b)
  if (isNaN(ta) || isNaN(tb)) return 0
  return Math.round((ta - tb) / (1000 * 60 * 60 * 24))
}

/**
 * Último dia do mês de uma competência "YYYY-MM" (ex.: "2026-02" -> "2026-02-28").
 * Cálculo puramente civil (sem Date/toISOString), imune a fuso.
 */
export function lastDayOfMonth(ym: string): string {
  const parts = (ym || '').slice(0, 7).split('-')
  const year = Number(parts[0])
  const month = Number(parts[1])
  if (!year || !month || month < 1 || month > 12) return ''
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${ym}-${String(daysInMonth).padStart(2, '0')}`
}

/**
 * Fim do mês CORRENTE no fuso do escritório (para limites de filtro/janela, ex. Fluxo de Caixa).
 */
export function endOfCurrentOfficeMonth(now?: Date): string {
  return lastDayOfMonth(currentOfficeYearMonth(now))
}
