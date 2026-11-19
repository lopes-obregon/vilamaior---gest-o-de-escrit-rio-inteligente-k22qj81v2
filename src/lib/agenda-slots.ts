/**
 * Utilitários para detecção de conflitos e sugestão de horários livres com buffer de 15 minutos
 * Regra: Um horário só é livre se houver folga de 15 min nas DUAS extremidades (antes e depois de cada compromisso existente).
 */

export interface AppointmentSlot {
  id?: string
  title?: string
  start_date: string | Date
  end_date: string | Date
  status?: string
}

export interface FreeSlotSuggestion {
  start: Date
  end: Date
  startInput: string // formato YYYY-MM-DDTHH:mm para input datetime-local
  endInput: string
  formattedDate: string // ex: 24/10/2025
  formattedTimeRange: string // ex: 10:15 - 11:15
  bufferBeforeMinutes: number
  bufferAfterMinutes: number
}

export interface ConflictCheckResult {
  hasConflict: boolean
  conflictingAppointment: AppointmentSlot | null
  suggestions: FreeSlotSuggestion[]
}

const BUFFER_MS = 15 * 60 * 1000 // 15 minutos em ms

// Fuso de exibição do escritório (decisão do usuário: nunca o fuso do dispositivo)
import { OFFICE_TIMEZONE } from './timezone'

/**
 * Converte data para string aceita pelo input type="datetime-local" (YYYY-MM-DDTHH:mm)
 */
export function toLocalDateTimeInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const year = d.getFullYear()
  const month = pad(d.getMonth() + 1)
  const day = pad(d.getDate())
  const hours = pad(d.getHours())
  const minutes = pad(d.getMinutes())
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

/**
 * Formata intervalo de horas em PT-BR
 */
export function formatTimeRange(start: Date, end: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(start.getHours())}:${pad(start.getMinutes())} às ${pad(end.getHours())}:${pad(end.getMinutes())}`
}

/**
 * Verifica se um intervalo proposto [candidateStart, candidateEnd] respeita o buffer de 15 min
 * em relação a todos os compromissos ativos.
 *
 * Regra do buffer de 15 min:
 * Para todo compromisso existente E com [start_E, end_E]:
 * A zona bloqueada ao redor de E é [start_E - 15min, end_E + 15min].
 * Portanto, o novo compromisso N com [start_N, end_N] só é válido se:
 * NÃO houver sobreposição entre [start_N, end_N] e [start_E - 15min, end_E + 15min].
 * Ou seja:
 * candidateEnd <= start_E - 15min  OU  candidateStart >= end_E + 15min
 */
export function isSlotFreeWithBuffer(
  candidateStart: Date,
  candidateEnd: Date,
  activeAppointments: AppointmentSlot[],
  ignoreAppointmentId?: string,
): boolean {
  const cStart = candidateStart.getTime()
  const cEnd = candidateEnd.getTime()
  if (isNaN(cStart) || isNaN(cEnd) || cEnd <= cStart) return false

  for (const app of activeAppointments) {
    if (ignoreAppointmentId && app.id === ignoreAppointmentId) continue
    if (app.status === 'cancelado') continue

    const appStart = new Date(app.start_date).getTime()
    const appEnd = new Date(app.end_date).getTime()
    if (isNaN(appStart) || isNaN(appEnd) || appEnd <= appStart) continue

    // Zona bloqueada com buffer de 15 minutos em ambas as extremidades
    const blockedStart = appStart - BUFFER_MS
    const blockedEnd = appEnd + BUFFER_MS

    // Há sobreposição se: candidateStart < blockedEnd && candidateEnd > blockedStart
    if (cStart < blockedEnd && cEnd > blockedStart) {
      return false
    }
  }

  return true
}

/**
 * Sugere os próximos horários livres respeitando buffer de 15 min antes e depois
 * @param desiredStart Data de início desejada
 * @param durationMinutes Duração da reunião em minutos (padrão 60)
 * @param activeAppointments Lista de compromissos existentes
 * @param maxSuggestions Quantidade de sugestões a retornar (padrão 4, 3 a 5)
 * @param ignoreAppointmentId ID de compromisso a desconsiderar (em edições)
 */
export function findFreeSlotSuggestions(
  desiredStart: Date,
  durationMinutes: number = 60,
  activeAppointments: AppointmentSlot[],
  maxSuggestions: number = 4,
  ignoreAppointmentId?: string,
): FreeSlotSuggestion[] {
  const suggestions: FreeSlotSuggestion[] = []
  const durationMs = Math.max(15, durationMinutes) * 60 * 1000

  // Coletar momentos de referência:
  // 1. O horário desejado
  // 2. Imediatamente após cada compromisso existente + 15 min buffer
  const candidateMoments: number[] = [desiredStart.getTime()]

  const sortedAppointments = [...activeAppointments]
    .filter((a) => a.status !== 'cancelado')
    .sort((a, b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime())

  for (const app of sortedAppointments) {
    if (ignoreAppointmentId && app.id === ignoreAppointmentId) continue
    const appEnd = new Date(app.end_date).getTime()
    if (!isNaN(appEnd)) {
      // Slot que começa após o fim do compromisso + 15 min
      candidateMoments.push(appEnd + BUFFER_MS)
    }
  }

  // Ordenar momentos candidatos a partir do desejado (não sugerir horários muito no passado)
  const nowMs = Date.now()
  const baseMs = Math.max(nowMs, desiredStart.getTime())

  // Criar fila de horários candidatos em incrementos de 15 minutos durante o horário comercial (08:00 às 18:00)
  // em até 5 dias úteis à frente
  const testPoints: number[] = []

  // Adicionar momentos baseados nos fins de compromissos
  for (const m of candidateMoments) {
    if (m >= baseMs) testPoints.push(m)
  }

  // Adicionar varredura sistemática a partir da base
  let scanCursor = new Date(baseMs)
  // Arredondar para próximo quarto de hora (00, 15, 30, 45)
  const mRemainder = scanCursor.getMinutes() % 15
  if (mRemainder !== 0) {
    scanCursor = new Date(scanCursor.getTime() + (15 - mRemainder) * 60 * 1000)
  }
  scanCursor.setSeconds(0, 0)

  // Percorrer até 5 dias
  const maxScanEnd = baseMs + 5 * 24 * 60 * 60 * 1000
  while (scanCursor.getTime() < maxScanEnd && testPoints.length < 80) {
    const hour = scanCursor.getHours()
    const dayOfWeek = scanCursor.getDay() // 0 = Domingo, 6 = Sábado

    // Horário comercial preferencial: Segunda a Sexta, 08:00 às 18:00
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      if (hour >= 8 && hour < 18) {
        testPoints.push(scanCursor.getTime())
      }
    }

    // Avançar 15 minutos
    scanCursor = new Date(scanCursor.getTime() + 15 * 60 * 1000)
    // Se passar das 18h, pular para as 08:00 do dia seguinte
    if (scanCursor.getHours() >= 18) {
      scanCursor.setDate(scanCursor.getDate() + 1)
      scanCursor.setHours(8, 0, 0, 0)
    }
  }

  // Eliminar duplicatas e ordenar cronologicamente
  const uniqueMoments = Array.from(new Set(testPoints)).sort((a, b) => a - b)

  for (const startTimeMs of uniqueMoments) {
    if (suggestions.length >= maxSuggestions) break

    const candStart = new Date(startTimeMs)
    const candEnd = new Date(startTimeMs + durationMs)

    // Se termina depois das 18:30, pular para o próximo dia útil
    if (candEnd.getHours() > 18 || (candEnd.getHours() === 18 && candEnd.getMinutes() > 30)) {
      continue
    }

    if (isSlotFreeWithBuffer(candStart, candEnd, activeAppointments, ignoreAppointmentId)) {
      // Slot livre com buffer verificado!
      suggestions.push({
        start: candStart,
        end: candEnd,
        startInput: toLocalDateTimeInput(candStart),
        endInput: toLocalDateTimeInput(candEnd),
        formattedDate: candStart.toLocaleDateString('pt-BR', {
          weekday: 'short',
          day: '2-digit',
          month: '2-digit',
          timeZone: OFFICE_TIMEZONE,
        }),
        formattedTimeRange: formatTimeRange(candStart, candEnd),
        bufferBeforeMinutes: 15,
        bufferAfterMinutes: 15,
      })
    }
  }

  return suggestions
}

/**
 * Detecta se uma data de início/fim colide com compromissos existentes
 * E gera automaticamente as sugestões de horários livres com buffer de 15 minutos.
 */
export function checkScheduleConflictWithBuffer(
  startStr: string,
  endStr: string,
  appointments: AppointmentSlot[],
  ignoreAppointmentId?: string,
): ConflictCheckResult {
  if (!startStr || !endStr) {
    return { hasConflict: false, conflictingAppointment: null, suggestions: [] }
  }

  const startDate = new Date(startStr)
  const endDate = new Date(endStr)
  const startTime = startDate.getTime()
  const endTime = endDate.getTime()

  if (isNaN(startTime) || isNaN(endTime) || endTime <= startTime) {
    return { hasConflict: false, conflictingAppointment: null, suggestions: [] }
  }

  const durationMin = Math.round((endTime - startTime) / (60 * 1000))
  const activeAppts = appointments.filter(
    (a) => a.status !== 'cancelado' && (!ignoreAppointmentId || a.id !== ignoreAppointmentId),
  )

  // 1. Verificar colisão direta (sobreposição de horário ou invasão de buffer)
  let foundConflict: AppointmentSlot | null = null

  for (const app of activeAppts) {
    const appStart = new Date(app.start_date).getTime()
    const appEnd = new Date(app.end_date).getTime()
    if (isNaN(appStart) || isNaN(appEnd)) continue

    // Verifica sobreposição real de horário
    if (startTime < appEnd && endTime > appStart) {
      foundConflict = app
      break
    }

    // Verifica violação de buffer de 15 minutos (se estiver a menos de 15 min do compromisso existente)
    const blockedStart = appStart - BUFFER_MS
    const blockedEnd = appEnd + BUFFER_MS
    if (startTime < blockedEnd && endTime > blockedStart) {
      foundConflict = app
      break
    }
  }

  if (foundConflict) {
    const suggestions = findFreeSlotSuggestions(
      startDate,
      durationMin,
      activeAppts,
      4,
      ignoreAppointmentId,
    )
    return {
      hasConflict: true,
      conflictingAppointment: foundConflict,
      suggestions,
    }
  }

  return {
    hasConflict: false,
    conflictingAppointment: null,
    suggestions: [],
  }
}
