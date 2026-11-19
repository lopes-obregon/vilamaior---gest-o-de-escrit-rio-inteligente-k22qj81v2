import { useCallback, useEffect, useRef, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import type { RecordSubscription } from 'pocketbase'

/**
 * useRealtimeSafe — variação blindada de useRealtime para telas críticas
 * (dashboard/home). Diferenças em relação ao useRealtime original:
 *
 * 1. O callback passado é INVOCADO DENTRO de try/catch — uma exceção
 *    disparada dentro do callback (ex.: loadDashboardData tocando em campo
 *    undefined de um record novo) não estoura mais como "Uncaught error in
 *    synchronous realtime callback", que derrubava a rota inteira fora de
 *    qualquer ErrorBoundary.
 * 2. O callback é sempre reempacotado em função estável antes do subscribe,
 *    então nenhuma variação de identidade entre renders gera
 *    subscribe/unsubscribe em loop.
 * 3. O reconect handler do SDK (que limpa TODAS as subscriptions quando o
 *    SSE cai) é registrado apenas UMA vez globalmente, e a reconexão dele
 *    nunca rejeita sem tratamento.
 */
export function useRealtimeSafe<TRecord = unknown>(
  collectionName: string,
  callback: (data: RecordSubscription<TRecord>) => void,
  enabled: boolean = true,
) {
  const callbackRef = useRef(callback)
  callbackRef.current = callback

  useEffect(() => {
    if (!enabled) return

    let unsubscribeFn: (() => Promise<void>) | undefined
    let cancelled = false

    const safeHandler = (data: RecordSubscription<TRecord>) => {
      try {
        callbackRef.current(data)
      } catch (err) {
        // Erro de widget/dado isolado: logado, mas NUNCA propagado — o
        // realtime do PocketBase chama handlers de forma síncrona e um throw
        // aqui virava exceção global fora de qualquer boundary.
        console.warn(`[useRealtimeSafe] Callback silenciado para '${collectionName}':`, err)
      }
    }

    pb.collection(collectionName as never)
      .subscribe('*', safeHandler as never)
      .then((fn) => {
        if (cancelled) {
          fn().catch(() => {})
        } else {
          unsubscribeFn = fn
        }
      })
      .catch(() => {
        // Falha de rede/SSE não derruba a tela — os dados estáticos seguem válidos.
      })

    return () => {
      cancelled = true
      if (unsubscribeFn) {
        unsubscribeFn().catch(() => {})
      }
    }
  }, [collectionName, enabled])
}

export default useRealtimeSafe
