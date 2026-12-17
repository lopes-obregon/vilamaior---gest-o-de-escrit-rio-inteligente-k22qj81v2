/**
 * Progresso da Rotina do Dia — persistido por usuário/dia na coleção
 * rotina_dia_progresso (migration 0131: user, dia, modo, etapas_concluidas).
 * Fallback resiliente: se a coleção ainda não existir na base, o guia
 * funciona em memória sem quebrar.
 */
import pb from '@/lib/pocketbase/client'

export interface RotinaProgress {
  id?: string
  dia: string
  etapas: Record<string, boolean>
}

const CACHE = new Map<string, RotinaProgress>()
let currentUserId = 'anon'

/** Chamado pelo VistaExplodida antes de carregar o progresso. */
export function setRotinaUser(userId?: string | null): void {
  currentUserId = userId || 'anon'
}

export function todayKey(): string {
  const d = new Date()
  const off = d.getTimezoneOffset()
  return new Date(d.getTime() - off * 60_000).toISOString().slice(0, 10)
}

export async function getRotinaProgress(): Promise<RotinaProgress> {
  const dia = todayKey()
  const key = `${currentUserId}:${dia}`
  if (CACHE.has(key)) return CACHE.get(key)!
  try {
    const res = await pb.collection('rotina_dia_progresso').getList(1, 1, {
      filter: `user = '${currentUserId}' && dia = '${dia}'`,
    })
    if (res.items.length > 0) {
      const item = res.items[0]
      const etapasRaw = (item as { etapas_concluidas?: unknown }).etapas_concluidas
      const progress: RotinaProgress = {
        id: item.id,
        dia,
        etapas:
          etapasRaw && typeof etapasRaw === 'object' ? (etapasRaw as Record<string, boolean>) : {},
      }
      CACHE.set(key, progress)
      return progress
    }
  } catch {
    // coleção ausente/offline — segue com estado vazio (em memória).
  }
  const empty: RotinaProgress = { dia, etapas: {} }
  CACHE.set(key, empty)
  return empty
}

export async function saveRotinaProgress(progress: RotinaProgress): Promise<void> {
  const key = `${currentUserId}:${progress.dia}`
  CACHE.set(key, progress)
  try {
    const payload = {
      user: currentUserId,
      dia: progress.dia,
      modo: 'rotina',
      etapas_concluidas: progress.etapas,
    }
    if (progress.id) {
      await pb.collection('rotina_dia_progresso').update(progress.id, payload)
    } else {
      const created = await pb.collection('rotina_dia_progresso').create(payload)
      progress.id = created.id
      CACHE.set(key, progress)
    }
  } catch {
    // mantém apenas em memória se a gravação falhar.
  }
}
