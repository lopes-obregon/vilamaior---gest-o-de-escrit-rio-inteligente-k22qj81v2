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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { generateBilling } from '@/services/invoices'
import { toast } from 'sonner'
import { Loader2, Zap, CalendarClock } from 'lucide-react'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onGenerated: () => void
}

const MONTHS = [
  { value: 1, label: 'Janeiro' },
  { value: 2, label: 'Fevereiro' },
  { value: 3, label: 'Março' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Maio' },
  { value: 6, label: 'Junho' },
  { value: 7, label: 'Julho' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Setembro' },
  { value: 10, label: 'Outubro' },
  { value: 11, label: 'Novembro' },
  { value: 12, label: 'Dezembro' },
]

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

export function GenerateBillingDialog({ open, onOpenChange, onGenerated }: Props) {
  const now = new Date()
  const [retroactive, setRetroactive] = useState(false)
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())
  const [paidDate, setPaidDate] = useState(todayISO())
  // C1: Padrão do escritório é FALSE (faturas nascem pendentes sem data de pagamento)
  const [markAsPaid, setMarkAsPaid] = useState(false)
  const [generating, setGenerating] = useState(false)

  // Reset to sensible defaults each time the dialog opens.
  useEffect(() => {
    if (open) {
      const t = new Date()
      setRetroactive(false)
      setMonth(t.getMonth() + 1)
      setYear(t.getFullYear())
      setPaidDate(todayISO())
      setMarkAsPaid(false)
    }
  }, [open])

  // Current year plus a few past years for retroactive billing.
  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => currentYear - i)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setGenerating(true)
    try {
      const today = new Date()
      const res = await generateBilling({
        month: retroactive ? month : today.getMonth() + 1,
        year: retroactive ? year : today.getFullYear(),
        // If empty, backend defaults to today — but send explicitly for clarity.
        paidDate: paidDate || todayISO(),
        markAsPaid,
      })
      toast.success(res.message || 'Faturamento mensal gerado com sucesso!')
      onOpenChange(false)
      onGenerated()
    } catch {
      toast.error('Erro ao gerar faturamento')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-teal-600" />
            {retroactive ? 'Gerar Faturamento Retroativo' : 'Gerar Faturamento do Mês Atual'}
          </DialogTitle>
          <DialogDescription>
            {retroactive
              ? 'Selecione o mês/ano de referência para gerar faturas retroativas.'
              : 'Gere as cobranças mensais dos contratos ativos. Você pode lançá-las já pagas ou como pendentes.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="flex items-center gap-2">
            <Checkbox
              id="retroactive"
              checked={retroactive}
              onCheckedChange={(v) => setRetroactive(v === true)}
            />
            <Label htmlFor="retroactive" className="cursor-pointer">
              Fatura retroativa
            </Label>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <Checkbox
              id="markAsPaid"
              checked={markAsPaid}
              onCheckedChange={(v) => setMarkAsPaid(v === true)}
              className="mt-0.5"
            />
            <div className="space-y-0.5">
              <Label htmlFor="markAsPaid" className="cursor-pointer">
                Lançar como pagas
              </Label>
              <p className="text-xs text-slate-500">
                {markAsPaid
                  ? 'As faturas serão criadas já liquidadas (status "pago"), com data de pagamento e transação de receita vinculada.'
                  : 'As faturas serão criadas como "pendente", sem data de pagamento e sem gerar transação vinculada.'}
              </p>
            </div>
          </div>

          {retroactive && (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Mês de referência</Label>
                <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((m) => (
                      <SelectItem key={m.value} value={String(m.value)}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Ano de referência</Label>
                <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {years.map((y) => (
                      <SelectItem key={y} value={String(y)}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {markAsPaid && (
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                Data de pagamento
              </Label>
              <Input
                type="date"
                required
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
              />
              <p className="text-xs text-slate-400">
                Informe a data em que as faturas foram pagas. Se não informada, o sistema preenche
                automaticamente com a data de hoje.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={generating}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={generating}
              className="bg-teal-600 hover:bg-teal-700 text-white"
            >
              {generating ? (
                <Loader2 className="w-4 h-4 mr-1 animate-spin" />
              ) : (
                <Zap className="w-4 h-4 mr-1" />
              )}
              Gerar Faturamento
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
