import React, { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Progress } from '@/components/ui/progress'
import {
  Send,
  MessageSquare,
  Mail,
  Zap,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { asaasService, BulkSendResultItem } from '@/services/asaas'
import type { Invoice } from '@/services/invoices'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedInvoices: Invoice[]
  onCompleted?: () => void
}

export function BulkSendInvoiceDialog({
  open,
  onOpenChange,
  selectedInvoices,
  onCompleted,
}: Props) {
  const [channel, setChannel] = useState<'auto' | 'whatsapp' | 'email'>('auto')
  const [sending, setSending] = useState(false)
  const [progress, setProgress] = useState(0)
  const [results, setResults] = useState<{
    summary?: {
      total: number
      sent: number
      skipped: number
      failed: number
    }
    items: BulkSendResultItem[]
  } | null>(null)

  const count = selectedInvoices.length

  const handleStartBulkSend = async () => {
    if (count === 0) return

    setSending(true)
    setProgress(20)
    setResults(null)

    try {
      const invoiceIds = selectedInvoices.map((inv) => inv.id)
      setProgress(50)

      const res = await asaasService.sendBulk({
        invoice_ids: invoiceIds,
        channel: channel,
      })

      setProgress(100)
      setResults({
        summary: {
          total: res.total_requested,
          sent: res.total_sent,
          skipped: res.total_skipped,
          failed: res.total_failed,
        },
        items: res.results || [],
      })

      if (res.total_sent > 0) {
        toast.success(`Disparo em lote concluído! ${res.total_sent} cobrança(s) enviada(s).`)
      } else {
        toast.warning(res.message || 'Processamento concluído.')
      }

      if (onCompleted) onCompleted()
    } catch (err: any) {
      toast.error(err?.message || 'Falha ao processar envio em lote.')
      setProgress(0)
    } finally {
      setSending(false)
    }
  }

  const handleClose = () => {
    if (sending) return
    setResults(null)
    setProgress(0)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-teal-100 text-teal-800 flex items-center justify-center shrink-0">
              <Send className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-900">
                Envio de Cobranças em Lote
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Disparar boletos e chaves Pix para os {count} faturas selecionadas
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* MODO 1: CONFIGURAÇÃO DO DISPARO (SE NÃO TEM RESULTADO AINDA) */}
        {!results ? (
          <div className="space-y-4 pt-2">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-600 space-y-1">
              <p className="font-semibold text-slate-800">
                Você selecionou {count} fatura(s) para receberem cobrança.
              </p>
              <p>
                O sistema processará cada cobrança de forma independente: se alguma fatura ainda não
                possuir cobrança Asaas ou cliente sem contato válido, ela será ignorada com aviso
                sem interromper as demais.
              </p>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-800">
                Canal de Envio para o Lote:
              </Label>
              <RadioGroup
                value={channel}
                onValueChange={(v: any) => setChannel(v)}
                className="grid gap-2.5"
              >
                <label
                  htmlFor="bulk-auto"
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    channel === 'auto'
                      ? 'border-teal-500 bg-teal-50/60 text-teal-950 font-semibold'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <RadioGroupItem value="auto" id="bulk-auto" className="mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Zap className="w-3.5 h-3.5 text-teal-600" />
                      Automático (Recomendado)
                    </div>
                    <p className="text-[11px] text-slate-500 font-normal">
                      Envia por WhatsApp se o cliente tiver telefone cadastrado; caso não tenha,
                      envia por E-mail.
                    </p>
                  </div>
                </label>

                <label
                  htmlFor="bulk-wa"
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    channel === 'whatsapp'
                      ? 'border-emerald-500 bg-emerald-50/60 text-emerald-950 font-semibold'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <RadioGroupItem value="whatsapp" id="bulk-wa" className="mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                      Apenas WhatsApp
                    </div>
                    <p className="text-[11px] text-slate-500 font-normal">
                      Força o envio exclusivamente via WhatsApp. Clientes sem telefone serão
                      ignorados.
                    </p>
                  </div>
                </label>

                <label
                  htmlFor="bulk-mail"
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    channel === 'email'
                      ? 'border-blue-500 bg-blue-50/60 text-blue-950 font-semibold'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <RadioGroupItem value="email" id="bulk-mail" className="mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Mail className="w-3.5 h-3.5 text-blue-600" />
                      Apenas E-mail
                    </div>
                    <p className="text-[11px] text-slate-500 font-normal">
                      Força o envio por e-mail com layout HTML profissional. Clientes sem e-mail
                      válido serão ignorados.
                    </p>
                  </div>
                </label>
              </RadioGroup>
            </div>

            {sending && (
              <div className="space-y-2 pt-2">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Processando envio das cobranças...</span>
                  <span className="font-semibold">{progress}%</span>
                </div>
                <Progress value={progress} className="h-2 bg-slate-100" />
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClose}
                disabled={sending}
              >
                Cancelar
              </Button>

              <Button
                type="button"
                size="sm"
                onClick={handleStartBulkSend}
                disabled={sending || count === 0}
                className="bg-teal-700 hover:bg-teal-800 text-white text-xs gap-1.5"
              >
                {sending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processando lote...
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    Iniciar Envio em Lote ({count})
                  </>
                )}
              </Button>
            </div>
          </div>
        ) : (
          /* MODO 2: RESULTADOS RESUMIDOS */
          <div className="space-y-4 pt-2">
            {/* Cards de Resumo */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-center">
                <span className="text-xl font-bold text-emerald-700">
                  {results.summary?.sent ?? 0}
                </span>
                <p className="text-[11px] font-medium text-emerald-800 flex items-center justify-center gap-1 mt-0.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Enviadas
                </p>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-center">
                <span className="text-xl font-bold text-amber-700">
                  {results.summary?.skipped ?? 0}
                </span>
                <p className="text-[11px] font-medium text-amber-800 flex items-center justify-center gap-1 mt-0.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> Ignoradas
                </p>
              </div>

              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-center">
                <span className="text-xl font-bold text-rose-700">
                  {results.summary?.failed ?? 0}
                </span>
                <p className="text-[11px] font-medium text-rose-800 flex items-center justify-center gap-1 mt-0.5">
                  <XCircle className="w-3.5 h-3.5" /> Falhas
                </p>
              </div>
            </div>

            {/* Lista detalhada por fatura */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-800">Detalhamento por Fatura:</Label>
              <div className="max-h-64 overflow-y-auto space-y-1.5 border border-slate-200 rounded-lg p-2 bg-slate-50/50">
                {results.items.map((it, idx) => (
                  <div
                    key={it.invoice_id || idx}
                    className="flex items-center justify-between p-2 bg-white rounded border border-slate-200 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0 pr-2">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                        <span>{it.invoice_number || `#${it.invoice_id?.slice(0, 8)}`}</span>
                        {it.client_name && (
                          <span className="text-slate-500 font-normal truncate max-w-xs">
                            — {it.client_name}
                          </span>
                        )}
                      </div>
                      {it.reason && (
                        <p className="text-[11px] text-amber-700 font-mono">{it.reason}</p>
                      )}
                      {it.destination && (
                        <p className="text-[11px] text-slate-400 font-mono">
                          {it.channel === 'whatsapp' ? 'WhatsApp: ' : 'E-mail: '}
                          {it.destination}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0">
                      {it.status === 'sent' && (
                        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px]">
                          Enviada
                        </Badge>
                      )}
                      {it.status === 'skipped' && (
                        <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[10px]">
                          Ignorada
                        </Badge>
                      )}
                      {it.status === 'failed' && (
                        <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[10px]">
                          Falha
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-200">
              <Button
                type="button"
                size="sm"
                onClick={handleClose}
                className="bg-blue-900 hover:bg-blue-950 text-white text-xs"
              >
                Concluir e Fechar
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
