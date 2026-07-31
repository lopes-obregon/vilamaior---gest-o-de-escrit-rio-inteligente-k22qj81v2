import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { capitalTransfer } from '@/services/invoices'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { ArrowLeftRight, Loader2 } from 'lucide-react'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onTransferred: () => void
}

export function CapitalTransferDialog({ open, onOpenChange, onTransferred }: Props) {
  const [amount, setAmount] = useState('')
  const [type, setType] = useState<'prolabore' | 'distribuicao_lucros'>('prolabore')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const amt = Number(amount)
    if (!amt || amt <= 0) {
      toast.error('Informe um valor válido')
      return
    }
    setLoading(true)
    try {
      await capitalTransfer(amt, type, date)
      toast.success('Transferência registrada com sucesso')
      onOpenChange(false)
      onTransferred()
      setAmount('')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
    setLoading(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowLeftRight className="w-5 h-5 text-blue-700" />
            Transferência PJ → PF
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
            Esta operação cria uma <strong>saída no contexto PJ</strong> e uma{' '}
            <strong>entrada equivalente no contexto PF</strong>, de forma auditável.
          </div>
          <div>
            <Label>Tipo de Transferência</Label>
            <Select
              value={type}
              onValueChange={(v) => setType(v as 'prolabore' | 'distribuicao_lucros')}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="prolabore">Pró-Labore</SelectItem>
                <SelectItem value="distribuicao_lucros">Distribuição de Lucros</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Valor (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div>
              <Label>Data</Label>
              <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          <Button type="submit" disabled={loading} className="w-full bg-blue-900 hover:bg-blue-800">
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-1 animate-spin" /> Processando...
              </>
            ) : (
              'Registrar Transferência'
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
