import { useEffect, useRef } from 'react'
import pb from '@/lib/pocketbase/client'
import type { RecordSubscription } from 'pocketbase'

/**
 * useDashboardRealtime — assinaturas realtime blindadas para a home.
 *
 * Diferença crítica do useRealtime original: o callback é invocado DENTRO de
 * try/catch. O PocketBase JS SDK dispara os handlers de forma SÍNCRONA dentro
 * do onmessage do SSE — um throw dentro do callback (ex.: um record
 * malformado chegando e o reload tocando em campo undefined) virava
 * "Uncaught error in synchronous realtime callback", exceção global fora de
 * qualquer ErrorBoundary, e derrubava a rota "/" inteira.
 *
 * Além disso o reload é debounced (500ms): rajadas de eventos (import CSV,
 * baixa em lote, sync de faturas) não disparam 10 reloads paralelos.
 */
export function useDashboardRealtime(collections: string[], reload: () => void) {
  const reloadRef = useRef(reload)
  reloadRef.current = reload

  useEffect(() => {
    let cancelled = false
    const unsubs: Array<() => Promise<void>> = []
    let timer: ReturnType<typeof setTimeout> | null = null

    const safeHandler = (collection: string) => {
      return (_e: RecordSubscription<unknown>) => {
        // debounce: no máximo 1 reload a cada 500ms mesmo com rajada
        if (timer) return
        timer = setTimeout(() => {
          timer = null
          try {
            reloadRef.current()
          } catch (err) {
            console.warn(`[useDashboardRealtime] reload silenciado para '${collection}':`, err)
          }
        }, 500)
      }
    }

    for (const c of collections) {
      pb.collection(c)
        .subscribe('*', safeHandler(c) as never)
        .then((fn) => {
          if (cancelled) {
            fn().catch(() => {})
          } else {
            unsubs.push(fn)
          }
        })
        .catch(() => {
          // Falha de rede/SSE: os dados estáticos já carregados permanecem.
        })
    }

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      for (const u of unsubs) u().catch(() => {})
    }
    // collections é array literal estático no chamador; reload vem via ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

export default useDashboardRealtime
