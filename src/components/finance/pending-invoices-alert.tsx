import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { AlertTriangle, Clock, FileText } from 'lucide-react'
import { getInvoices, markOverdueInvoices } from '@/services/invoices'
import { toISODate } from '@/lib/date-utils'

interface Props {
  /** Callback fired when the user clicks "Ver Faturas". */
  onViewInvoices: () => void
}

/**
 * Automatically shown when the user enters the Financeiro module. Consults the
 * invoices, asks the backend to promote overdue pending invoices to
 * "em_atraso", then counts pending and overdue invoices. If there are none,
 * nothing is shown.
 */
export function PendingInvoicesAlert({ onViewInvoices }: Props) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(0)
  const [overdue, setOverdue] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        // Ask the backend to promote overdue pendentes → em_atraso first, so
        // the counts below are accurate.
        try {
          await markOverdueInvoices()
        } catch {
          // non-fatal: the list-time hook also does this on the backend
        }
        const invoices = await getInvoices()
        const today = new Date().toISOString().slice(0, 10)
        let p = 0
        let o = 0
        for (const inv of invoices || []) {
          if (!inv || inv.status === 'cancelado' || inv.status === 'pago') continue
          const due = toISODate(inv.due_date)
          if (inv.status === 'em_atraso' || (inv.status === 'pendente' && due && due < today)) {
            o++
          } else if (inv.status === 'pendente') {
            p++
          }
        }
        if (cancelled) return
        setPending(p)
        setOverdue(o)
        if (p > 0 || o > 0) setOpen(true)
      } catch {
        // silent — the alert is non-critical
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const total = pending + overdue

  const handleView = () => {
    setOpen(false)
    onViewInvoices()
  }

  // Nothing to show.
  if (loading || total === 0) return null

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-800">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            Faturas pendentes
          </DialogTitle>
          <DialogDescription>
            Existem cobranças que precisam da sua atenção no módulo Financeiro.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-1">
          {overdue > 0 && (
            <div className="flex items-center gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3">
              <div className="w-9 h-9 rounded-lg bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <p className="text-sm font-semibold text-rose-800">
                  {overdue} {overdue === 1 ? 'fatura em atraso' : 'faturas em atraso'}
                </p>
                <p className="text-xs text-rose-600">Vencimento ultrapassado e ainda não pagas.</p>
              </div>
            </div>
          )}
          {pending > 0 && (
            <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="w-9 h-9 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <p className="text-sm font-semibold text-amber-800">
                  {pending} {pending === 1 ? 'fatura pendente' : 'faturas pendentes'}
                </p>
                <p className="text-xs text-amber-600">Ainda dentro do prazo de vencimento.</p>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>
            OK
          </Button>
          <Button onClick={handleView} className="bg-blue-900 hover:bg-blue-800 text-white">
            <FileText className="w-4 h-4 mr-1" />
            Ver Faturas
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
