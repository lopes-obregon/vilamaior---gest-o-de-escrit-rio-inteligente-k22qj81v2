import { useRef, useState, useEffect, useCallback, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  children: ReactNode
  className?: string
}

export function StickyTableContainer({ children, className }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const floatingRef = useRef<HTMLDivElement>(null)
  const syncingRef = useRef(false)
  const [showFloating, setShowFloating] = useState(false)
  const [hasOverflow, setHasOverflow] = useState(false)
  const [contentWidth, setContentWidth] = useState(0)

  const checkOverflow = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    setHasOverflow(el.scrollWidth > el.clientWidth + 2)
    setContentWidth(el.scrollWidth)
  }, [])

  useEffect(() => {
    checkOverflow()
    const ro = new ResizeObserver(checkOverflow)
    if (scrollRef.current) {
      ro.observe(scrollRef.current)
      const tbl = scrollRef.current.querySelector('table')
      if (tbl) ro.observe(tbl)
    }
    return () => ro.disconnect()
  }, [checkOverflow])

  useEffect(() => {
    const container = scrollRef.current
    if (!container) return

    const update = () => {
      const rect = container.getBoundingClientRect()
      const inView = rect.bottom > 0 && rect.top < window.innerHeight
      const bottomVisible = rect.bottom <= window.innerHeight && rect.bottom > 0
      setShowFloating(hasOverflow && inView && !bottomVisible)
    }

    const mainEl = container.closest('main')
    const target: Element | Window = mainEl || window
    target.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    update()

    return () => {
      target.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [hasOverflow])

  const onMainScroll = useCallback(() => {
    if (syncingRef.current) return
    if (floatingRef.current && scrollRef.current) {
      syncingRef.current = true
      floatingRef.current.scrollLeft = scrollRef.current.scrollLeft
      setTimeout(() => {
        syncingRef.current = false
      }, 0)
    }
  }, [])

  const onFloatScroll = useCallback(() => {
    if (syncingRef.current) return
    if (scrollRef.current && floatingRef.current) {
      syncingRef.current = true
      scrollRef.current.scrollLeft = floatingRef.current.scrollLeft
      setTimeout(() => {
        syncingRef.current = false
      }, 0)
    }
  }, [])

  return (
    <div className="relative">
      <div
        ref={scrollRef}
        className={cn(
          'overflow-auto max-h-[65vh] [&>div]:!overflow-visible',
          '[&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10',
          className,
        )}
        onScroll={onMainScroll}
      >
        {children}
      </div>
      {showFloating && (
        <div
          ref={floatingRef}
          className="fixed bottom-0 left-0 right-0 z-30 overflow-x-auto overflow-y-hidden border-t border-slate-300 bg-slate-100/95 backdrop-blur-sm shadow-[0_-2px_10px_rgba(0,0,0,0.08)]"
          onScroll={onFloatScroll}
        >
          <div style={{ width: `${contentWidth}px`, height: '14px' }} />
        </div>
      )}
    </div>
  )
}
