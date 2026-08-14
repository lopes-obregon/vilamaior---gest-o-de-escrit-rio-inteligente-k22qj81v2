import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { type Transaction, markTransactionAsPaid } from '@/services/transactions'
import {
  uploadComprovante,
  clearComprovante,
  getTransactionFileUrl,
} from '@/services/finance-settings'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { Upload, Paperclip, Loader2, CheckCircle2 } from 'lucide-react'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  transaction: Transaction | null
  onPaid: () => void
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10)
}

function formatBR(iso?: string): string {
  if (!iso) return '-'
  const v = iso.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return v
  return v.split('-').reverse().join('/')
}

export function PayFixedExpenseDialog({ open, onOpenChange, transaction, onPaid }: Props) {
  const [paidDate, setPaidDate] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [removeExisting, setRemoveExisting] = useState(false)

  useEffect(() => {
    if (transaction) {
      setPaidDate(transaction.paid_date ? transaction.paid_date.slice(0, 10) : todayISO())
      setFile(null)
      setRemoveExisting(false)
    }
  }, [transaction, open])

  if (!transaction) return null

  const existingComprovante = transaction.comprovante || ''

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!transaction) return
    const finalDate = paidDate || todayISO()
    setSaving(true)
    try {
      await markTransactionAsPaid(transaction.id, finalDate)
      if (file) {
        try {
          await uploadComprovante(transaction.id, file)
        } catch (err) {
          toast.error(
            'Pagamento liquidado, mas falha ao anexar comprovante: ' + getErrorMessage(err),
          )
        }
      } else if (removeExisting && existingComprovante) {
        try {
          await clearComprovante(transaction.id)
        } catch {
          /* ignore */
        }
      }
      toast.success('Pagamento liquidado! Próxima parcela do ciclo gerada no financeiro.')
      onOpenChange(false)
      onPaid()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" /> Liquidar Conta Fixa
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-sm">
            <p className="font-medium text-slate-800">{transaction.description}</p>
            <p className="text-slate-500">
              Vencimento:{' '}
              <span className="font-medium text-slate-700">{formatBR(transaction.date)}</span>
            </p>
          </div>

          <div>
            <Label>Data de Pagamento</Label>
            <Input
              type="date"
              required
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
            />
            <p className="text-xs text-slate-400 mt-1">
              Caso não preencha, será usada a data atual ao confirmar.
            </p>
          </div>

          <div>
            <Label>Comprovante de Pagamento</Label>
            {existingComprovante && !removeExisting ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2">
                <a
                  href={getTransactionFileUrl(transaction.id, existingComprovante)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 text-sm text-blue-700 hover:underline truncate"
                >
                  <Paperclip className="w-4 h-4 shrink-0" />
                  <span className="truncate">{existingComprovante}</span>
                </a>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-500 h-7"
                  onClick={() => setRemoveExisting(true)}
                >
                  Remover
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <label className="flex-1 cursor-pointer">
                  <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 p-2 text-sm text-slate-500 hover:bg-slate-50">
                    <Upload className="w-4 h-4" />
                    <span className="truncate">
                      {file ? file.name : 'Anexar comprovante (PDF, imagem, XML, CSV)'}
                    </span>
                  </div>
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.xml,.csv"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) setFile(f)
                    }}
                  />
                </label>
                {file && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-red-500 h-7"
                    onClick={() => setFile(null)}
                  >
                    ✕
                  </Button>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700" disabled={saving}>
              {saving ? (
                <Loader2 className="w-4 h-4 mr-1 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4 mr-1" />
              )}
              Liquidar e Renovar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
