import { useEffect, useRef } from 'react'
import type { RecordModel, RecordSubscription } from 'pocketbase'

import pb from '@/lib/pocketbase/client'

function waitForConnection(): Promise<void> {
  return new Promise((resolve) => {
    if (pb.realtime.clientId) {
      resolve()
      return
    }

    try {
      const result = pb.realtime.connect()
      if (result && typeof (result as unknown as Promise<void>).then === 'function') {
        ;(result as Promise<void>).then(() => resolve()).catch(() => resolve())
        return
      }
    } catch {
      // connect() threw — resolve anyway, subscribe will handle the error
    }

    let attempts = 0
    const maxAttempts = 25
    const interval = setInterval(() => {
      attempts++
      if (pb.realtime.clientId) {
        clearInterval(interval)
        resolve()
      } else if (attempts >= maxAttempts) {
        clearInterval(interval)
        resolve()
      }
    }, 200)
  })
}

export function useRealtime<TRecord extends RecordModel = RecordModel>(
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
    let retryTimeout: ReturnType<typeof setTimeout> | undefined
    let retryCount = 0
    let reconnectCheck: ReturnType<typeof setInterval> | undefined
    let lastClientId = ''

    const attemptSubscribe = async () => {
      if (cancelled) return

      try {
        await waitForConnection()
        if (cancelled) return

        if (unsubscribeFn) {
          try {
            await unsubscribeFn()
          } catch {
            /* intentionally ignored */
          }
          unsubscribeFn = undefined
        }

        const fn = await pb.collection<TRecord>(collectionName).subscribe('*', (e) => {
          callbackRef.current(e)
        })

        if (cancelled) {
          try {
            await fn()
          } catch {
            /* intentionally ignored */
          }
        } else {
          unsubscribeFn = fn
          lastClientId = pb.realtime.clientId
          retryCount = 0
        }
      } catch {
        if (cancelled) return
        const delay = Math.min(1000 * Math.pow(2, retryCount), 8000)
        retryCount++
        retryTimeout = setTimeout(attemptSubscribe, delay)
      }
    }

    attemptSubscribe()

    reconnectCheck = setInterval(() => {
      if (cancelled) return
      const currentId = pb.realtime.clientId
      if (lastClientId && currentId && lastClientId !== currentId) {
        lastClientId = currentId
        retryCount = 0
        attemptSubscribe()
      } else if (lastClientId && !currentId) {
        lastClientId = ''
      }
    }, 3000)

    return () => {
      cancelled = true
      if (retryTimeout) clearTimeout(retryTimeout)
      if (reconnectCheck) clearInterval(reconnectCheck)
      if (unsubscribeFn) {
        unsubscribeFn().catch(() => {})
      }
    }
  }, [collectionName, enabled])
}

export default useRealtime
