import { useCallback, useEffect, useState } from 'react'
import { ShieldCheck, ShieldAlert, ShieldX, Check, RefreshCw } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/hooks/use-auth'
import { useRealtimeSafe } from '@/hooks/use-realtime-safe'
import { formatBRDateTime } from '@/lib/date-utils'

export interface IntegrityAlertItem {
  id: string
  title: string
  message: string
  severity: string
  status: string
  created: string
}

const SEVERITY_LABEL: Record<'alta' | 'media', string> = {
  alta: 'Severidade alta',
  media: 'Severidade média',
}

function severityOf(a: IntegrityAlertItem): 'alta' | 'media' {
  return a.severity === 'alta' ? 'alta' : 'media'
}

export function DataIntegrityCard() {
  const { user } = useAuth()
  const isAdminOrDev = user?.role === 'admin' || user?.role === 'desenvolvedor'
  const [alerts, setAlerts] = useState<IntegrityAlertItem[]>([])
  const [loading, setLoading] = useState(true)
  const [dismissing, setDismissing] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!isAdminOrDev || !user?.id) {
      setAlerts([])
      setLoading(false)
      return
    }
    try {
      const records = await pb.collection('notifications').getList(1, 30, {
        filter: `type = 'integrity' && user_id = '${user.id}' && read = false`,
        sort: '-created',
      })
      const items: IntegrityAlertItem[] = (Array.isArray(records?.items) ? records.items : []).map(
        (r) => ({
          id: r.id,
          title: String(r.title || ''),
          message: String(r.message || ''),
          severity: String(r.severity || 'media'),
          status: String(r.status || 'aberto'),
          created: String(r.created || ''),
        }),
      )
      setAlerts(items)
    } catch (err) {
      console.warn('[DataIntegrityCard] falha ao carregar alertas de integridade:', err)
      setAlerts([])
    } finally {
      setLoading(false)
    }
  }, [isAdminOrDev, user?.id])

  useEffect(() => {
    load()
  }, [load])

  useRealtimeSafe('notifications', () => {
    load()
  })

  const dismiss = async (id: string) => {
    setDismissing(id)
    try {
      await pb.collection('notifications').update(id, { read: true })
      setAlerts((prev) => prev.filter((a) => a.id !== id))
    } catch (err) {
      console.error('[DataIntegrityCard] erro ao dispensar alerta:', err)
    } finally {
      setDismissing(null)
    }
  }

  if (!isAdminOrDev) return null
  if (!loading && alerts.length === 0) return null

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-lg bg-slate-100">
            {alerts.some((a) => severityOf(a) === 'alta') ? (
              <ShieldAlert className="w-5 h-5 text-rose-600" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="font-semibold text-slate-900 text-sm">Integridade dos dados</h2>
            <p className="text-xs text-slate-500">
              Auditoria automática diária — anomalias em aberto:{' '}
              <span className="font-semibold">{loading ? '…' : alerts.length}</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          title="Recarregar"
          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading ? (
        <div className="px-5 py-6 text-xs text-slate-400">Carregando alertas…</div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {alerts.map((a) => {
            const isAlta = severityOf(a) === 'alta'
            return (
              <li key={a.id} className="px-5 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          isAlta ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {SEVERITY_LABEL[parsed.severity]}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {a.created ? formatBRDateTime(a.created) : ''}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-700 leading-relaxed">
                      {a.message || a.title || 'Alerta de integridade'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={dismissing === a.id}
                    onClick={() => dismiss(a.id)}
                    title="Dispensar alerta (marca como resolvido — não altera dados de negócio)"
                    className="shrink-0 inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 transition-colors"
                  >
                    <Check className="w-3 h-3" />
                    {dismissing === a.id ? 'Dispensando…' : 'Dispensar'}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {!loading && alerts.length === 0 && null}
      <div className="px-5 py-2.5 border-t border-slate-100 flex items-center gap-1.5 text-[10px] text-slate-400">
        <ShieldX className="w-3 h-3" />
        Dispensar apenas marca o alerta como resolvido — nenhum dado de negócio é alterado. Se a
        anomalia persistir, o alerta volta no dia seguinte.
      </div>
    </div>
  )
}
