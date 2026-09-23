import { useState, useEffect, useMemo } from 'react'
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
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Plus, Trash2, FileText, Info, Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { createInvoice, type InvoiceItem } from '@/services/invoices'
import { getUsers, type GetUsersOptions } from '@/services/users'
import { getContracts, type Contract } from '@/services/contracts'
import { getErrorMessage } from '@/lib/pocketbase/errors'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: () => void
}

export function CreateInvoiceDialog({ open, onOpenChange, onCreated }: Props) {
  const [clients, setClients] = useState<any[]>([])
  const [contracts, setContracts] = useState<Contract[]>([])
  const [loadingInitial, setLoadingInitial] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Form states
  const [clientId, setClientId] = useState('')
  const [contractId, setContractId] = useState('')
  const [amount, setAmount] = useState<number>(0)
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  )
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [itemDescription, setItemDescription] = useState('Honorários Contratuais')
  const [calcExplanation, setCalcExplanation] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return

    async function load() {
      try {
        setLoadingInitial(true)
        const [usersList, contractsList] = await Promise.all([getUsers(), getContracts()])
        const onlyClients = usersList.filter((u) => u.role === 'cliente' || (!u.role && u.name))
        setClients(onlyClients)
        setContracts(contractsList)

        // default invoice number
        const ym = new Date().toISOString().slice(0, 7).replace('-', '')
        const rnd = Math.floor(1000 + Math.random() * 9000)
        setInvoiceNumber(`FAT-${ym}-${rnd}`)
      } catch (err) {
        toast.error('Erro ao carregar clientes: ' + getErrorMessage(err))
      } finally {
        setLoadingInitial(false)
      }
    }
    load()
  }, [open])

  // Quando o cliente for selecionado, busca contratos ativos dele
  const clientContracts = useMemo(() => {
    if (!clientId) return []
    return contracts.filter((c) => c.client_id === clientId && c.status === 'ativo')
  }, [clientId, contracts])

  // Reação ao selecionar o cliente: pré-preenche com o primeiro contrato ativo
  const handleClientChange = (cId: string) => {
    setClientId(cId)
    const activeForClient = contracts.filter((c) => c.client_id === cId && c.status === 'ativo')
    if (activeForClient.length > 0) {
      applyContractValues(activeForClient[0])
    } else {
      setContractId('')
      setCalcExplanation(null)
    }
  }

  // Preenche o valor e descrição da fatura baseado no contrato
  const applyContractValues = (c: Contract) => {
    setContractId(c.id)
    const rawVal = c.monthly_fee ?? c.value ?? 0
    const period = c.billing_period || 'mensal'

    let finalAmount = rawVal
    let note = ''

    if (period === 'mensal') {
      finalAmount = rawVal
      note = `Valor integral do contrato mensal: ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(rawVal)}.`
    } else if (period === 'trimestral') {
      finalAmount = rawVal
      note = `Contrato trimestral — fatura preenchida com o valor total do período trimestral (${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(rawVal)}).`
    } else if (period === 'anual') {
      finalAmount = rawVal
      note = `Contrato anual — fatura preenchida com o valor total da anuidade (${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(rawVal)}).`
    }

    setAmount(finalAmount)
    setItemDescription(`Honorários Contratuais — Contrato: ${c.title || 'Contrato de Serviços'}`)
    setCalcExplanation(note)
  }

  const handleContractChange = (cId: string) => {
    if (cId === 'none') {
      setContractId('')
      setCalcExplanation(null)
      return
    }
    const found = contracts.find((c) => c.id === cId)
    if (found) {
      applyContractValues(found)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!clientId) {
      toast.error('Selecione o cliente')
      return
    }
    if (amount <= 0) {
      toast.error('Informe um valor de fatura maior que zero')
      return
    }

    try {
      setSubmitting(true)
      const selectedClient = clients.find((c) => c.id === clientId)

      const items: InvoiceItem[] = [
        {
          client_id: clientId,
          name: 'Honorários de Serviços',
          description: itemDescription || 'Prestação de serviços contábeis',
          amount: Number(amount),
        },
      ]

      await createInvoice({
        client_id: clientId,
        contract_id: contractId || undefined,
        amount: Number(amount),
        due_date: dueDate,
        invoice_number: invoiceNumber.trim(),
        items,
        status: 'pendente',
      })

      toast.success('Fatura criada com sucesso!')
      onCreated()
      onOpenChange(false)
    } catch (err) {
      toast.error('Erro ao emitir fatura: ' + getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900 font-bold">
            <FileText className="w-5 h-5 text-teal-600" />
            Nova Fatura Individual
          </DialogTitle>
          <DialogDescription>
            Crie uma fatura vinculada a um cliente. O valor e os dados são pré-preenchidos
            automaticamente caso o cliente possua um contrato ativo.
          </DialogDescription>
        </DialogHeader>

        {loadingInitial ? (
          <div className="py-10 text-center text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-teal-600" />
            <p className="text-xs">Carregando clientes e contratos...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">Cliente *</Label>
              <Select value={clientId} onValueChange={handleClientChange}>
                <SelectTrigger className="text-xs">
                  <SelectValue placeholder="Selecione o cliente..." />
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} {c.tax_id ? `(${c.tax_id})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {clientId && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Contrato Vinculado (Origem do Valor)
                </Label>
                <Select value={contractId || 'none'} onValueChange={handleContractChange}>
                  <SelectTrigger className="text-xs">
                    <SelectValue placeholder="Selecione o contrato..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum contrato (avulso)</SelectItem>
                    {clientContracts.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.title || 'Contrato Ativo'} — R$ {c.monthly_fee ?? c.value ?? 0} (
                        {c.billing_period || 'mensal'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {calcExplanation && (
              <div className="p-2.5 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900 flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <p className="font-semibold">Valor sincronizado com o contrato</p>
                  <p className="text-[11px] text-teal-800 leading-relaxed">{calcExplanation}</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Valor da Fatura (R$) *
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount || ''}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  placeholder="0,00"
                  className="text-xs font-semibold"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Data de Vencimento *</Label>
                <Input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Número da Fatura / Boleto
              </Label>
              <Input
                required
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="Ex: FAT-202505-1234"
                className="text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">Descrição dos Serviços</Label>
              <Input
                value={itemDescription}
                onChange={(e) => setItemDescription(e.target.value)}
                placeholder="Ex: Honorários contábeis e fiscais do mês"
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
              >
                {submitting ? 'Emitindo...' : 'Emitir Fatura'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
