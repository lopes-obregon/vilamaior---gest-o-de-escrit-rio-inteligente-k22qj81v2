import React, { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import { formatBRDate } from '@/lib/date-utils'
import { calculateInvoiceLateFee } from '@/lib/late-fee'
import { asaasService } from '@/services/asaas'
import { interService } from '@/services/inter'
import { resolveEffectiveProvider } from '@/services/payment-providers'
import type { Invoice } from '@/services/invoices'
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  DollarSign,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  QrCode,
  RefreshCw,
  Building,
} from 'lucide-react'

interface AsaasPaymentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  invoice: Invoice | null
  onSuccess?: () => void
}

export function AsaasPaymentDialog({
  open,
  onOpenChange,
  invoice,
  onSuccess,
}: AsaasPaymentDialogProps) {
  const [selectedProvider, setSelectedProvider] = useState<'asaas' | 'inter'>('asaas')
  const [isAsaasConfigured, setIsAsaasConfigured] = useState(false)
  const [isInterConfigured, setIsInterConfigured] = useState(false)
  const [loadingConfig, setLoadingConfig] = useState(false)

  // Asaas Form State
  const [billingType, setBillingType] = useState<'BOLETO' | 'PIX' | 'CREDIT_CARD' | 'UNDEFINED'>(
    'BOLETO',
  )
  const [fineValueInput, setFineValueInput] = useState<string>('2')
  const [fineType, setFineType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE')
  const [interestValueInput, setInterestValueInput] = useState<string>('1')
  const [descriptionInput, setDescriptionInput] = useState('')

  // Loading & Feedback
  const [submitting, setSubmitting] = useState(false)
  const [checkingStatus, setCheckingStatus] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [copiedField, setCopiedField] = useState<string | null>(null)

  // Result state
  const [createdPayment, setCreatedPayment] = useState<any>(null)
  const [forceNewModal, setForceNewModal] = useState(false)

  // Carregar status das credenciais e definir provedor preferido
  useEffect(() => {
    if (open) {
      setLoadingConfig(true)
      interService
        .getConfig()
        .then((cfg) => {
          setIsAsaasConfigured(Boolean(cfg.is_asaas_configured))
          setIsInterConfigured(Boolean(cfg.is_inter_configured || cfg.configured))
          // Decisão centralizada: valor vazio/desconhecido/Inter => fallback Asaas
          // (Inter não suportado — resolveEffectiveProvider já redireciona).
          const defaultProv = resolveEffectiveProvider(cfg.default_payment_provider)

          // Se a fatura já tem cobrança gerada por um provedor específico, priorizar esse provedor
          if (invoice?.inter_nosso_numero) {
            setSelectedProvider('inter')
          } else if (invoice?.asaas_payment_id) {
            setSelectedProvider('asaas')
          } else if (cfg.is_asaas_configured) {
            setSelectedProvider('asaas')
          } else if (defaultProv === 'inter' && (cfg.is_inter_configured || cfg.configured)) {
            setSelectedProvider('inter')
          } else if (cfg.is_inter_configured || cfg.configured) {
            setSelectedProvider('inter')
          } else {
            setSelectedProvider('asaas')
          }
        })
        .catch(() => {
          setIsAsaasConfigured(true) // fallback seguro
        })
        .finally(() => {
          setLoadingConfig(false)
        })
    }
  }, [open, invoice])

  useEffect(() => {
    if (open && invoice) {
      setErrorMessage(null)
      setForceNewModal(false)

      if (invoice.inter_nosso_numero) {
        setCreatedPayment({
          provider: 'inter',
          id: invoice.inter_nosso_numero,
          nosso_numero: invoice.inter_nosso_numero,
          status: invoice.inter_status || 'EMABERTO',
          value: invoice.amount,
          identification_field: invoice.linha_digitavel,
          pix_payload: invoice.pix_copia_cola,
          bank_slip_url: invoice.link_pdf_boleto,
          billing_type: 'BOLETO_PIX',
        })
      } else if (invoice.asaas_payment_id) {
        setCreatedPayment({
          provider: 'asaas',
          id: invoice.asaas_payment_id,
          invoice_url: invoice.asaas_payment_url,
          status: invoice.asaas_payment_status || 'PENDING',
          billing_type: invoice.asaas_billing_type || 'BOLETO',
          value: invoice.amount,
          net_value: invoice.asaas_net_value,
          identification_field: invoice.linha_digitavel || invoice.asaas_identification_field,
          bank_slip_url: invoice.link_pdf_boleto || invoice.asaas_bank_slip_url,
          pix_payload: invoice.pix_copia_cola || invoice.asaas_pix_payload,
          pix_qr_code: invoice.asaas_pix_qr_code,
          late_fee_value: invoice.asaas_late_fee_value,
        })
      } else {
        setCreatedPayment(null)
      }

      // Sugerir multa padrão do contrato se houver
      const calc = calculateInvoiceLateFee(invoice, invoice.expand?.contract_id)
      if (calc.percent > 0) {
        setFineType('PERCENTAGE')
        setFineValueInput(String(calc.percent))
      } else {
        setFineValueInput('2')
      }
      setInterestValueInput('1')
      setDescriptionInput('')
    }
  }, [open, invoice])

  if (!invoice) return null

  const clientName = invoice.expand?.client_id?.name || 'Cliente'
  const clientCpfCnpj = invoice.expand?.client_id?.tax_id || ''
  const invoiceNumber = invoice.invoice_number || `#${invoice.id.slice(0, 8)}`

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

  const handleCopy = (text: string, fieldName: string) => {
    if (!text) return
    navigator.clipboard.writeText(text)
    setCopiedField(fieldName)
    toast.success('Copiado para a área de transferência!')
    setTimeout(() => {
      setCopiedField(null)
    }, 2500)
  }

  const handleCreatePayment = async () => {
    setErrorMessage(null)
    setSubmitting(true)

    const fineNum = fineValueInput.trim() ? Number(fineValueInput.replace(',', '.')) : null
    const interestNum = interestValueInput.trim()
      ? Number(interestValueInput.replace(',', '.'))
      : null

    try {
      if (selectedProvider === 'inter') {
        const res = await interService.createCharge({
          invoice_id: invoice.id,
          fine_value: fineNum && !isNaN(fineNum) && fineNum > 0 ? fineNum : null,
          fine_type: fineType,
          interest_value:
            interestNum && !isNaN(interestNum) && interestNum > 0 ? interestNum : null,
          description: descriptionInput.trim() || undefined,
        })

        setCreatedPayment({
          provider: 'inter',
          id: res.payment.nosso_numero,
          nosso_numero: res.payment.nosso_numero,
          codigo_solicitacao: res.payment.codigo_solicitacao,
          status: res.payment.status,
          value: res.payment.valor,
          due_date: res.payment.due_date,
          identification_field: res.payment.linha_digitavel,
          pix_payload: res.payment.pix_copia_cola,
          bank_slip_url: res.payment.link_pdf_boleto,
          billing_type: 'BOLETO_PIX',
          late_fee_value: res.payment.late_fee_value,
        })
        setForceNewModal(false)
        toast.success('Cobrança gerada com sucesso no Banco Inter (Boleto + Pix)!')
      } else {
        const res = await asaasService.createPayment({
          invoice_id: invoice.id,
          billing_type: billingType,
          fine_value: fineNum && !isNaN(fineNum) && fineNum > 0 ? fineNum : null,
          fine_type: fineType,
          interest_value:
            interestNum && !isNaN(interestNum) && interestNum > 0 ? interestNum : null,
          description: descriptionInput.trim() || undefined,
        })

        setCreatedPayment({
          provider: 'asaas',
          id: res.payment.id,
          ...res.payment,
        })
        setForceNewModal(false)
        toast.success('Cobrança gerada com sucesso no Asaas!')
      }

      if (onSuccess) onSuccess()
    } catch (err: any) {
      const msg = err?.message || 'Falha ao gerar cobrança no provedor selecionado.'
      setErrorMessage(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const handleCheckStatus = async () => {
    setCheckingStatus(true)
    setErrorMessage(null)
    try {
      const provider = createdPayment?.provider || (invoice.inter_nosso_numero ? 'inter' : 'asaas')

      if (provider === 'inter') {
        const res = await interService.checkChargeStatus({
          invoice_id: invoice.id,
          nosso_numero: createdPayment?.nosso_numero || invoice.inter_nosso_numero,
        })

        setCreatedPayment((prev: any) => ({
          ...prev,
          status: res.payment.status,
          identification_field: res.payment.linha_digitavel || prev?.identification_field,
          pix_payload: res.payment.pix_copia_cola || prev?.pix_payload,
        }))

        toast.success(res.message || 'Status atualizado no Banco Inter!')
      } else {
        const paymentId = createdPayment?.id || invoice.asaas_payment_id
        const res = await asaasService.checkPaymentStatus({
          invoice_id: invoice.id,
          payment_id: paymentId,
        })

        setCreatedPayment((prev: any) => ({
          ...prev,
          status: res.payment.status,
          net_value: res.payment.net_value,
          invoice_url: res.payment.invoice_url || prev?.invoice_url,
          bank_slip_url: res.payment.bank_slip_url || prev?.bank_slip_url,
        }))

        toast.success(res.message || 'Status atualizado no Asaas!')
      }

      if (onSuccess) onSuccess()
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erro ao consultar status.')
    } finally {
      setCheckingStatus(false)
    }
  }

  // Identificar se a cobrança existente deve ser mostrada primeiro
  const hasExistingPayment =
    Boolean(invoice.asaas_payment_id || invoice.inter_nosso_numero) && !forceNewModal

  const currentPayment =
    createdPayment ||
    (invoice.inter_nosso_numero
      ? {
          provider: 'inter',
          id: invoice.inter_nosso_numero,
          nosso_numero: invoice.inter_nosso_numero,
          status: invoice.inter_status || 'EMABERTO',
          billing_type: 'BOLETO_PIX',
          value: invoice.amount,
          identification_field: invoice.linha_digitavel,
          bank_slip_url: invoice.link_pdf_boleto,
          pix_payload: invoice.pix_copia_cola,
          late_fee_value: invoice.asaas_late_fee_value,
        }
      : invoice.asaas_payment_id
        ? {
            provider: 'asaas',
            id: invoice.asaas_payment_id,
            invoice_url: invoice.asaas_payment_url || invoice.link_pagamento,
            status: invoice.asaas_payment_status || 'PENDING',
            billing_type: invoice.asaas_billing_type || 'BOLETO',
            value: invoice.amount,
            net_value: invoice.asaas_net_value,
            identification_field: invoice.linha_digitavel || invoice.asaas_identification_field,
            bank_slip_url: invoice.link_pdf_boleto || invoice.asaas_bank_slip_url,
            pix_payload: invoice.pix_copia_cola || invoice.asaas_pix_payload,
            pix_qr_code: invoice.asaas_pix_qr_code,
            late_fee_value: invoice.asaas_late_fee_value,
          }
        : null)

  const isPix =
    currentPayment?.billing_type === 'PIX' ||
    currentPayment?.billing_type === 'BOLETO_PIX' ||
    Boolean(currentPayment?.pix_payload)
  const isBoleto =
    currentPayment?.billing_type === 'BOLETO' ||
    currentPayment?.billing_type === 'BOLETO_PIX' ||
    Boolean(currentPayment?.identification_field)

  const statusLabel = (st?: string) => {
    switch (st?.toUpperCase()) {
      case 'RECEIVED':
      case 'CONFIRMED':
      case 'RECEIVED_IN_CASH':
      case 'PAGO':
      case 'RECEBIDO':
      case 'LIQUIDADO':
        return {
          label: 'Pago / Confirmado',
          cls: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        }
      case 'PENDING':
      case 'EMABERTO':
      case 'A_RECEBER':
        return {
          label: 'Aguardando Pagamento',
          cls: 'bg-amber-100 text-amber-800 border-amber-300',
        }
      case 'OVERDUE':
      case 'VENCIDO':
      case 'EXPIRADO':
        return { label: 'Vencida / Em Atraso', cls: 'bg-rose-100 text-rose-800 border-rose-300' }
      case 'REFUNDED':
      case 'CANCELADO':
      case 'BAIXADO':
        return {
          label: 'Cancelado / Estornado',
          cls: 'bg-slate-100 text-slate-800 border-slate-300',
        }
      default:
        return { label: st || 'Pendente', cls: 'bg-blue-100 text-blue-800 border-blue-300' }
    }
  }

  const providerTitle =
    currentPayment?.provider === 'inter' ? 'Banco Inter (Boleto/Pix)' : 'Asaas (Pagamentos)'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-white ${
                selectedProvider === 'inter' ? 'bg-orange-600' : 'bg-teal-700'
              }`}
            >
              $
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-900">
                Gerar / Visualizar Cobrança — {invoiceNumber}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Cliente: {clientName} {clientCpfCnpj ? `(${clientCpfCnpj})` : ''}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Alerta de erro com tratamento amigável */}
        {errorMessage && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2.5 text-xs text-rose-900 animate-fade-in">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-1">
              <p className="font-semibold">Atenção na integração de pagamentos:</p>
              <p className="leading-relaxed whitespace-pre-wrap">{errorMessage}</p>
              <div className="pt-1">
                <a
                  href={`/integracoes?tab=${selectedProvider}`}
                  className="font-bold underline text-rose-800 hover:text-rose-950 inline-flex items-center gap-1"
                >
                  Ir para Integrações → {selectedProvider === 'inter' ? 'Banco Inter' : 'Asaas'}{' '}
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>
        )}

        {/* MODO 1: Exibir Cobrança Já Existente / Recém Criada */}
        {currentPayment && !forceNewModal ? (
          <div className="space-y-4">
            {/* Cabeçalho do status da cobrança */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <Badge
                      className={`text-[10px] uppercase font-bold text-white ${
                        currentPayment.provider === 'inter' ? 'bg-orange-600' : 'bg-teal-700'
                      }`}
                    >
                      {providerTitle}
                    </Badge>
                  </div>
                  <span className="text-xs text-slate-500 block">
                    {currentPayment.provider === 'inter' ? 'Nosso Número:' : 'ID Asaas:'}
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-800">
                    {currentPayment.id}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className={`text-xs font-semibold px-2.5 py-0.5 ${statusLabel(currentPayment.status).cls}`}
                  >
                    {statusLabel(currentPayment.status).label}
                  </Badge>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs px-2"
                    onClick={handleCheckStatus}
                    disabled={checkingStatus}
                    title="Consultar status em tempo real no banco/provedor"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 mr-1 text-slate-600 ${checkingStatus ? 'animate-spin' : ''}`}
                    />
                    Atualizar
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500 block">Valor:</span>
                  <strong className="text-slate-800 text-sm">
                    {formatCurrency(currentPayment.value || invoice.amount)}
                  </strong>
                </div>
                {typeof currentPayment.net_value === 'number' && (
                  <div>
                    <span className="text-slate-500 block">Valor Líquido:</span>
                    <strong className="text-emerald-700 text-sm">
                      {formatCurrency(currentPayment.net_value)}
                    </strong>
                  </div>
                )}
                <div>
                  <span className="text-slate-500 block">Forma:</span>
                  <span className="font-medium text-slate-700">
                    {currentPayment.provider === 'inter'
                      ? 'Bolepix (Boleto + Pix)'
                      : currentPayment.billing_type || 'Boleto/Pix'}
                  </span>
                </div>
              </div>

              {currentPayment.late_fee_value && (
                <div className="text-xs bg-amber-50 p-2 rounded border border-amber-200 text-amber-900">
                  Multa por atraso configurada: <strong>{currentPayment.late_fee_value}%</strong>
                </div>
              )}
            </div>

            {/* Ações principais (Link / PDF) */}
            <div className="flex flex-wrap gap-2">
              {currentPayment.invoice_url && (
                <Button
                  asChild
                  className="bg-teal-600 hover:bg-teal-700 text-white flex-1"
                  size="sm"
                >
                  <a href={currentPayment.invoice_url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="w-4 h-4 mr-1.5" />
                    Abrir Fatura Online
                  </a>
                </Button>
              )}

              {currentPayment.bank_slip_url && (
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="border-slate-300 text-slate-700 hover:bg-slate-50 flex-1"
                >
                  <a href={currentPayment.bank_slip_url} target="_blank" rel="noopener noreferrer">
                    <Download className="w-4 h-4 mr-1.5" />
                    Baixar Boleto PDF
                  </a>
                </Button>
              )}

              {currentPayment.invoice_url && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopy(currentPayment.invoice_url, 'url')}
                  className="px-2.5"
                  title="Copiar Link de Pagamento"
                >
                  {copiedField === 'url' ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4 text-slate-600" />
                  )}
                </Button>
              )}
            </div>

            {/* Abas para Pix e Linha Digitável */}
            <Tabs defaultValue={isPix ? 'pix' : isBoleto ? 'boleto' : 'link'} className="w-full">
              <TabsList className="grid grid-cols-3 w-full">
                <TabsTrigger value="pix" className="text-xs flex items-center gap-1">
                  <QrCode className="w-3.5 h-3.5" /> Pix Copia e Cola
                </TabsTrigger>
                <TabsTrigger value="boleto" className="text-xs flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" /> Linha Digitável
                </TabsTrigger>
                <TabsTrigger value="link" className="text-xs flex items-center gap-1">
                  <ExternalLink className="w-3.5 h-3.5" /> Link / Detalhes
                </TabsTrigger>
              </TabsList>

              {/* ABA PIX */}
              <TabsContent value="pix" className="space-y-3 pt-2">
                {currentPayment.pix_qr_code && (
                  <div className="flex flex-col items-center justify-center p-3 bg-white border border-slate-200 rounded-lg">
                    <img
                      src={`data:image/png;base64,${currentPayment.pix_qr_code}`}
                      alt="QR Code Pix"
                      className="w-48 h-48 object-contain"
                    />
                    <span className="text-[11px] text-slate-400 mt-1">
                      Aponte a câmera do aplicativo do seu banco
                    </span>
                  </div>
                )}

                {currentPayment.pix_payload ? (
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-600">Código Pix Copia e Cola:</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        readOnly
                        value={currentPayment.pix_payload}
                        className="text-xs font-mono bg-slate-50 select-all"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleCopy(currentPayment.pix_payload, 'pix')}
                        className="shrink-0"
                      >
                        {copiedField === 'pix' ? (
                          <>
                            <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 mr-1 text-slate-600" /> Copiar Pix
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 bg-slate-50 p-3 rounded text-center">
                    Código Pix Copia e Cola não gerado ou aguardando processamento bancário.
                  </div>
                )}
              </TabsContent>

              {/* ABA BOLETO */}
              <TabsContent value="boleto" className="space-y-3 pt-2">
                {currentPayment.identification_field ? (
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-600">Linha Digitável do Boleto:</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        readOnly
                        value={currentPayment.identification_field}
                        className="text-xs font-mono bg-slate-50 select-all"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleCopy(currentPayment.identification_field, 'linha')}
                        className="shrink-0"
                      >
                        {copiedField === 'linha' ? (
                          <>
                            <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 mr-1 text-slate-600" /> Copiar
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 bg-slate-50 p-3 rounded text-center">
                    Linha digitável indisponível de imediato.
                  </div>
                )}
              </TabsContent>

              {/* ABA LINK */}
              <TabsContent value="link" className="space-y-3 pt-2">
                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-600">URL pública de pagamento ou PDF:</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={currentPayment.invoice_url || currentPayment.bank_slip_url || ''}
                      className="text-xs font-mono bg-slate-50 select-all"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        handleCopy(
                          currentPayment.invoice_url || currentPayment.bank_slip_url || '',
                          'url2',
                        )
                      }
                      className="shrink-0"
                    >
                      {copiedField === 'url2' ? (
                        <>
                          <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 mr-1 text-slate-600" /> Copiar Link
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </TabsContent>
            </Tabs>

            {/* Opção de gerar nova cobrança */}
            <div className="pt-3 border-t border-slate-200 flex justify-between items-center text-xs">
              <span className="text-slate-400">Deseja emitir uma nova cobrança substituta?</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setForceNewModal(true)}
                className="text-teal-700 hover:text-teal-900 text-xs"
              >
                Gerar Outra Cobrança
              </Button>
            </div>
          </div>
        ) : (
          /* MODO 2: Formulário para Gerar Nova Cobrança */
          <div className="space-y-4">
            {/* Seletor de Provedor de Pagamento (Banco Inter vs Asaas) */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <Label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                <span>Escolha o Provedor de Pagamento:</span>
                <span className="text-[10px] text-slate-400 font-normal">
                  Configure em Integrações
                </span>
              </Label>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedProvider('asaas')}
                  className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between ${
                    selectedProvider === 'asaas'
                      ? 'border-teal-600 bg-teal-50/50 ring-2 ring-teal-500/20'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="font-bold text-xs text-slate-900">Asaas</span>
                    <Badge
                      variant="outline"
                      className={`text-[9px] ${
                        isAsaasConfigured
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {isAsaasConfigured ? 'Pronto' : 'Pendente'}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Boleto, Pix e Link de Cartão de Crédito
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedProvider('inter')}
                  className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between ${
                    selectedProvider === 'inter'
                      ? 'border-orange-600 bg-orange-50/50 ring-2 ring-orange-500/20'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="font-bold text-xs text-slate-900">Banco Inter</span>
                    <Badge
                      variant="outline"
                      className={`text-[9px] ${
                        isInterConfigured
                          ? 'bg-orange-50 text-orange-700 border-orange-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {isInterConfigured ? 'Pronto' : 'Pendente'}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Bolepix direto na conta PJ via mTLS
                  </p>
                </button>
              </div>

              {!isAsaasConfigured && !isInterConfigured && (
                <div className="p-2.5 bg-amber-50 rounded border border-amber-200 text-amber-900 text-xs">
                  ⚠️ Nenhum provedor de pagamento está com credenciais ativas. Acesse{' '}
                  <a href="/integracoes" className="font-bold underline">
                    Integrações
                  </a>{' '}
                  para cadastrar.
                </div>
              )}
            </div>

            {/* Aviso se já existia cobrança anterior */}
            {(invoice.asaas_payment_id || invoice.inter_nosso_numero) && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <strong>Atenção:</strong> Esta fatura já possui uma cobrança registrada (
                  <code>{invoice.inter_nosso_numero || invoice.asaas_payment_id}</code>). Gerar
                  outra cobrança emitirá um novo título bancário.
                  <button
                    type="button"
                    onClick={() => setForceNewModal(false)}
                    className="ml-2 font-bold underline hover:text-amber-950"
                  >
                    Voltar para cobrança atual
                  </button>
                </div>
              </div>
            )}

            {/* Resumo da Fatura */}
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Valor da Fatura:</span>
                <strong className="text-slate-800 text-sm">{formatCurrency(invoice.amount)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Data de Vencimento:</span>
                <span className="font-semibold text-slate-800">
                  {formatBRDate(invoice.due_date)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cliente Sincronizado:</span>
                <span className="font-medium text-slate-800">
                  {invoice.expand?.client_id?.name || 'Cliente'}
                </span>
              </div>
            </div>

            {/* Configurações específicas de Asaas caso selecionado */}
            {selectedProvider === 'asaas' && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Forma de Pagamento no Asaas
                </Label>
                <Select value={billingType} onValueChange={(val: any) => setBillingType(val)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Selecione a forma" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BOLETO">Boleto Bancário (com código de barras)</SelectItem>
                    <SelectItem value="PIX">Pix (QR Code Dinâmico e Copia e Cola)</SelectItem>
                    <SelectItem value="CREDIT_CARD">
                      Cartão de Crédito (Link de Checkout)
                    </SelectItem>
                    <SelectItem value="UNDEFINED">
                      Fatura Completa (Cliente escolhe Boleto, Pix ou Cartão)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Campo: Multa de Atraso e Juros */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Condições por Atraso no Pagamento (Multa e Juros)
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600">
                    Multa por atraso ({fineType === 'PERCENTAGE' ? '%' : 'R$'}):
                  </Label>
                  <div className="flex gap-1.5">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Ex: 2.0"
                      value={fineValueInput}
                      onChange={(e) => setFineValueInput(e.target.value)}
                      className="h-8 text-xs"
                    />
                    <Select
                      value={fineType}
                      onValueChange={(v: 'PERCENTAGE' | 'FIXED') => setFineType(v)}
                    >
                      <SelectTrigger className="h-8 w-24 text-[11px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PERCENTAGE">% Perc.</SelectItem>
                        <SelectItem value="FIXED">R$ Fixo</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <span className="text-[10px] text-slate-400">
                    Aplicada após a data de vencimento.
                  </span>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600">Juros de mora (% ao mês):</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex: 1.0"
                    value={interestValueInput}
                    onChange={(e) => setInterestValueInput(e.target.value)}
                    className="h-8 text-xs"
                  />
                  <span className="text-[10px] text-slate-400">
                    Calculado proporcionalmente aos dias de atraso.
                  </span>
                </div>
              </div>
            </div>

            {/* Descrição Personalizada */}
            <div className="space-y-1">
              <Label className="text-xs text-slate-600">Descrição na cobrança (opcional):</Label>
              <Input
                placeholder={`Fatura ${invoiceNumber} — Honorários Contábeis`}
                value={descriptionInput}
                onChange={(e) => setDescriptionInput(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            {/* Botões do Rodapé */}
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
              >
                Fechar
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleCreatePayment}
                disabled={
                  submitting ||
                  (selectedProvider === 'asaas' && !isAsaasConfigured) ||
                  (selectedProvider === 'inter' && !isInterConfigured)
                }
                className={
                  selectedProvider === 'inter'
                    ? 'bg-orange-600 hover:bg-orange-700 text-white'
                    : 'bg-teal-600 hover:bg-teal-700 text-white'
                }
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                    Gerando Cobrança no {selectedProvider === 'inter' ? 'Banco Inter' : 'Asaas'}...
                  </>
                ) : (
                  <>
                    <DollarSign className="w-4 h-4 mr-1" />
                    Gerar Cobrança ({selectedProvider === 'inter' ? 'Banco Inter' : 'Asaas'})
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
export default AsaasPaymentDialog
