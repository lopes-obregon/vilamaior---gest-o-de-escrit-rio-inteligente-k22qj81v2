import { useEffect, useState, useMemo } from 'react'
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
import { getInvoices, markOverdueInvoices, type Invoice } from '@/services/invoices'
import { toISODate } from '@/lib/date-utils'

interface Props {
  /** Callback fired when the user clicks "Ver Faturas". */
  onViewInvoices: () => void
  /** Faturas opcionais passadas pelo componente pai */
  invoices?: Invoice[]
}

/**
 * Automatically shown when the user enters the Financeiro module. Consults the
 * invoices, asks the backend to promote overdue pending invoices to
 * "em_atraso", then counts pending and overdue invoices. If there are none,
 * nothing is shown.
 *
 * Protegido defensivamente contra valores undefined, arrays não inicializados
 * e datas inválidas.
 */
export function PendingInvoicesAlert({ onViewInvoices, invoices: propInvoices }: Props) {
  const [open, setOpen] = useState(false)
  const [fetchedInvoices, setFetchedInvoices] = useState<Invoice[] | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        // Tentar promover faturas vencidas no backend
        try {
          await markOverdueInvoices()
        } catch {
          // não-fatal: o hook de listagem no backend também faz isso
        }

        // Se o componente pai não forneceu faturas, buscar diretamente
        if (propInvoices === undefined) {
          const res = await getInvoices()
          if (!cancelled) {
            setFetchedInvoices(Array.isArray(res) ? res : [])
          }
        }
      } catch (err) {
        console.warn('[PendingInvoicesAlert] Falha silenciosa ao carregar faturas:', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [propInvoices])

  // Lista normalizada e estritamente protegida por Array.isArray
  const lista: Invoice[] = useMemo(() => {
    if (propInvoices !== undefined) {
      return Array.isArray(propInvoices) ? propInvoices : []
    }
    return Array.isArray(fetchedInvoices) ? fetchedInvoices : []
  }, [propInvoices, fetchedInvoices])

  // Contagem protegida
  const { pending, overdue } = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    let p = 0
    let o = 0

    for (const inv of lista) {
      if (!inv || typeof inv !== 'object') continue
      const status = inv.status || ''
      if (status === 'cancelado' || status === 'pago') continue

      // Validação segura de data de vencimento
      let due = ''
      if (inv.due_date) {
        try {
          const parsed = new Date(inv.due_date)
          if (!isNaN(parsed.getTime())) {
            due = toISODate(inv.due_date) || ''
          }
        } catch {
          due = ''
        }
      }

      if (status === 'em_atraso' || (status === 'pendente' && due && due < today)) {
        o++
      } else if (status === 'parcial' || status === 'pendente') {
        p++
      }
    }

    return { pending: p, overdue: o }
  }, [lista])

  // Abrir o diálogo apenas se houver pendências e não estiver carregando
  useEffect(() => {
    if (!loading && (pending > 0 || overdue > 0)) {
      setOpen(true)
    }
  }, [loading, pending, overdue])

  const total = pending + overdue

  const handleView = () => {
    setOpen(false)
    if (typeof onViewInvoices === 'function') {
      onViewInvoices()
    }
  }

  // Nada a exibir caso ainda esteja carregando ou não haja pendências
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
