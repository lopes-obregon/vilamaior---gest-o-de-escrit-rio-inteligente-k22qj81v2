import { useEffect, useState, useCallback, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  getContractByClient,
  createContract,
  updateContract,
  type Contract,
  type BillingPeriod,
} from '@/services/contracts'
import { useRealtime } from '@/hooks/use-realtime'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { FileText, Plus, Pencil, Globe } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  client: any
}

export function ContractDialog({ open, onOpenChange, client }: Props) {
  const { canEditFinancial } = useAuth()
  const [contracts, setContracts] = useState<Contract[]>([])
  const [editContract, setEditContract] = useState<Contract | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({
    start_date: '',
    end_date: '',
    value: 0,
    billing_period: 'mensal' as BillingPeriod,
    status: 'ativo',
  })
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const load = useCallback(() => {
    if (!client?.id) return
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      getContractByClient(client.id)
        .then(setContracts)
        .catch(() => {})
    }, 300)
  }, [client?.id])

  useEffect(() => {
    if (open) load()
  }, [load, open])
  useRealtime('contracts', load)

  const openCreate = () => {
    setEditContract(null)
    setForm({
      start_date: new Date().toISOString().slice(0, 10),
      end_date: '',
      value: client?.contract_value || 0,
      billing_period: (client?.billing_period as BillingPeriod) || 'mensal',
      status: 'ativo',
    })
    setShowForm(true)
  }

  const openEdit = (c: Contract) => {
    setEditContract(c)
    setForm({
      start_date: c.start_date ? c.start_date.slice(0, 10) : '',
      end_date: c.end_date ? c.end_date.slice(0, 10) : '',
      value: c.monthly_fee ?? c.value ?? 0,
      billing_period: (c.billing_period as BillingPeriod) || 'mensal',
      status: c.status || 'ativo',
    })
    setShowForm(true)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const data = {
        client_id: client.id,
        start_date: form.start_date,
        end_date: form.end_date,
        value: Number(form.value),
        monthly_fee: Number(form.value),
        billing_period: form.billing_period,
        status: (editContract ? form.status : 'rascunho') as any,
      }
      if (editContract) {
        await updateContract(editContract.id, data)
        toast.success('Contrato atualizado')
      } else {
        await createContract(data)
        toast.success(
          'Contrato criado em status rascunho. Vincule os serviços na tela de detalhes antes de ativá-lo.',
        )
      }
      setShowForm(false)
      load()
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" /> Contratos — {client?.name || 'Cliente'}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {contracts.length === 0 && !showForm && (
            <p className="text-sm text-slate-500 text-center py-4">
              Nenhum contrato cadastrado para este cliente.
            </p>
          )}
          {contracts.map((c) => (
            <div key={c.id} className="border border-slate-200 rounded-lg p-3 space-y-2">
              <div className="flex justify-between items-start">
                <div className="space-y-1">
                  {c.parent_contract_id && (
                    <Badge variant="outline" className="text-blue-700">
                      <Globe className="w-3 h-3 mr-1" /> Do Grupo
                    </Badge>
                  )}
                  <div className="flex gap-4 text-sm">
                    <span className="text-slate-500">
                      Início:{' '}
                      <strong className="text-slate-800">
                        {c.start_date ? new Date(c.start_date).toLocaleDateString('pt-BR') : '-'}
                      </strong>
                    </span>
                    <span className="text-slate-500">
                      Fim:{' '}
                      <strong className="text-slate-800">
                        {c.end_date
                          ? new Date(c.end_date).toLocaleDateString('pt-BR')
                          : 'Indefinido'}
                      </strong>
                    </span>
                  </div>
                  <div className="flex gap-4 text-sm">
                    <span className="text-slate-500">
                      Valor:{' '}
                      <strong className="text-green-700">
                        {fmt(c.monthly_fee ?? c.value ?? 0)} / {c.billing_period || 'mensal'}
                      </strong>
                    </span>
                    <Badge
                      className={
                        c.status === 'ativo'
                          ? 'bg-green-100 text-green-800'
                          : c.status === 'suspenso'
                            ? 'bg-yellow-100 text-yellow-800'
                            : 'bg-red-100 text-red-800'
                      }
                    >
                      {c.status}
                    </Badge>
                  </div>
                </div>
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(c)}>
                  <Pencil className="w-4 h-4 text-slate-500" />
                </Button>
              </div>
            </div>
          ))}
          {showForm && (
            <form onSubmit={save} className="border border-slate-200 rounded-lg p-3 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Data de Início</Label>
                  <Input
                    type="date"
                    required
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Data de Fim</Label>
                  <Input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Valor Base (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    disabled={!canEditFinancial}
                    value={form.value || ''}
                    onChange={(e) => setForm({ ...form, value: Number(e.target.value) })}
                    placeholder="0,00"
                    title={
                      !canEditFinancial
                        ? 'Assistentes não têm permissão para editar valor de contrato'
                        : ''
                    }
                  />
                  {!canEditFinancial && (
                    <p className="text-[10px] text-amber-600 mt-0.5">
                      Edição de valor restrita a Gestor e Contador.
                    </p>
                  )}
                </div>
                <div>
                  <Label className="text-xs">Status</Label>
                  <Select
                    value={editContract ? form.status : 'rascunho'}
                    disabled={!editContract}
                    onValueChange={(v) => setForm({ ...form, status: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="rascunho">Rascunho</SelectItem>
                      <SelectItem value="ativo">Ativo</SelectItem>
                      <SelectItem value="inativo">Inativo</SelectItem>
                      <SelectItem value="suspenso">Suspenso</SelectItem>
                    </SelectContent>
                  </Select>
                  {!editContract && (
                    <p className="text-[10px] text-amber-600 mt-1">
                      Novo contrato inicia como rascunho.
                    </p>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <Button type="submit" className="flex-1 bg-teal-600 hover:bg-teal-700">
                  Salvar
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                  Cancelar
                </Button>
              </div>
            </form>
          )}
          {!showForm && (
            <Button onClick={openCreate} className="w-full bg-teal-600 hover:bg-teal-700">
              <Plus className="w-4 h-4 mr-1" /> Novo Contrato
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
