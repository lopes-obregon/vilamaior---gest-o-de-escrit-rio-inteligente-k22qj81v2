import React, { useState, useEffect, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Send,
  MessageSquare,
  Mail,
  Loader2,
  ExternalLink,
  History,
  CheckCircle2,
  Clock,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react'
import { toast } from 'sonner'
import { asaasService } from '@/services/asaas'
import { formatBRDate, formatBRDateTime } from '@/lib/date-utils'
import { buildWhatsAppUrl } from '@/lib/whatsapp'
import type { Invoice } from '@/services/invoices'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  invoice: Invoice | null
  onSent?: () => void
}

export function SendInvoiceDialog({ open, onOpenChange, invoice, onSent }: Props) {
  const [channel, setChannel] = useState<'whatsapp' | 'email'>('whatsapp')
  const [recipientPhone, setRecipientPhone] = useState('')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [customMessage, setCustomMessage] = useState('')
  const [isEditingMessage, setIsEditingMessage] = useState(false)
  const [sending, setSending] = useState(false)
  const [activeTab, setActiveTab] = useState<'send' | 'history'>('send')
  const [copiedLink, setCopiedLink] = useState(false)

  const client = invoice?.expand?.client_id
  const clientName = client?.name || 'Cliente'
  const invoiceNumber =
    invoice?.invoice_number || (invoice?.id ? `#${invoice.id.slice(0, 8)}` : '—')
  const amountVal = invoice?.amount || 0
  const fmtAmount = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    amountVal,
  )
  const fmtDueDate = invoice?.due_date ? formatBRDate(invoice.due_date) : '-'
  const billingType = (invoice?.asaas_billing_type || 'BOLETO').toUpperCase()
  const lateFeeVal = invoice?.asaas_late_fee_value || 0
  const paymentUrl = invoice?.asaas_payment_url || ''
  const bankSlipUrl = invoice?.asaas_bank_slip_url || ''
  const identificationField = invoice?.asaas_identification_field || ''
  const pixPayload = invoice?.asaas_pix_payload || ''

  // Montar mensagem pré-formatada em português
  const defaultMessage = useMemo(() => {
    if (!invoice) return ''
    const lines: string[] = []
    lines.push(`Olá, *${clientName}*! Tudo bem?`)
    lines.push(
      `Segue a cobrança da fatura *${invoiceNumber}* no valor de *${fmtAmount}*, com vencimento em *${fmtDueDate}*.`,
    )
    lines.push('')

    if (lateFeeVal > 0) {
      lines.push(
        `⚠️ *Atenção:* Em caso de atraso após o vencimento, incidirá multa de ${lateFeeVal}%.`,
      )
      lines.push('')
    }

    if (billingType === 'PIX' && pixPayload) {
      lines.push(`🔑 *Pagamento via PIX (Copia e Cola):*`)
      lines.push(pixPayload)
      lines.push('')
    } else if (billingType === 'BOLETO') {
      if (identificationField) {
        lines.push(`📄 *Linha Digitável do Boleto:*`)
        lines.push(identificationField)
        lines.push('')
      }
      if (bankSlipUrl) {
        lines.push(`📥 *Baixar Boleto em PDF:* ${bankSlipUrl}`)
        lines.push('')
      }
    }

    if (paymentUrl) {
      lines.push(`💳 *Link Direto de Pagamento (Asaas):*`)
      lines.push(paymentUrl)
      lines.push('')
    }

    lines.push(`Atenciosamente,`)
    lines.push(`*Ô Vila! Contabilidade e Gestão*`)
    return lines.join('\n')
  }, [
    invoice,
    clientName,
    invoiceNumber,
    fmtAmount,
    fmtDueDate,
    lateFeeVal,
    billingType,
    pixPayload,
    identificationField,
    bankSlipUrl,
    paymentUrl,
  ])

  // Preencher destinatários ao abrir
  useEffect(() => {
    if (open && invoice) {
      setActiveTab('send')
      setIsEditingMessage(false)
      const phone = client?.phone || ''
      setRecipientPhone(phone)

      const email = client?.email || ''
      if (email && !email.includes('@placeholder.com')) {
        setRecipientEmail(email)
      } else {
        setRecipientEmail('')
      }

      // Se tiver whatsapp, priorizar whatsapp; senão tentar email
      if (phone) {
        setChannel('whatsapp')
      } else if (email && !email.includes('@placeholder.com')) {
        setChannel('email')
      } else {
        setChannel('whatsapp')
      }

      setCustomMessage(defaultMessage)
    }
  }, [open, invoice, client, defaultMessage])

  if (!invoice) return null

  // Histórico de envios parseado defensivamente
  const sendHistory: Array<{
    id: string
    channel: string
    destination: string
    status: string
    sent_at: string
    sent_by_name?: string
    error?: string | null
  }> = (() => {
    const raw = invoice.asaas_send_history
    if (!raw) return []
    if (Array.isArray(raw)) return raw
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw)
        return Array.isArray(parsed) ? parsed : []
      } catch {
        return []
      }
    }
    return []
  })()

  const hasHistory = sendHistory.length > 0

  const handleSend = async () => {
    if (channel === 'whatsapp') {
      const clean = recipientPhone.replace(/\D/g, '')
      if (!clean) {
        toast.error('Informe o número de telefone de destino para o WhatsApp.')
        return
      }
    }

    if (channel === 'email') {
      if (
        !recipientEmail ||
        !recipientEmail.includes('@') ||
        recipientEmail.includes('@placeholder.com')
      ) {
        toast.error('Informe um e-mail válido para o envio.')
        return
      }
    }

    setSending(true)
    try {
      const res = await asaasService.sendBilling({
        invoice_id: invoice.id,
        channel: channel,
        recipient_phone: recipientPhone,
        recipient_email: recipientEmail,
        custom_message: customMessage !== defaultMessage ? customMessage : undefined,
      })

      if (res.success) {
        toast.success(res.message || 'Cobrança enviada com sucesso!')
        if (onSent) onSent()
        onOpenChange(false)
      } else {
        toast.error(res.message || 'Falha ao enviar cobrança.')
      }
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao processar envio de cobrança.')
    } finally {
      setSending(false)
    }
  }

  // Fallback: abrir via wa.me link direto
  const handleOpenWaMe = () => {
    const clean = recipientPhone.replace(/\D/g, '')
    if (!clean) {
      toast.error('Número de WhatsApp não informado.')
      return
    }
    const url = buildWhatsAppUrl(clean, customMessage || defaultMessage)
    if (url) {
      window.open(url, '_blank')
    } else {
      toast.error('Número de WhatsApp inválido (mínimo 10 dígitos).')
    }
  }

  const handleCopyLink = () => {
    if (!paymentUrl) return
    navigator.clipboard.writeText(paymentUrl)
    setCopiedLink(true)
    toast.success('Link do Asaas copiado!')
    setTimeout(() => setCopiedLink(false), 2000)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between pr-6">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-lg bg-teal-100 text-teal-800 flex items-center justify-center shrink-0">
                <Send className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  {hasHistory ? 'Reenviar Cobrança ao Cliente' : 'Enviar Cobrança ao Cliente'}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Fatura {invoiceNumber} • {clientName} • {fmtAmount}
                </DialogDescription>
              </div>
            </div>
            {hasHistory && (
              <Badge
                variant="outline"
                className="bg-emerald-50 text-emerald-800 border-emerald-200 text-xs"
              >
                Enviada anteriormente ({sendHistory.length}x)
              </Badge>
            )}
          </div>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="space-y-4">
          <TabsList className="grid grid-cols-2 w-full">
            <TabsTrigger value="send" className="text-xs font-semibold gap-1.5">
              <Send className="w-3.5 h-3.5" /> Envio de Mensagem
            </TabsTrigger>
            <TabsTrigger value="history" className="text-xs font-semibold gap-1.5">
              <History className="w-3.5 h-3.5" /> Histórico de Disparos ({sendHistory.length})
            </TabsTrigger>
          </TabsList>

          {/* ABA 1: FORMULÁRIO DE ENVIO */}
          <TabsContent value="send" className="space-y-4 pt-1">
            {/* Escolha do Canal */}
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-800">Canal de Envio:</Label>
              <RadioGroup
                value={channel}
                onValueChange={(v: 'whatsapp' | 'email') => setChannel(v)}
                className="grid grid-cols-2 gap-3"
              >
                <label
                  htmlFor="channel-wa"
                  className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    channel === 'whatsapp'
                      ? 'border-emerald-500 bg-emerald-50/60 text-emerald-950 font-semibold'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <RadioGroupItem value="whatsapp" id="channel-wa" />
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-emerald-600" />
                    <div>
                      <p className="text-xs font-semibold">WhatsApp</p>
                      <p className="text-[11px] text-slate-500 font-normal">
                        Disparo via Gateway ou wa.me
                      </p>
                    </div>
                  </div>
                </label>

                <label
                  htmlFor="channel-mail"
                  className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    channel === 'email'
                      ? 'border-blue-500 bg-blue-50/60 text-blue-950 font-semibold'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <RadioGroupItem value="email" id="channel-mail" />
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-blue-600" />
                    <div>
                      <p className="text-xs font-semibold">E-mail</p>
                      <p className="text-[11px] text-slate-500 font-normal">
                        Layout HTML com botão e dados
                      </p>
                    </div>
                  </div>
                </label>
              </RadioGroup>
            </div>

            {/* Campo Destinatário Editável */}
            {channel === 'whatsapp' ? (
              <div className="space-y-1.5">
                <Label htmlFor="recipient-phone" className="text-xs font-medium text-slate-700">
                  Número de WhatsApp do Destinatário:
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="recipient-phone"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="(00) 00000-0000"
                    className="text-xs font-mono h-9"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleOpenWaMe}
                    className="shrink-0 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                    title="Abrir no WhatsApp Web ou App nativo diretamente (wa.me)"
                  >
                    <ExternalLink className="w-3.5 h-3.5 mr-1" />
                    Abrir wa.me
                  </Button>
                </div>
                <p className="text-[11px] text-slate-400">
                  Cadastrado no cliente. Você pode ajustar o número antes de enviar se necessário.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="recipient-email" className="text-xs font-medium text-slate-700">
                  E-mail do Destinatário:
                </Label>
                <Input
                  id="recipient-email"
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="cliente@exemplo.com.br"
                  className="text-xs font-mono h-9"
                />
                <p className="text-[11px] text-slate-400">
                  O e-mail será enviado com formatação HTML profissional contendo os botões de
                  pagamento e dados copiáveis.
                </p>
              </div>
            )}

            {/* Resumo visual da cobrança que será entregue */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Forma de Pagamento Asaas:</span>
                <span className="font-semibold text-slate-800">{billingType}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Vencimento:</span>
                <span className="font-semibold text-slate-800">{fmtDueDate}</span>
              </div>
              {lateFeeVal > 0 && (
                <div className="flex justify-between text-amber-800">
                  <span>Multa de atraso inclusa:</span>
                  <span className="font-bold">{lateFeeVal}%</span>
                </div>
              )}
              {paymentUrl && (
                <div className="flex justify-between items-center pt-1 border-t border-slate-200/60">
                  <span className="text-slate-500">Link público da cobrança:</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleCopyLink}
                    className="h-6 text-[11px] text-teal-700 px-2"
                  >
                    {copiedLink ? (
                      <Check className="w-3 h-3 mr-1" />
                    ) : (
                      <Copy className="w-3 h-3 mr-1" />
                    )}
                    {copiedLink ? 'Copiado!' : 'Copiar link'}
                  </Button>
                </div>
              )}
            </div>

            {/* Pré-visualização e Edição da Mensagem */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-slate-800">
                  Pré-visualização da Mensagem:
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsEditingMessage(!isEditingMessage)}
                  className="h-6 text-xs text-blue-700"
                >
                  {isEditingMessage ? 'Fechar edição' : 'Personalizar texto'}
                </Button>
              </div>

              {isEditingMessage ? (
                <div className="space-y-1.5">
                  <Textarea
                    value={customMessage}
                    onChange={(e) => setCustomMessage(e.target.value)}
                    rows={8}
                    className="text-xs font-mono bg-white leading-relaxed"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCustomMessage(defaultMessage)}
                    className="h-6 text-[11px] text-slate-500"
                  >
                    Restaurar texto padrão
                  </Button>
                </div>
              ) : (
                <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 whitespace-pre-wrap max-h-48 overflow-y-auto leading-relaxed">
                  {customMessage || defaultMessage}
                </div>
              )}
            </div>

            {/* Rodapé com Botão de Disparo */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={sending}
              >
                Cancelar
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSend}
                  disabled={sending}
                  className={`text-white text-xs gap-1.5 ${
                    channel === 'whatsapp'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-blue-900 hover:bg-blue-950'
                  }`}
                >
                  {sending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Enviando cobrança...
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      {hasHistory ? 'Reenviar Cobrança' : 'Enviar Cobrança Agora'}
                    </>
                  )}
                </Button>
              </div>
            </div>
          </TabsContent>

          {/* ABA 2: HISTÓRICO DE DISPAROS */}
          <TabsContent value="history" className="space-y-3 pt-1">
            {sendHistory.length === 0 ? (
              <div className="text-center py-10 text-slate-400 space-y-2">
                <History className="w-8 h-8 mx-auto text-slate-300" />
                <p className="text-xs">Nenhum envio registrado para esta fatura ainda.</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {sendHistory.map((item, idx) => {
                  const isWa = item.channel === 'whatsapp'
                  const isSent = item.status === 'sent'
                  const isQueued = item.status === 'queued'
                  const isFailed = item.status === 'failed'

                  return (
                    <div
                      key={item.id || idx}
                      className="p-3 bg-white rounded-lg border border-slate-200 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          {isWa ? (
                            <Badge
                              variant="outline"
                              className="bg-emerald-50 text-emerald-800 border-emerald-200 text-[10px] gap-1"
                            >
                              <MessageSquare className="w-3 h-3" /> WhatsApp
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="bg-blue-50 text-blue-800 border-blue-200 text-[10px] gap-1"
                            >
                              <Mail className="w-3 h-3" /> E-mail
                            </Badge>
                          )}
                          <span className="font-mono text-slate-700">
                            {item.destination || '—'}
                          </span>
                        </div>

                        <div>
                          {isSent && (
                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px] gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Entregue / Enviado
                            </Badge>
                          )}
                          {isQueued && (
                            <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[10px] gap-1">
                              <Clock className="w-3 h-3" /> Na Fila (Estrutura Pronta)
                            </Badge>
                          )}
                          {isFailed && (
                            <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[10px] gap-1">
                              <AlertCircle className="w-3 h-3" /> Falha no Envio
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-100">
                        <span>Disparado em: {formatBRDateTime(item.sent_at)}</span>
                        {item.sent_by_name && <span>Por: {item.sent_by_name}</span>}
                      </div>

                      {item.error && (
                        <p className="text-[11px] text-rose-600 bg-rose-50 p-1.5 rounded">
                          Motivo: {item.error}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
