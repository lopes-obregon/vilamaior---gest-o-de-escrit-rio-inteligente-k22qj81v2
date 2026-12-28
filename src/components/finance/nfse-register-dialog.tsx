import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import {
  FileCheck2,
  FileX2,
  Info,
  Loader2,
  Calendar,
  Hash,
  DollarSign,
  AlertCircle,
  ExternalLink,
} from 'lucide-react'
import { toast } from 'sonner'
import type { Invoice } from '@/services/invoices'
import {
  registerInvoiceNfse,
  clearInvoiceNfse,
  validateNfseData,
  type NfseFormData,
  type NfseStatus,
} from '@/services/nfse'
import { formatBRDate, toISODate } from '@/lib/date-utils'
import { EstimativaTributariaBloco } from '@/components/finance/estimativa-tributaria-bloco'

interface NfseRegisterDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  invoice: Invoice | null
  onSaved: () => void
}

export function NfseRegisterDialog({
  open,
  onOpenChange,
  invoice,
  onSaved,
}: NfseRegisterDialogProps) {
  const [numero, setNumero] = useState('')
  const [serie, setSerie] = useState('')
  const [dataEmissao, setDataEmissao] = useState('')
  const [status, setStatus] = useState<NfseStatus>('emitida')
  const [valor, setValor] = useState<string>('')
  const [observacoes, setObservacoes] = useState('')
  const [loading, setLoading] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  // Bloqueio suave da divergência de valor (NFS-e > fatura): 1º clique avisa,
  // 2º clique registra — o usuário decide conscientemente.
  const [divergenciaConfirmada, setDivergenciaConfirmada] = useState(false)

  const isEditing = Boolean(invoice?.nfse_numero)
  const todayIso = new Date().toISOString().slice(0, 10)

  // Divergência de valores (NFS-e > fatura) — calculada no escopo do componente
  // para alimentar tanto o aviso na tela quanto o bloqueio suave do submit.
  const invoiceAmount = Number(invoice?.amount) || 0
  const parsedValorLive = valor ? parseFloat(valor.replace(',', '.')) : invoiceAmount
  const nfseValue = Number.isFinite(parsedValorLive) ? parsedValorLive : 0
  const divergenciaValor = nfseValue > invoiceAmount && invoiceAmount > 0

  // Preencher formulário ao abrir ou alterar fatura
  useEffect(() => {
    if (invoice && open) {
      setNumero(invoice.nfse_numero || '')
      setSerie(invoice.nfse_serie || '')

      const defaultDate = invoice.nfse_data_emissao
        ? toISODate(invoice.nfse_data_emissao) || todayIso
        : todayIso
      setDataEmissao(defaultDate)

      const defaultStatus: NfseStatus =
        invoice.nfse_status === 'cancelada' ? 'cancelada' : 'emitida'
      setStatus(defaultStatus)

      const initialValue =
        invoice.nfse_valor !== undefined && invoice.nfse_valor !== null && invoice.nfse_valor > 0
          ? String(invoice.nfse_valor)
          : String(invoice.amount || 0)
      setValor(initialValue)

      setObservacoes(invoice.nfse_observacoes || '')
      setFieldErrors({})
      setDivergenciaConfirmada(false)
    }
  }, [invoice, open, todayIso])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!invoice) return

    const parsedValor = valor ? parseFloat(valor.replace(',', '.')) : invoice.amount

    // P10 fechamento: bloqueio SUAVE de divergência de valores — NFS-e maior
    // que a fatura vinculada. O aviso aparece na tela (e no toast); o usuário
    // pode prosseguir clicando novamente, mas fica registrado que validou.
    // (invoiceAmount/nfseValue/divergenciaValor calculados no escopo do componente.)

    const formData: NfseFormData = {
      nfse_numero: numero.trim(),
      nfse_serie: serie.trim(),
      nfse_data_emissao: dataEmissao,
      nfse_status: status,
      nfse_valor: isNaN(parsedValor) ? 0 : parsedValor,
      nfse_observacoes: observacoes.trim(),
    }

    // Validação
    const validation = validateNfseData(formData)
    if (!validation.isValid) {
      setFieldErrors(validation.errors)
      const first = Object.values(validation.errors)[0]
      toast.error(first || 'Corrija os campos obrigatórios.')
      return
    }

    if (divergenciaValor && !divergenciaConfirmada) {
      setDivergenciaConfirmada(true)
      toast.error(
        `Divergência: valor da NFS-e (R$ ${nfseValue.toFixed(2)}) é maior que o da fatura (R$ ${invoiceAmount.toFixed(2)}). Revise os valores ou clique em "${isEditing ? 'Salvar Alterações' : 'Registrar NFS-e'}" novamente para registrar mesmo assim.`,
      )
      return
    }

    setLoading(true)
    try {
      await registerInvoiceNfse(invoice.id, formData, invoice)
      toast.success(
        isEditing
          ? 'Registro de NFS-e atualizado com sucesso!'
          : 'NFS-e registrada com sucesso na fatura!',
      )
      onOpenChange(false)
      onSaved()
    } catch (err: any) {
      console.error('Erro ao salvar NFS-e:', err)
      toast.error(err.message || 'Falha ao registrar NFS-e.')
    } finally {
      setLoading(false)
    }
  }

  const handleClear = async () => {
    if (!invoice) return
    if (!window.confirm('Deseja realmente remover o registro da NFS-e desta fatura?')) {
      return
    }

    setClearing(true)
    try {
      await clearInvoiceNfse(invoice.id, invoice)
      toast.success('Vínculo de NFS-e removido da fatura.')
      onOpenChange(false)
      onSaved()
    } catch (err: any) {
      console.error('Erro ao remover vínculo de NFS-e:', err)
      toast.error(err.message || 'Falha ao remover vínculo.')
    } finally {
      setClearing(false)
    }
  }

  const clientName =
    invoice?.expand?.client_id?.name || invoice?.expand?.group_id?.name || 'Cliente Geral'
  const invNumber = invoice?.invoice_number || (invoice?.id ? `#${invoice.id.slice(0, 8)}` : '—')
  const formattedInvoiceAmount = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(invoice?.amount || 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-teal-100 text-teal-800 flex items-center justify-center font-bold">
              <FileCheck2 className="w-5 h-5 text-teal-700" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-800">
                {isEditing ? 'Visualizar / Editar Registro de NFS-e' : 'Registrar NFS-e da Fatura'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Fatura <span className="font-mono font-semibold text-slate-700">{invNumber}</span> •{' '}
                {clientName}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Banner explicativo sobre emissão externa manual */}
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 flex items-start gap-2">
          <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-950">
              Emissão Externa (Prefeitura / Portal Fiscal)
            </p>
            <p className="text-amber-800 leading-relaxed">
              O escritório realiza a emissão da NFS-e diretamente no portal municipal ou sistema
              emissor. Este formulário vincula e audita o número da nota emitida à fatura para
              controle contábil.
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Número da NFS-e */}
            <div className="space-y-1.5">
              <Label
                htmlFor="nfse-numero"
                className="text-xs font-semibold text-slate-700 flex items-center gap-1"
              >
                <Hash className="w-3.5 h-3.5 text-slate-500" />
                Número da NFS-e <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="nfse-numero"
                placeholder="Ex: 202600123"
                value={numero}
                onChange={(e) => {
                  setNumero(e.target.value)
                  if (fieldErrors.nfse_numero) {
                    setFieldErrors((prev) => ({ ...prev, nfse_numero: '' }))
                  }
                }}
                className={`text-xs h-9 font-mono ${fieldErrors.nfse_numero ? 'border-rose-400 bg-rose-50/40' : ''}`}
                autoFocus
              />
              {fieldErrors.nfse_numero && (
                <p className="text-[11px] text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {fieldErrors.nfse_numero}
                </p>
              )}
            </div>

            {/* Série da NFS-e */}
            <div className="space-y-1.5">
              <Label htmlFor="nfse-serie" className="text-xs font-semibold text-slate-700">
                Série (opcional)
              </Label>
              <Input
                id="nfse-serie"
                placeholder="Ex: 1, E, UNICA"
                value={serie}
                onChange={(e) => setSerie(e.target.value)}
                className="text-xs h-9 uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Data de Emissão */}
            <div className="space-y-1.5">
              <Label
                htmlFor="nfse-data"
                className="text-xs font-semibold text-slate-700 flex items-center gap-1"
              >
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                Data de Emissão <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="nfse-data"
                type="date"
                value={dataEmissao}
                onChange={(e) => {
                  setDataEmissao(e.target.value)
                  if (fieldErrors.nfse_data_emissao) {
                    setFieldErrors((prev) => ({ ...prev, nfse_data_emissao: '' }))
                  }
                }}
                className={`text-xs h-9 ${fieldErrors.nfse_data_emissao ? 'border-rose-400 bg-rose-50/40' : ''}`}
              />
              {fieldErrors.nfse_data_emissao && (
                <p className="text-[11px] text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {fieldErrors.nfse_data_emissao}
                </p>
              )}
            </div>

            {/* Status da NFS-e */}
            <div className="space-y-1.5">
              <Label htmlFor="nfse-status" className="text-xs font-semibold text-slate-700">
                Status da NFS-e <span className="text-rose-500">*</span>
              </Label>
              <Select value={status} onValueChange={(val: NfseStatus) => setStatus(val)}>
                <SelectTrigger id="nfse-status" className="text-xs h-9">
                  <SelectValue placeholder="Selecione o status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="emitida">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Emitida
                    </span>
                  </SelectItem>
                  <SelectItem value="cancelada">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-rose-500" />
                      Cancelada
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Valor da NFS-e */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <Label
                htmlFor="nfse-valor"
                className="text-xs font-semibold text-slate-700 flex items-center gap-1"
              >
                <DollarSign className="w-3.5 h-3.5 text-slate-500" />
                Valor da NFS-e (R$) <span className="text-rose-500">*</span>
              </Label>
              <span className="text-[11px] text-slate-500">
                Valor original da fatura: <strong>{formattedInvoiceAmount}</strong>
              </span>
            </div>
            <Input
              id="nfse-valor"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0,00"
              value={valor}
              onChange={(e) => {
                setValor(e.target.value)
                // Novo valor digitado: a decisão de registrar com divergência
                // precisa ser tomada de novo (o aviso volta a barrar).
                setDivergenciaConfirmada(false)
                if (fieldErrors.nfse_valor) {
                  setFieldErrors((prev) => ({ ...prev, nfse_valor: '' }))
                }
              }}
              className={`text-xs h-9 font-semibold ${fieldErrors.nfse_valor ? 'border-rose-400 bg-rose-50/40' : ''}`}
            />
            {fieldErrors.nfse_valor ? (
              <p className="text-[11px] text-rose-600 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> {fieldErrors.nfse_valor}
              </p>
            ) : divergenciaValor ? (
              <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span className="leading-relaxed">
                  <strong>Divergência de valores:</strong> o valor da NFS-e informado é maior que o
                  valor da fatura vinculada ({formattedInvoiceAmount}). Confira retenções e
                  deduções. Você pode registrar mesmo assim clicando novamente em "
                  {isEditing ? 'Salvar Alterações' : 'Registrar NFS-e'}".
                </span>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">
                Preenchido por padrão com o valor da fatura. Pode ser ajustado caso a nota tenha
                retenções ou deduções.
              </p>
            )}
          </div>

          {/* Estimativa tributária (Reforma Tributária — CBS/IBS/IS) */}
          {invoice && open && (
            <EstimativaTributariaBloco valor={valor || String(invoice.amount || 0)} />
          )}

          {/* Observações */}
          <div className="space-y-1.5">
            <Label htmlFor="nfse-obs" className="text-xs font-semibold text-slate-700">
              Observações / Informações Adicionais (opcional)
            </Label>
            <Textarea
              id="nfse-obs"
              placeholder="Ex: Código de verificação da prefeitura, link para consulta, retenções de ISS/PIS/COFINS, etc."
              rows={2}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              className="text-xs resize-none"
            />
          </div>

          {/* Rodapé com metadados de quem e quando registrou */}
          {isEditing && invoice?.nfse_registrado_em && (
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200 text-[11px] text-slate-500 space-y-0.5">
              <div>
                Registrado em: <strong>{formatBRDate(invoice.nfse_registrado_em)}</strong>
              </div>
              {invoice.nfse_registrado_por && (
                <div>
                  Registrado por: <strong>{invoice.nfse_registrado_por}</strong>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-between items-center gap-2 pt-2 border-t border-slate-100">
            {isEditing ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClear}
                disabled={loading || clearing}
                className="text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 h-8 px-2"
              >
                {clearing ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                ) : (
                  <FileX2 className="w-3.5 h-3.5 mr-1" />
                )}
                Desvincular NFS-e
              </Button>
            ) : (
              <div />
            )}

            <div className="flex gap-2 w-full sm:w-auto justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={loading || clearing}
                className="text-xs h-8"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={loading || clearing}
                className="bg-teal-700 hover:bg-teal-800 text-white text-xs h-8 px-4 font-semibold"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Salvando...
                  </>
                ) : isEditing ? (
                  'Salvar Alterações'
                ) : (
                  'Registrar NFS-e'
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
