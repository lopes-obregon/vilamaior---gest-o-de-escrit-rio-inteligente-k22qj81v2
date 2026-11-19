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
import { getContractFinalValue } from '@/lib/contract-value'
import {
  findActiveContract,
  buildInvoiceDefaultsFromContract,
  getContractDueDay,
  getContractLateFeePercent,
} from '@/services/contract-billing-defaults'
import { AlertTriangle } from 'lucide-react'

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
  // Pilar 1: aviso "sem contrato — preencher manualmente" quando o cliente
  // não tem contrato ativo (valor/vencimento/multa não herdam).
  const [noContractWarning, setNoContractWarning] = useState(false)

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

  // Quando o cliente for selecionado, busca contratos do cliente (preferindo ativos)
  const clientContracts = useMemo(() => {
    if (!clientId) return []
    return contracts.filter((c) => c.client_id === clientId)
  }, [clientId, contracts])

  // Reação ao selecionar o cliente: detecta contrato compatível automaticamente
  const handleClientChange = (cId: string) => {
    setClientId(cId)
    const clientUser = clients.find((c) => c.id === cId)
    const allForClient = contracts.filter((c) => c.client_id === cId)
    const activeForClient = allForClient.filter((c) => c.status === 'ativo')

    // Preferência de detecção automática:
    // 1. Contrato ativo com valor compatível ao acordado do cliente
    // 2. Primeiro contrato ativo
    // 3. Primeiro contrato cadastrado do cliente
    let detected = activeForClient.find(
      (c) => clientUser?.contract_value && getContractFinalValue(c) === clientUser.contract_value,
    )

    if (!detected && activeForClient.length > 0) {
      detected = activeForClient[0]
    } else if (!detected && allForClient.length > 0) {
      detected = allForClient[0]
    }

    if (detected && detected.status === 'ativo') {
      applyContractValues(detected)
      setNoContractWarning(false)
    } else {
      setContractId('')
      setNoContractWarning(true)
      if (clientUser?.contract_value && clientUser.contract_value > 0) {
        setAmount(clientUser.contract_value)
      }
      // Sem contrato ativo: vencimento volta ao padrão (dia 10 da competência)
      const fallback = buildInvoiceDefaultsFromContract(null)
      setDueDate(fallback.dueDate)
      setCalcExplanation(null)
    }
  }

  // Preenche valor, vencimento e multa da fatura a partir do contrato
  // (Pilar 1: herda value/monthly_fee, due_day — fallback dia 10 — e
  // late_fee_percent). Revisão manual continua possível antes de emitir.
  const applyContractValues = (c: Contract) => {
    setContractId(c.id)
    const defaults = buildInvoiceDefaultsFromContract(c)
    const rawVal = getContractFinalValue(c)
    const period = c.billing_period || 'mensal'
    const fmtBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
    const day = getContractDueDay(c)
    const fee = getContractLateFeePercent(c)

    let note = ''
    if (period === 'mensal') {
      note = `Valor integral do contrato mensal: ${fmtBRL.format(rawVal)}.`
    } else if (period === 'trimestral') {
      note = `Contrato trimestral — fatura preenchida com o valor total do período trimestral (${fmtBRL.format(rawVal)}).`
    } else if (period === 'anual') {
      note = `Contrato anual — fatura preenchida com o valor total da anuidade (${fmtBRL.format(rawVal)}).`
    }
    note += ` Vencimento herdado do contrato: todo dia ${day}${fee > 0 ? ` • Multa por atraso: ${fee}%` : ''}.`

    setAmount(defaults.amount)
    setDueDate(defaults.dueDate)
    setItemDescription(`Honorários Contratuais — Contrato: ${c.title || 'Contrato de Serviços'}`)
    setCalcExplanation(note)
  }

  const handleContractChange = (cId: string) => {
    if (cId === 'none') {
      setContractId('')
      setNoContractWarning(true)
      setCalcExplanation(null)
      return
    }
    const found = contracts.find((c) => c.id === cId)
    if (found) {
      applyContractValues(found)
      setNoContractWarning(false)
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
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-slate-700">
                    Contrato Vinculado (Automático ou Manual)
                  </Label>
                  {contractId && (
                    <span className="text-[10px] font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                      Vínculo Ativo
                    </span>
                  )}
                </div>
                <Select value={contractId || 'none'} onValueChange={handleContractChange}>
                  <SelectTrigger className="text-xs">
                    <SelectValue placeholder="Selecione o contrato..." />
                  </SelectTrigger>
                  <SelectContent className="max-h-56">
                    <SelectItem value="none">Nenhum contrato (fatura avulsa)</SelectItem>
                    {clientContracts.map((c) => {
                      const fee = getContractFinalValue(c)
                      const fmtFee = new Intl.NumberFormat('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                      }).format(fee)
                      return (
                        <SelectItem key={c.id} value={c.id}>
                          {c.title || 'Contrato'} — {fmtFee} ({c.billing_period || 'mensal'}) [
                          {c.status}]
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-slate-500">
                  Sugerido automaticamente com base no cliente, mas você pode alterar ou remover
                  livremente.
                </p>
              </div>
            )}

            {noContractWarning && clientId && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                <p className="text-[11px] leading-relaxed">
                  <span className="font-semibold">Sem contrato ativo</span> — preencher manualmente:
                  valor, vencimento (padrão dia 10) e multa por atraso.
                </p>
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
