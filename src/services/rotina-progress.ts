/**
 * Progresso da Rotina do Dia — persistido por usuário/dia na coleção
 * rotina_progress (migration dedicada). Fallback resiliente: se a coleção
 * ainda não existir na base, o guia funciona em memória sem quebrar.
 */
import { pb } from '@/lib/pocketbase/client'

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
    const res = await pb.collection('rotina_progress').getList(1, 1, {
      filter: `user = '${currentUserId}' && dia = '${dia}'`,
      requestKey: `rotina-${key}`,
    })
    if (res.items.length > 0) {
      const item = res.items[0]
      const progress: RotinaProgress = {
        id: item.id,
        dia,
        etapas: (item.etapas as Record<string, boolean>) ?? {},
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
    const payload = { user: currentUserId, dia: progress.dia, etapas: progress.etapas }
    if (progress.id) {
      await pb.collection('rotina_progress').update(progress.id, payload)
    } else {
      const created = await pb.collection('rotina_progress').create(payload)
      progress.id = created.id
      CACHE.set(key, progress)
    }
  } catch {
    // mantém apenas em memória se a gravação falhar.
  }
}
