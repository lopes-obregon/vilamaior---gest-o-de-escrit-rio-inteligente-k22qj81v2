import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  getInvoices,
  payInvoice,
  parseItems,
  updateInvoice,
  type Invoice,
  type InvoiceItem,
} from '@/services/invoices'
import { calculateInvoiceLateFee } from '@/lib/late-fee'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { useRealtime } from '@/hooks/use-realtime'
import { ClientResponseError } from 'pocketbase'
import { formatBRDate } from '@/lib/date-utils'
import { todayInOfficeTZ } from '@/lib/timezone'
import { ReconciliationPanel } from '@/components/finance/reconciliation-panel'
import { InvoiceEditDialog } from '@/components/finance/invoice-edit-dialog'
import { GenerateBillingDialog } from '@/components/finance/generate-billing-dialog'
import { CreateInvoiceDialog } from '@/components/finance/create-invoice-dialog'
import { AsaasPaymentDialog } from '@/components/finance/asaas-payment-dialog'
import { SendInvoiceDialog } from '@/components/finance/send-invoice-dialog'
import { BulkSendInvoiceDialog } from '@/components/finance/bulk-send-invoice-dialog'
import { StickyTableContainer } from '@/components/finance/sticky-table-container'
import { NfseRegisterDialog } from '@/components/finance/nfse-register-dialog'
import { NfseCancelDialog } from '@/components/finance/nfse-cancel-dialog'
import {
  emitirNfse,
  consultarStatusNfse,
  cancelarNfse,
  resolveFiscalEscritorioId,
  type FiscalDocument,
} from '@/services/fiscal'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { toast } from 'sonner'
import {
  Zap,
  Pencil,
  Ban,
  CheckCircle2,
  Eye,
  Loader2,
  Search,
  FileText,
  Plus,
  DollarSign,
  ExternalLink,
  Send,
  MessageSquare,
  Mail,
  QrCode,
  FileCheck2,
  FileX2,
  RefreshCw,
} from 'lucide-react'
import { SavedFiltersMenu } from '@/components/saved-filters-menu'
import { ExportDropdown } from '@/components/export-dropdown'
import { BillingGapAlert } from '@/components/finance/billing-gap-alert'
import { exportToCsv, exportToPrint, ExportColumn } from '@/lib/export-utils'

interface Props {
  onReload: () => void
  invoices?: Invoice[]
  error?: string | null
  loading?: boolean
  onRetryInvoices?: () => void
  onNavigateToNfseReports?: () => void
}

// Item 8 (doc 16/12): fatura paga ou cancelada é fechada — nenhuma ação de
// cobrança ou NFS-e nova pode ser oferecida.
const isClosedStatus = (status?: string) => status === 'pago' || status === 'cancelado'

// Status styling strictly following reference image specifications:
// Pendente (Orange), Pago (Green), Em Atraso (Red), Cancelado (Gray)
const statusConfig: Record<string, { label: string; className: string }> = {
  pendente: {
    label: 'Pendente',
    className: 'bg-amber-100 text-amber-800 border-amber-300 font-semibold',
  },
  pago: {
    label: 'Pago',
    className: 'bg-emerald-100 text-emerald-800 border-emerald-300 font-semibold',
  },
  cancelado: {
    label: 'Cancelado',
    className: 'bg-slate-100 text-slate-700 border-slate-300 font-semibold',
  },
  em_atraso: {
    label: 'Em Atraso',
    className: 'bg-rose-100 text-rose-800 border-rose-300 font-semibold',
  },
  parcial: {
    label: 'Parcial',
    className: 'bg-sky-100 text-sky-800 border-sky-300 font-semibold',
  },
}

export function InvoicesSection({
  onReload,
  invoices: parentInvoices,
  error: parentError,
  loading: parentLoading,
  onRetryInvoices,
  onNavigateToNfseReports,
}: Props) {
  const [internalInvoices, setInternalInvoices] = useState<Invoice[]>([])
  const [internalLoading, setInternalLoading] = useState(false)
  const [internalError, setInternalError] = useState<string | null>(null)
  const [paying, setPaying] = useState<string | null>(null)
  const [detailInv, setDetailInv] = useState<Invoice | null>(null)

  // Item 8 (doc 16/12): status nunca muda com um clique na lista — passa
  // sempre pelo diálogo de confirmação, com motivo obrigatório no cancelamento.
  const [statusChangeInv, setStatusChangeInv] = useState<Invoice | null>(null)
  const [statusChangeTarget, setStatusChangeTarget] = useState<string>('')
  const [statusChangeReason, setStatusChangeReason] = useState('')
  const [statusChanging, setStatusChanging] = useState(false)
  const [editInv, setEditInv] = useState<Invoice | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [showReconciliation, setShowReconciliation] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [contractFilter, setContractFilter] = useState('all')
  const [nfseFilter, setNfseFilter] = useState('all')
  const [generateOpen, setGenerateOpen] = useState(false)
  const [createInvoiceOpen, setCreateInvoiceOpen] = useState(false)
  const [payConfirmInv, setPayConfirmInv] = useState<Invoice | null>(null)
  const [applyLateFeeOnPay, setApplyLateFeeOnPay] = useState<boolean>(true)
  const [payDateInput, setPayDateInput] = useState<string>(() => todayInOfficeTZ())
  const [payAmountInput, setPayAmountInput] = useState<string>('')
  const [payMethodInput, setPayMethodInput] = useState<
    'Pix' | 'Boleto' | 'Transferência' | 'Dinheiro' | 'Cartão' | 'Outro'
  >('Pix')
  const [asaasModalInv, setAsaasModalInv] = useState<Invoice | null>(null)
  const [asaasModalOpen, setAsaasModalOpen] = useState(false)

  // NFS-e Dialog
  const [nfseModalInv, setNfseModalInv] = useState<Invoice | null>(null)
  const [nfseModalOpen, setNfseModalOpen] = useState(false)

  // NFS-e via provedor (módulo fiscal): emitir / consultar / cancelar.
  const [nfseBusy, setNfseBusy] = useState<string | null>(null) // `${invId}:${acao}`
  const [cancelDocInv, setCancelDocInv] = useState<Invoice | null>(null)
  const [cancelDocId, setCancelDocId] = useState<string | null>(null)
  const [cancelDocNumero, setCancelDocNumero] = useState<string | undefined>(undefined)
  const [cancelSubmitting, setCancelSubmitting] = useState(false)

  // Envio individual e em lote de cobrança
  const [sendDialogOpen, setSendDialogOpen] = useState(false)
  const [sendModalInv, setSendModalInv] = useState<Invoice | null>(null)
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<Set<string>>(new Set())
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Use props if provided from parent, otherwise fall back to internal state
  const isControlled = parentInvoices !== undefined || parentError !== undefined
  const invoices = isControlled ? parentInvoices || [] : internalInvoices
  const loading = isControlled ? Boolean(parentLoading) : internalLoading
  const error = isControlled ? parentError || null : internalError

  const fetchInvoices = useCallback(() => {
    if (onRetryInvoices) {
      onRetryInvoices()
      return
    }
    setInternalLoading(true)
    getInvoices()
      .then((res) => {
        setInternalInvoices(Array.isArray(res) ? res : [])
        setInternalError(null)
      })
      .catch((err) => {
        console.error('Erro ao carregar faturas no InvoicesSection:', err)
        setInternalError(
          'Não foi possível carregar as faturas. Verifique sua conexão e tente novamente.',
        )
      })
      .finally(() => {
        setInternalLoading(false)
      })
  }, [onRetryInvoices])

  const load = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      fetchInvoices()
    }, 300)
  }, [fetchInvoices])

  useEffect(() => {
    if (!isControlled) {
      load()
    }
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [isControlled, load])

  useRealtime('invoices', () => {
    if (onRetryInvoices) {
      onRetryInvoices()
    } else {
      load()
    }
  })

  const handleGenerateGenerated = () => {
    load()
    onReload()
  }

  const handlePayClick = (inv: Invoice) => {
    const calc = calculateInvoiceLateFee(inv, inv.expand?.contract_id)
    const initialAmount = calc.isOverdue && calc.feeAmount > 0 ? calc.totalWithFee : inv.amount
    setApplyLateFeeOnPay(calc.isOverdue && calc.feeAmount > 0)
    setPayDateInput(todayInOfficeTZ())
    setPayAmountInput(String(initialAmount || 0))
    setPayMethodInput('Pix')
    setPayConfirmInv(inv)
  }

  const executePay = async (invId: string) => {
    setPaying(invId)
    try {
      const inv = invoices.find((i) => i.id === invId)
      const parsedAmount = parseFloat(payAmountInput)
      const finalAmount = isNaN(parsedAmount) || parsedAmount <= 0 ? inv?.amount || 0 : parsedAmount

      if (applyLateFeeOnPay && inv) {
        const calc = calculateInvoiceLateFee(inv, inv.expand?.contract_id)
        if (calc.feeAmount > 0 && calc.totalWithFee !== inv.amount) {
          await updateInvoice(inv.id, { amount: calc.totalWithFee })
        }
      }

      const res = await payInvoice(invId, {
        paidDate: payDateInput,
        amount: finalAmount,
        paymentMethod: payMethodInput,
      })
      toast.success(
        (res as { message?: string })?.message || 'Baixa de pagamento registrada com sucesso!',
      )
      setPayConfirmInv(null)
      load()
      onReload()
    } catch (err) {
      // P11/D28: a mensagem REAL do servidor sai na tela — nada de aviso genérico.
      const detail =
        err instanceof ClientResponseError
          ? String(
              (err.response as { error?: string; message?: string })?.error ||
                (err.response as { error?: string; message?: string })?.message ||
                err.message,
            )
          : err instanceof Error
            ? err.message
            : 'Erro ao processar pagamento'
      toast.error(detail || 'Erro ao processar pagamento')
    } finally {
      setPaying(null)
    }
  }

  // Item 8 (doc 16/12): confirmação + motivo obrigatório no cancelamento.
  // O atalho "Cancelar Fatura" na lista abre o MESMO diálogo — cancelamento
  // direto sem motivo não existe mais.
  const handleCancel = (inv: Invoice) => {
    setStatusChangeInv(inv)
    setStatusChangeTarget('cancelado')
    setStatusChangeReason('')
  }

  // Item 8 (doc 16/12): confirmação + motivo obrigatório no cancelamento.
  const confirmStatusChange = async () => {
    if (!statusChangeInv || !statusChangeTarget) return
    if (statusChangeTarget === 'cancelado' && !statusChangeReason.trim()) {
      toast.error('Informe o motivo do cancelamento')
      return
    }
    setStatusChanging(true)
    try {
      const data: Partial<Invoice> = { status: statusChangeTarget } as Partial<Invoice>
      if (statusChangeTarget === 'cancelado') {
        ;(data as Record<string, unknown>).cancel_reason = statusChangeReason.trim()
      }
      await updateInvoice(statusChangeInv.id, data)
      toast.success('Status da fatura atualizado')
      setStatusChangeInv(null)
      setStatusChangeTarget('')
      setStatusChangeReason('')
      load()
      // Mudar o status (pago <-> pendente/em_atraso/cancelado) ativa ou
      // desativa a transação de receita vinculada no backend; recarregamos as
      // transações para o Resumo Geral/cards/gráficos ficarem consistentes.
      onReload()
    } catch {
      toast.error('Erro ao atualizar status')
    } finally {
      setStatusChanging(false)
    }
  }

  const handleEdit = (inv: Invoice) => {
    setEditInv(inv)
    setEditOpen(true)
  }

  const handleOpenAsaas = (inv: Invoice) => {
    setAsaasModalInv(inv)
    setAsaasModalOpen(true)
  }

  const handleOpenSend = (inv: Invoice) => {
    setSendModalInv(inv)
    setSendDialogOpen(true)
  }

  const handleOpenNfse = (inv: Invoice) => {
    setNfseModalInv(inv)
    setNfseModalOpen(true)
  }

  // ===== Módulo fiscal (provedor NFS-e) — handlers =====
  const getFiscalDocFromInvoice = (inv: Invoice): FiscalDocument | null => {
    const doc = (inv as unknown as { fiscal_document?: FiscalDocument | null })?.fiscal_document
    if (doc && typeof doc === 'object' && doc.id) return doc
    return null
  }

  const fiscalDocIdFor = (inv: Invoice): string | null => {
    const doc = getFiscalDocFromInvoice(inv)
    if (doc?.id) return doc.id
    // fallback: documento fiscal localizado por invoice_id na coleção fiscal_documents
    if (inv.nfse_document_id) return inv.nfse_document_id
    return null
  }

  const extractFiscalMessage = (res: unknown): string => {
    const r = res as { message?: string }
    return typeof r?.message === 'string' && r.message ? r.message : 'Operação concluída.'
  }

  const fiscalErrorDetail = (err: unknown, fallback: string): string => {
    const e = err as { response?: { message?: string } }
    const msg = e?.response?.message
    return (typeof msg === 'string' && msg) || (err instanceof Error ? err.message : fallback)
  }

  const handleEmitirNfse = async (inv: Invoice) => {
    setNfseBusy(`${inv.id}:emitir`)
    try {
      await resolveFiscalEscritorioId()
      const res = await emitirNfse(inv.id)
      toast.success(extractFiscalMessage(res))
      load()
      onReload()
    } catch (err) {
      toast.error(fiscalErrorDetail(err, 'Falha ao emitir a NFS-e.'))
    } finally {
      setNfseBusy(null)
    }
  }

  const handleConsultarNfse = async (inv: Invoice) => {
    const docId = fiscalDocIdFor(inv)
    if (!docId) {
      toast.error('Nenhuma nota fiscal deste provedor encontrada nesta fatura.')
      return
    }
    setNfseBusy(`${inv.id}:consultar`)
    try {
      const res = await consultarStatusNfse(docId)
      toast.success(extractFiscalMessage(res))
      load()
      onReload()
    } catch (err) {
      toast.error(fiscalErrorDetail(err, 'Falha ao consultar o status da NFS-e.'))
    } finally {
      setNfseBusy(null)
    }
  }

  const handleOpenCancelarNfse = (inv: Invoice) => {
    const docId = fiscalDocIdFor(inv)
    if (!docId) {
      toast.error('Nenhuma nota fiscal deste provedor encontrada nesta fatura.')
      return
    }
    setCancelDocInv(inv)
    setCancelDocId(docId)
    setCancelDocNumero(inv.nfse_numero || undefined)
  }

  const handleConfirmCancelarNfse = async (justificativa: string) => {
    if (!cancelDocId) return
    setCancelSubmitting(true)
    try {
      const res = await cancelarNfse(cancelDocId, justificativa)
      toast.success(extractFiscalMessage(res))
      setCancelDocInv(null)
      setCancelDocId(null)
      load()
      onReload()
    } catch (err) {
      toast.error(fiscalErrorDetail(err, 'Falha ao cancelar a NFS-e.'))
    } finally {
      setCancelSubmitting(false)
    }
  }

  const handleToggleSelectAll = () => {
    if (selectedInvoiceIds.size === filteredInvoices.length && filteredInvoices.length > 0) {
      setSelectedInvoiceIds(new Set())
    } else {
      setSelectedInvoiceIds(new Set(filteredInvoices.map((inv) => inv.id)))
    }
  }

  const handleToggleSelectInvoice = (id: string) => {
    setSelectedInvoiceIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  // Lista de contratos únicos para o filtro
  const safeInvoicesList = useMemo(() => {
    if (!Array.isArray(invoices)) return []
    return invoices.filter(Boolean)
  }, [invoices])

  // Lista de contratos únicos para o filtro (defensiva contra expand quebrado ou campos faltantes)
  const availableContracts = useMemo(() => {
    const map = new Map<string, string>()
    safeInvoicesList.forEach((inv) => {
      if (inv && inv.contract_id) {
        const title =
          inv.expand?.contract_id?.title ||
          (typeof inv.contract_id === 'string' && inv.contract_id.length > 7
            ? `Contrato #${inv.contract_id.slice(0, 7)}`
            : `Contrato #${inv.contract_id}`)
        map.set(inv.contract_id, title)
      }
    })
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }))
  }, [safeInvoicesList])

  const filteredInvoices = useMemo(() => {
    return safeInvoicesList.filter((inv) => {
      if (!inv) return false
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false
      if (contractFilter === 'with_contract' && !inv.contract_id) return false
      if (contractFilter === 'without_contract' && inv.contract_id) return false
      if (
        contractFilter !== 'all' &&
        contractFilter !== 'with_contract' &&
        contractFilter !== 'without_contract' &&
        inv.contract_id !== contractFilter
      ) {
        return false
      }
      if (nfseFilter === 'com_nfse' && (!inv.nfse_numero || !inv.nfse_numero.trim())) {
        return false
      }
      if (nfseFilter === 'sem_nfse' && Boolean(inv.nfse_numero && inv.nfse_numero.trim())) {
        return false
      }
      if (nfseFilter === 'nfse_emitida' && inv.nfse_status !== 'emitida') {
        return false
      }
      if (nfseFilter === 'nfse_cancelada' && inv.nfse_status !== 'cancelada') {
        return false
      }
      if (!search) return true
      try {
        const q = search.toLowerCase()
        const invNum = String(inv.invoice_number || '').toLowerCase()
        const clientName = String(inv.expand?.client_id?.name || '').toLowerCase()
        const groupName = String(inv.expand?.group_id?.name || '').toLowerCase()
        const contractTitle = String(inv.expand?.contract_id?.title || '').toLowerCase()
        let itemsText = ''
        try {
          itemsText = JSON.stringify(inv.items || '').toLowerCase()
        } catch {
          itemsText = ''
        }
        return (
          invNum.includes(q) ||
          clientName.includes(q) ||
          groupName.includes(q) ||
          contractTitle.includes(q) ||
          itemsText.includes(q)
        )
      } catch {
        return false
      }
    })
  }, [safeInvoicesList, statusFilter, contractFilter, search])

  const getObservationText = (inv: Invoice): string => {
    if (!inv) return 'Boleto bancário'
    try {
      const items = parseItems(inv.items)
      if (Array.isArray(items) && items.length > 0 && items[0]) {
        return items[0].name || items[0].description || 'Boleto bancário'
      }
    } catch {
      return 'Boleto bancário'
    }
    return 'Boleto bancário'
  }

  // Saved Filters
  const currentFiltersObj = useMemo(
    () => ({
      search,
      statusFilter,
      contractFilter,
      nfseFilter,
    }),
    [search, statusFilter, contractFilter, nfseFilter],
  )

  const handleApplySavedFilter = (filters: Record<string, any>) => {
    if (filters.search !== undefined) setSearch(filters.search)
    if (filters.statusFilter !== undefined) setStatusFilter(filters.statusFilter)
    if (filters.contractFilter !== undefined) setContractFilter(filters.contractFilter)
    if (filters.nfseFilter !== undefined) setNfseFilter(filters.nfseFilter)
  }

  // Export Columns & Handlers
  const exportColumns: ExportColumn<Invoice>[] = [
    {
      header: 'N° Fatura',
      format: (inv) => inv.invoice_number || (inv.id ? `#${inv.id.slice(0, 8)}` : '—'),
    },
    {
      header: 'Cliente / Beneficiário',
      format: (inv) => inv.expand?.client_id?.name || inv.expand?.group_id?.name || 'Cliente Geral',
    },
    {
      header: 'Contrato',
      format: (inv) =>
        inv.expand?.contract_id?.title ||
        (inv.contract_id ? `#${inv.contract_id.slice(0, 7)}` : 'Avulso'),
    },
    {
      header: 'Vencimento',
      format: (inv) => formatBRDate(inv.due_date),
    },
    {
      header: 'Pagamento',
      format: (inv) => (inv.paid_date ? formatBRDate(inv.paid_date) : '-'),
    },
    {
      header: 'Valor',
      format: (inv) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(inv.amount),
    },
    {
      header: 'Status',
      format: (inv) => statusConfig[inv.status]?.label || inv.status,
    },
    {
      header: 'NFS-e',
      format: (inv) =>
        inv.nfse_numero
          ? `NFS-e Nº ${inv.nfse_numero} (${inv.nfse_status || 'emitida'})`
          : 'Não registrada',
    },
    {
      header: 'Observação',
      format: (inv) => getObservationText(inv),
    },
  ]

  const handleExportCsv = () => {
    exportToCsv('relatorio_faturas', exportColumns, filteredInvoices)
    toast.success('Planilha de faturas exportada com sucesso!')
  }

  const handleExportPrint = () => {
    const totalAmount = filteredInvoices.reduce((sum, inv) => sum + (inv.amount || 0), 0)
    const summary = `<span>Faturas exibidas: ${filteredInvoices.length}</span><span>Total Geral: ${fmt(totalAmount)}</span>`
    exportToPrint(
      'Relatório de Faturas e Cobranças',
      'Listagem de faturas, vencimentos e conciliação bancária',
      exportColumns,
      filteredInvoices,
      summary,
    )
    toast.success('Relatório de faturas impresso/gerado!')
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* SIEG Reference Inspired Top Header */}
      <div className="flex flex-wrap justify-between items-center gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <FileText className="w-6 h-6 text-teal-600" />
            Faturas
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Histórico completo de cobranças, vencimentos e conciliações de pagamento.
          </p>
        </div>

        <div className="flex gap-2 flex-wrap items-center">
          {selectedInvoiceIds.size > 0 && (
            <Button
              onClick={() => setBulkDialogOpen(true)}
              className="bg-teal-700 hover:bg-teal-800 text-white shadow-sm text-xs font-semibold gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              Enviar cobranças selecionadas ({selectedInvoiceIds.size})
            </Button>
          )}

          {onNavigateToNfseReports && (
            <Button
              variant="outline"
              size="sm"
              onClick={onNavigateToNfseReports}
              className="border-teal-300 text-teal-800 hover:bg-teal-50"
              title="Abrir demonstrativos e relatórios de NFS-e"
            >
              <FileCheck2 className="w-4 h-4 mr-1 text-teal-700" />
              Relatórios NFS-e
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowReconciliation(!showReconciliation)}
          >
            {showReconciliation ? 'Ocultar Conciliação' : 'Conciliação em Lote'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCreateInvoiceOpen(true)}
            className="border-teal-300 text-teal-800 hover:bg-teal-50"
          >
            <Plus className="w-4 h-4 mr-1" />
            Nova Fatura
          </Button>
          <Button
            onClick={() => setGenerateOpen(true)}
            className="bg-teal-600 hover:bg-teal-700 text-white shadow-sm"
          >
            <Zap className="w-4 h-4 mr-1" />
            Gerar Faturamento
          </Button>
        </div>
      </div>

      {/* U7: contrato ativo sem fatura no mês corrente */}
      <BillingGapAlert />

      {showReconciliation && <ReconciliationPanel />}

      {/* Filters Bar */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-2 max-w-md w-full">
          <div className="relative w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Buscar por N° Fatura, cliente ou observação..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-xs"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-36 h-9 text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os Status</SelectItem>
              <SelectItem value="pendente">Pendente</SelectItem>
              <SelectItem value="pago">Pago</SelectItem>
              <SelectItem value="em_atraso">Em Atraso</SelectItem>
              <SelectItem value="parcial">Parcial</SelectItem>
              <SelectItem value="cancelado">Cancelado</SelectItem>
            </SelectContent>
          </Select>

          <Select value={contractFilter} onValueChange={setContractFilter}>
            <SelectTrigger className="w-44 h-9 text-xs">
              <SelectValue placeholder="Filtrar por Contrato" />
            </SelectTrigger>
            <SelectContent className="max-h-60">
              <SelectItem value="all">Todos os Vínculos</SelectItem>
              <SelectItem value="with_contract">Com Contrato</SelectItem>
              <SelectItem value="without_contract">Sem Contrato (Avulso)</SelectItem>
              {availableContracts.length > 0 && (
                <>
                  <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase border-t mt-1">
                    Contratos Específicos
                  </div>
                  {availableContracts.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="text-xs">
                      {c.title}
                    </SelectItem>
                  ))}
                </>
              )}
            </SelectContent>
          </Select>

          {/* Filtro por NFS-e */}
          <Select value={nfseFilter} onValueChange={setNfseFilter}>
            <SelectTrigger className="w-40 h-9 text-xs">
              <SelectValue placeholder="NFS-e" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas (NFS-e)</SelectItem>
              <SelectItem value="com_nfse">Com NFS-e registrada</SelectItem>
              <SelectItem value="sem_nfse">Sem NFS-e</SelectItem>
              <SelectItem value="nfse_emitida">NFS-e Emitida</SelectItem>
              <SelectItem value="nfse_cancelada">NFS-e Cancelada</SelectItem>
            </SelectContent>
          </Select>

          {/* Saved Filters */}
          <SavedFiltersMenu
            page="faturas"
            currentFilters={currentFiltersObj}
            onApplyFilter={handleApplySavedFilter}
          />

          {/* Export Button */}
          <ExportDropdown
            onExportCsv={handleExportCsv}
            onExportPrint={handleExportPrint}
            disabled={filteredInvoices.length === 0}
          />
        </div>
      </div>

      {/* Estado de erro amigável quando a requisição falhar (incluindo falha de rede) */}
      {error && (
        <div className="p-6 bg-rose-50 border border-rose-200 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4 animate-fade-in">
          <div className="flex items-center gap-3 text-rose-900">
            <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
              <Ban className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <p className="font-semibold text-sm text-rose-950">
                Não foi possível carregar as faturas.
              </p>
              <p className="text-xs text-rose-700">
                Verifique sua conexão e tente novamente. Seus dados e cobranças continuam seguros.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchInvoices}
            disabled={loading}
            className="border-rose-300 text-rose-800 hover:bg-rose-100 bg-white shrink-0"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Tentando...
              </>
            ) : (
              'Tentar novamente'
            )}
          </Button>
        </div>
      )}

      {/* Table matching SIEG Reference Image layout */}
      <StickyTableContainer className="bg-white rounded-xl shadow-sm border border-slate-200">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead className="w-10 px-3">
                <Checkbox
                  checked={
                    filteredInvoices.length > 0 &&
                    selectedInvoiceIds.size === filteredInvoices.length
                  }
                  onCheckedChange={handleToggleSelectAll}
                  aria-label="Selecionar todas as faturas"
                />
              </TableHead>
              <TableHead className="font-bold text-slate-700">N° Fatura</TableHead>
              <TableHead className="font-bold text-slate-700">Cliente / Beneficiário</TableHead>
              <TableHead className="font-bold text-slate-700">Contrato Vinculado</TableHead>
              <TableHead className="font-bold text-slate-700">Data de Vencimento</TableHead>
              <TableHead className="font-bold text-slate-700">Data do Pagamento</TableHead>
              <TableHead className="font-bold text-slate-700">Cobrança & Envio</TableHead>
              <TableHead className="font-bold text-slate-700">NFS-e</TableHead>
              <TableHead className="font-bold text-slate-700 text-right">Valor</TableHead>
              <TableHead className="font-bold text-slate-700">Status</TableHead>
              <TableHead className="font-bold text-slate-700 text-center">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && filteredInvoices.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center text-slate-400 py-12">
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                    <span>Carregando faturas...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              <>
                {filteredInvoices.map((inv) => {
                  const isSelected = selectedInvoiceIds.has(inv.id)
                  const formattedDueDate = formatBRDate(inv.due_date)
                  const formattedPaidDate = formatBRDate(inv.paid_date)
                  const lateFee = calculateInvoiceLateFee(inv, inv.expand?.contract_id)
                  const hasInter = Boolean(inv.inter_nosso_numero)
                  const hasAsaas = Boolean(
                    inv.asaas_payment_id ||
                    inv.asaas_payment_url ||
                    inv.asaas_identification_field ||
                    inv.asaas_pix_payload,
                  )
                  const hasPayment = hasInter || hasAsaas
                  const providerName = hasInter ? 'Banco Inter' : 'Asaas'
                  const hasSentHistory = Boolean(
                    (Array.isArray(inv.asaas_send_history) && inv.asaas_send_history.length > 0) ||
                    inv.asaas_last_sent_at,
                  )

                  return (
                    <TableRow
                      key={inv.id}
                      className={`hover:bg-slate-50/50 transition-colors ${
                        isSelected ? 'bg-teal-50/40' : ''
                      }`}
                    >
                      <TableCell className="w-10 px-3" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => handleToggleSelectInvoice(inv.id)}
                          aria-label={`Selecionar fatura ${inv.invoice_number || inv.id}`}
                        />
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold text-slate-800">
                        {inv.invoice_number || (inv.id ? `#${inv.id.slice(0, 8)}` : '—')}
                      </TableCell>
                      <TableCell className="font-medium text-slate-800">
                        {inv.expand?.client_id?.name ||
                          inv.expand?.group_id?.name ||
                          'Cliente Geral'}
                      </TableCell>
                      <TableCell>
                        {inv.expand?.contract_id ? (
                          <span
                            className="inline-flex items-center text-xs font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 max-w-[150px] truncate"
                            title={inv.expand?.contract_id?.title || 'Contrato'}
                          >
                            📄 {inv.expand?.contract_id?.title || 'Contrato'}
                          </span>
                        ) : inv.contract_id ? (
                          <span className="text-[11px] text-slate-400 italic">
                            Contrato #{inv.contract_id.slice(0, 7)}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Avulso</span>
                        )}
                      </TableCell>
                      <TableCell className="text-slate-600 font-medium">
                        <div>{formattedDueDate}</div>
                        {lateFee.isOverdue && (
                          <div className="mt-1">
                            <Badge
                              variant="outline"
                              className="text-[10px] bg-rose-50 text-rose-700 border-rose-200"
                            >
                              Em atraso há {lateFee.daysOverdue}{' '}
                              {lateFee.daysOverdue === 1 ? 'dia' : 'dias'}
                            </Badge>
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-slate-600">{formattedPaidDate}</TableCell>
                      <TableCell>
                        {hasPayment ? (
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Badge
                                variant="outline"
                                className={`text-[10px] font-mono gap-1 ${
                                  hasInter
                                    ? 'bg-orange-50 text-orange-800 border-orange-200'
                                    : 'bg-teal-50 text-teal-800 border-teal-200'
                                }`}
                              >
                                <QrCode className="w-3 h-3" />
                                {hasInter ? 'INTER' : inv.asaas_billing_type || 'ASAAS'}
                              </Badge>

                              {inv.status !== 'pago' && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleOpenSend(inv)}
                                  className={`h-6 text-[10px] px-2 gap-1 font-medium ${
                                    hasSentHistory
                                      ? 'border-emerald-300 text-emerald-800 bg-emerald-50/60 hover:bg-emerald-100'
                                      : 'border-blue-300 text-blue-800 bg-blue-50/60 hover:bg-blue-100'
                                  }`}
                                  title={
                                    hasSentHistory
                                      ? 'Reenviar cobrança ao cliente via WhatsApp ou E-mail'
                                      : 'Enviar cobrança ao cliente via WhatsApp ou E-mail'
                                  }
                                >
                                  <Send className="w-2.5 h-2.5" />
                                  {hasSentHistory ? 'Reenviar' : 'Enviar'}
                                </Button>
                              )}
                            </div>

                            {hasSentHistory && inv.asaas_last_sent_channel && (
                              <span className="text-[10px] text-emerald-700 flex items-center gap-0.5">
                                <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                Enviado por{' '}
                                {inv.asaas_last_sent_channel === 'whatsapp' ? 'WhatsApp' : 'E-mail'}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Não gerada</span>
                        )}
                      </TableCell>
                      {/* Coluna NFS-e */}
                      <TableCell>
                        {(() => {
                          const fiscalDoc = getFiscalDocFromInvoice(inv)
                          const fiscalStatus = String(fiscalDoc?.status || '')
                          if (
                            inv.nfse_numero ||
                            (fiscalDoc &&
                              (fiscalStatus === 'processando' || fiscalStatus === 'rejeitada'))
                          ) {
                            return (
                              <div className="flex flex-col gap-1 items-start">
                                {fiscalStatus === 'processando' && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] font-mono gap-1 bg-amber-50 text-amber-800 border-amber-300"
                                  >
                                    <Loader2 className="w-3 h-3 animate-spin text-amber-600" />
                                    NFS-e em processamento
                                  </Badge>
                                )}
                                {fiscalStatus === 'rejeitada' && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] font-mono gap-1 bg-rose-50 text-rose-800 border-rose-300"
                                  >
                                    <FileX2 className="w-3 h-3 text-rose-600" />
                                    NFS-e rejeitada
                                  </Badge>
                                )}
                                {fiscalDoc?.error_message && (
                                  <span
                                    className="text-[10px] text-rose-700 max-w-[180px] truncate"
                                    title={fiscalDoc.error_message}
                                  >
                                    {fiscalDoc.error_message}
                                  </span>
                                )}
                                {inv.nfse_numero ? (
                                  <div className="flex flex-col gap-1 items-start">
                                    <Badge
                                      variant="outline"
                                      className={`text-[10px] font-mono gap-1 ${
                                        inv.nfse_status === 'cancelada'
                                          ? 'bg-rose-50 text-rose-800 border-rose-300'
                                          : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                      }`}
                                    >
                                      {inv.nfse_status === 'cancelada' ? (
                                        <FileX2 className="w-3 h-3 text-rose-600" />
                                      ) : (
                                        <FileCheck2 className="w-3 h-3 text-emerald-600" />
                                      )}
                                      {inv.nfse_status === 'cancelada'
                                        ? `NFS-e ${inv.nfse_numero} (Cancelada)`
                                        : `NFS-e ${inv.nfse_numero}`}
                                    </Badge>
                                    {inv.nfse_data_emissao && (
                                      <span className="text-[10px] text-slate-500">
                                        Emissão: {formatBRDate(inv.nfse_data_emissao)}
                                      </span>
                                    )}
                                  </div>
                                ) : null}
                              </div>
                            )
                          }
                          return null
                        })()}
                        {!inv.nfse_numero &&
                          !(
                            getFiscalDocFromInvoice(inv) &&
                            ['processando', 'rejeitada', 'autorizada'].includes(
                              String(getFiscalDocFromInvoice(inv)?.status || ''),
                            )
                          ) && <span className="text-[11px] text-slate-400 italic">Sem NFS-e</span>}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="font-bold text-slate-800">{fmt(inv.amount)}</div>
                        {lateFee.isOverdue && lateFee.feeAmount > 0 && (
                          <div className="text-[11px] space-y-0.5 mt-0.5 text-right">
                            <span className="text-amber-700 block font-medium">
                              Multa ({lateFee.percent}%): {fmt(lateFee.feeAmount)}
                            </span>
                            <span className="text-rose-700 block font-bold">
                              Total com multa: {fmt(lateFee.totalWithFee)}
                            </span>
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          className="h-7 p-0 px-1 hover:bg-transparent"
                          title="Mudar status (com confirmação)"
                          onClick={() => {
                            setStatusChangeInv(inv)
                            setStatusChangeTarget(inv.status || 'pendente')
                            setStatusChangeReason('')
                          }}
                        >
                          <Badge
                            variant="outline"
                            className={statusConfig[inv.status]?.className || ''}
                          >
                            {statusConfig[inv.status]?.label || inv.status}
                          </Badge>
                        </Button>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex justify-center items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs px-2 border-slate-300 text-slate-700 hover:bg-slate-100"
                            onClick={() => setDetailInv(inv)}
                          >
                            <Eye className="w-3.5 h-3.5 mr-1 text-slate-500" /> Ver Fatura
                          </Button>

                          {/* Item 8: fatura paga ou cancelada não registra NFS-e nova
                              (ver/editar de nota já emitida continua disponível) */}
                          {(inv.nfse_numero || !isClosedStatus(inv.status)) && (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className={`h-7 text-xs px-2 transition-colors ${
                                      inv.nfse_numero
                                        ? inv.nfse_status === 'cancelada'
                                          ? 'border-rose-300 text-rose-800 bg-rose-50/70 hover:bg-rose-100'
                                          : 'border-emerald-300 text-emerald-800 bg-emerald-50/70 hover:bg-emerald-100'
                                        : 'border-teal-300 text-teal-800 bg-teal-50/40 hover:bg-teal-100'
                                    }`}
                                    onClick={() => handleOpenNfse(inv)}
                                  >
                                    {inv.nfse_status === 'cancelada' ? (
                                      <FileX2 className="w-3.5 h-3.5 mr-1 text-rose-600" />
                                    ) : (
                                      <FileCheck2 className="w-3.5 h-3.5 mr-1 text-teal-600" />
                                    )}
                                    {inv.nfse_numero ? 'Ver/Editar NFS-e' : 'Registrar NFS-e'}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                  {inv.nfse_numero
                                    ? `NFS-e Nº ${inv.nfse_numero} vinculada (${inv.nfse_status || 'emitida'}). Clique para visualizar ou editar os dados fiscais.`
                                    : 'A emissão de NFS-e hoje é feita fora do sistema (portal da prefeitura). Clique para registrar manualmente os dados da nota fiscal emitida nesta fatura.'}
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )}

                          {/* Módulo fiscal: emissão/consulta/cancelamento via provedor NFS-e.
                              Fatura paga ou cancelada não oferece emitir (Item 8). */}
                          {!isClosedStatus(inv.status) && (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs px-2 border-violet-300 text-violet-800 bg-violet-50/60 hover:bg-violet-100"
                                    disabled={nfseBusy === `${inv.id}:emitir`}
                                    onClick={() => handleEmitirNfse(inv)}
                                  >
                                    {nfseBusy === `${inv.id}:emitir` ? (
                                      <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin text-violet-600" />
                                    ) : (
                                      <Zap className="w-3.5 h-3.5 mr-1 text-violet-600" />
                                    )}
                                    {nfseBusy === `${inv.id}:emitir`
                                      ? 'Enviando...'
                                      : 'Emitir NFS-e'}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                  Emite a NFS-e desta fatura no provedor configurado (ex.: Focus
                                  NFe). Requer Configurações Fiscais ativas.
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )}

                          {(fiscalDocIdFor(inv) || inv.nfse_numero) && (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs px-2 border-sky-300 text-sky-800 bg-sky-50/60 hover:bg-sky-100"
                                    disabled={nfseBusy === `${inv.id}:consultar`}
                                    onClick={() => handleConsultarNfse(inv)}
                                  >
                                    {nfseBusy === `${inv.id}:consultar` ? (
                                      <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin text-sky-600" />
                                    ) : (
                                      <RefreshCw className="w-3.5 h-3.5 mr-1 text-sky-600" />
                                    )}
                                    {nfseBusy === `${inv.id}:consultar`
                                      ? 'Consultando...'
                                      : 'Consultar status'}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                  Consulta o status da NFS-e no provedor. O sistema também atualiza
                                  automaticamente a cada 15 minutos.
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )}

                          {(fiscalDocIdFor(inv) || inv.nfse_numero) && (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs px-2 border-rose-300 text-rose-800 bg-rose-50/60 hover:bg-rose-100"
                                    disabled={nfseBusy !== null || cancelSubmitting}
                                    onClick={() => handleOpenCancelarNfse(inv)}
                                  >
                                    <Ban className="w-3.5 h-3.5 mr-1 text-rose-600" />
                                    Cancelar NFS-e
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                  Cancela a NFS-e no provedor (justificativa obrigatória de 15 a 255
                                  caracteres).
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )}

                          {/* Item 8: cobrança (Inter/Asaas) só em fatura em aberto */}
                          {!isClosedStatus(inv.status) && (
                            <Button
                              size="sm"
                              variant="outline"
                              className={`h-7 text-xs px-2 transition-colors ${
                                hasInter
                                  ? 'border-orange-300 text-orange-800 bg-orange-50/70 hover:bg-orange-100'
                                  : hasAsaas
                                    ? 'border-teal-300 text-teal-800 bg-teal-50/70 hover:bg-teal-100'
                                    : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                              }`}
                              title={
                                hasInter
                                  ? `Cobrança Banco Inter (${inv.inter_status || 'Gerada'})`
                                  : hasAsaas
                                    ? `Cobrança Asaas (${inv.asaas_payment_status || 'Gerada'})`
                                    : 'Gerar Cobrança (Inter ou Asaas)'
                              }
                              onClick={() => handleOpenAsaas(inv)}
                            >
                              <DollarSign
                                className={`w-3.5 h-3.5 mr-1 ${hasInter ? 'text-orange-600' : 'text-teal-600'}`}
                              />
                              {hasInter ? 'Inter' : hasAsaas ? 'Asaas' : 'Cobrar'}
                            </Button>
                          )}

                          {hasPayment && !isClosedStatus(inv.status) && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs px-2 border-emerald-300 text-emerald-800 bg-emerald-50/50 hover:bg-emerald-100"
                              title={
                                hasSentHistory
                                  ? 'Reenviar Cobrança ao Cliente'
                                  : 'Enviar Cobrança ao Cliente'
                              }
                              onClick={() => handleOpenSend(inv)}
                            >
                              <Send className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                              {hasSentHistory ? 'Reenviar' : 'Enviar'}
                            </Button>
                          )}

                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            title="Editar Fatura"
                            onClick={() => handleEdit(inv)}
                          >
                            <Pencil className="w-3.5 h-3.5 text-slate-500" />
                          </Button>
                          {(inv.status === 'pendente' ||
                            inv.status === 'em_atraso' ||
                            inv.status === 'parcial') && (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-emerald-600 hover:bg-emerald-50"
                                title="Confirmar Pagamento"
                                onClick={() => handlePayClick(inv)}
                                disabled={paying === inv.id}
                              >
                                {paying === inv.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-red-500 hover:bg-red-50"
                                title="Cancelar Fatura (com confirmação e motivo)"
                                onClick={() => handleCancel(inv)}
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
                {filteredInvoices.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center text-slate-400 py-12">
                      {error
                        ? 'Não foi possível carregar as faturas no momento.'
                        : 'Nenhuma fatura encontrada com os filtros selecionados.'}
                    </TableCell>
                  </TableRow>
                )}
              </>
            )}
          </TableBody>
        </Table>
      </StickyTableContainer>

      {/* Invoice Detail Dialog */}
      <Dialog open={!!detailInv} onOpenChange={(v) => !v && setDetailInv(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Detalhes da Fatura / Boleto</DialogTitle>
          </DialogHeader>
          {detailInv && (
            <div className="space-y-4">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">N° Fatura:</span>
                  <span className="font-mono font-bold text-slate-800">
                    {detailInv.invoice_number || `#${detailInv.id}`}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Cliente:</span>
                  <span className="font-medium text-slate-800">
                    {detailInv.expand?.client_id?.name || '-'}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Contrato:</span>
                  <span className="font-medium text-slate-800">
                    {detailInv.expand?.contract_id?.title ||
                      (detailInv.contract_id ? `#${detailInv.contract_id}` : 'Fatura Avulsa')}
                  </span>
                </div>
                {detailInv.expand?.group_id && (
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">Grupo Econômico:</span>
                    <span className="font-medium text-slate-800">
                      {detailInv.expand.group_id.name}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Data de Vencimento:</span>
                  <span className="font-medium">{formatBRDate(detailInv.due_date)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Status Atual:</span>
                  <Badge
                    variant="outline"
                    className={statusConfig[detailInv.status]?.className || ''}
                  >
                    {statusConfig[detailInv.status]?.label}
                  </Badge>
                </div>

                {/* Seção NFS-e no Detalhe da Fatura */}
                <div className="flex justify-between items-center text-sm bg-teal-50/50 p-2.5 rounded-lg border border-teal-200">
                  <div className="space-y-0.5">
                    <span className="text-teal-950 font-semibold block text-xs flex items-center gap-1.5">
                      <FileCheck2 className="w-3.5 h-3.5 text-teal-700" />
                      NFS-e (Nota Fiscal de Serviços):
                    </span>
                    {detailInv.nfse_numero ? (
                      <span className="font-mono text-xs text-teal-800 font-semibold block">
                        Nº {detailInv.nfse_numero}
                        {detailInv.nfse_serie ? ` (Série ${detailInv.nfse_serie})` : ''}
                        {detailInv.nfse_data_emissao
                          ? ` • Emissão: ${formatBRDate(detailInv.nfse_data_emissao)}`
                          : ''}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500 italic block">
                        Nenhuma nota fiscal registrada nesta fatura.
                      </span>
                    )}
                  </div>
                  <Badge
                    variant="outline"
                    className={`text-[11px] font-semibold ${
                      detailInv.nfse_numero
                        ? detailInv.nfse_status === 'cancelada'
                          ? 'bg-rose-100 text-rose-800 border-rose-300'
                          : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-slate-100 text-slate-600 border-slate-300'
                    }`}
                  >
                    {detailInv.nfse_numero
                      ? detailInv.nfse_status === 'cancelada'
                        ? 'NFS-e Cancelada'
                        : 'NFS-e Emitida'
                      : 'Não Registrada'}
                  </Badge>
                </div>
                {detailInv.asaas_payment_id && (
                  <div className="flex justify-between items-center text-sm bg-teal-50/60 p-2 rounded border border-teal-200">
                    <div>
                      <span className="text-teal-900 font-semibold block text-xs">
                        Integração Asaas:
                      </span>
                      <span className="font-mono text-xs text-teal-700">
                        {detailInv.asaas_payment_id}
                      </span>
                    </div>
                    <Badge
                      variant="outline"
                      className="text-[11px] bg-teal-100 text-teal-800 border-teal-300"
                    >
                      {detailInv.asaas_payment_status || 'PENDING'}
                    </Badge>
                  </div>
                )}
                {detailInv.paid_date && (
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">Data do Pagamento:</span>
                    <span className="font-semibold text-emerald-700">
                      {formatBRDate(detailInv.paid_date)}
                    </span>
                  </div>
                )}
              </div>
              <div className="border-t border-slate-200 pt-3">
                <p className="text-sm font-bold text-slate-800 mb-2">Itens da Cobrança</p>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {parseItems(detailInv.items).map((item: InvoiceItem, idx: number) => (
                    <div
                      key={idx}
                      className="flex justify-between items-center text-sm bg-slate-50 rounded p-2 border border-slate-200"
                    >
                      <div>
                        <p className="font-medium text-slate-800">{item.name}</p>
                        {item.description && (
                          <p className="text-xs text-slate-500">{item.description}</p>
                        )}
                      </div>
                      <span className="font-bold text-slate-800">{fmt(item.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex justify-between items-center border-t border-slate-200 pt-3">
                <span className="font-bold text-base text-slate-800">Valor Total</span>
                <span className="font-bold text-xl text-teal-700">{fmt(detailInv.amount)}</span>
              </div>
              {detailInv.inter_nosso_numero && (
                <div className="flex justify-between items-center text-sm bg-orange-50/60 p-2 rounded border border-orange-200">
                  <div>
                    <span className="text-orange-900 font-semibold block text-xs">
                      Integração Banco Inter:
                    </span>
                    <span className="font-mono text-xs text-orange-700">
                      {detailInv.inter_nosso_numero}
                    </span>
                  </div>
                  <Badge
                    variant="outline"
                    className="text-[11px] bg-orange-100 text-orange-800 border-orange-300"
                  >
                    {detailInv.inter_status || 'EMABERTO'}
                  </Badge>
                </div>
              )}
              <div className="pt-2 flex justify-end gap-2 flex-wrap">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-teal-300 text-teal-800 bg-teal-50 hover:bg-teal-100 text-xs"
                  onClick={() => {
                    const current = detailInv
                    setDetailInv(null)
                    handleOpenNfse(current)
                  }}
                >
                  <FileCheck2 className="w-3.5 h-3.5 mr-1 text-teal-700" />
                  {detailInv.nfse_numero ? 'Ver / Editar NFS-e' : 'Registrar NFS-e'}
                </Button>
                <Button
                  size="sm"
                  className={
                    detailInv.inter_nosso_numero
                      ? 'bg-orange-600 hover:bg-orange-700 text-white text-xs'
                      : 'bg-teal-600 hover:bg-teal-700 text-white text-xs'
                  }
                  onClick={() => {
                    const current = detailInv
                    setDetailInv(null)
                    handleOpenAsaas(current)
                  }}
                >
                  <DollarSign className="w-3.5 h-3.5 mr-1" />
                  {detailInv.inter_nosso_numero
                    ? 'Gerenciar Cobrança Inter'
                    : detailInv.asaas_payment_id
                      ? 'Gerenciar Cobrança Asaas'
                      : 'Gerar Cobrança (Inter/Asaas)'}
                </Button>
              </div>{' '}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <InvoiceEditDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        invoice={editInv}
        onSaved={() => {
          load()
          // Editar a fatura pode ter mudado o status (pago <-> pendente/...),
          // o que ativa/desativa a transação de receita vinculada no backend.
          onReload()
        }}
      />

      <GenerateBillingDialog
        open={generateOpen}
        onOpenChange={setGenerateOpen}
        onGenerated={handleGenerateGenerated}
      />

      <CreateInvoiceDialog
        open={createInvoiceOpen}
        onOpenChange={setCreateInvoiceOpen}
        onCreated={() => {
          load()
          onReload()
        }}
      />

      <AsaasPaymentDialog
        open={asaasModalOpen}
        onOpenChange={setAsaasModalOpen}
        invoice={asaasModalInv}
        onSuccess={() => {
          load()
          onReload()
        }}
      />

      {/* Dialog Enviar / Reenviar Cobrança Individual */}
      <SendInvoiceDialog
        open={sendDialogOpen}
        onOpenChange={setSendDialogOpen}
        invoice={sendModalInv}
        onSent={() => {
          load()
          onReload()
        }}
      />

      {/* Dialog de Registro Manual de NFS-e */}
      <NfseRegisterDialog
        open={nfseModalOpen}
        onOpenChange={setNfseModalOpen}
        invoice={nfseModalInv}
        onSaved={() => {
          load()
          onReload()
        }}
      />

      {/* Dialog de Cancelamento de NFS-e (provedor) — justificativa 15–255 */}
      <NfseCancelDialog
        open={!!cancelDocInv}
        onOpenChange={(o) => {
          if (!o) {
            setCancelDocInv(null)
            setCancelDocId(null)
          }
        }}
        onConfirm={handleConfirmCancelarNfse}
        documentoNumero={cancelDocNumero}
        submitting={cancelSubmitting}
      />

      {/* Dialog Envio em Lote de Cobranças */}
      <BulkSendInvoiceDialog
        open={bulkDialogOpen}
        onOpenChange={setBulkDialogOpen}
        selectedInvoices={filteredInvoices.filter((inv) => selectedInvoiceIds.has(inv.id))}
        onCompleted={() => {
          setSelectedInvoiceIds(new Set())
          load()
          onReload()
        }}
      />

      {/* Item 8 (doc 16/12): mudança de status só passa por aqui — confirmação,
          motivo obrigatório no cancelamento (cancel_reason, migration 0134). */}
      <Dialog
        open={!!statusChangeInv}
        onOpenChange={(v) => {
          if (!v) {
            setStatusChangeInv(null)
            setStatusChangeTarget('')
            setStatusChangeReason('')
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-800">
              <CheckCircle2 className="w-5 h-5 text-teal-600" />
              Confirmar mudança de status
            </DialogTitle>
          </DialogHeader>
          {statusChangeInv && (
            <div className="space-y-4 py-1">
              <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Fatura:</span>
                  <span className="font-mono font-bold text-slate-800">
                    {statusChangeInv.invoice_number ||
                      (statusChangeInv.id ? `#${statusChangeInv.id.slice(0, 8)}` : '—')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Cliente:</span>
                  <span className="font-semibold text-slate-800">
                    {statusChangeInv.expand?.client_id?.name || 'Cliente Geral'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Status atual:</span>
                  <Badge
                    variant="outline"
                    className={statusConfig[statusChangeInv.status]?.className || ''}
                  >
                    {statusConfig[statusChangeInv.status]?.label || statusChangeInv.status}
                  </Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Novo status:</span>
                  <Badge
                    variant="outline"
                    className={statusConfig[statusChangeTarget]?.className || ''}
                  >
                    {statusConfig[statusChangeTarget]?.label || statusChangeTarget}
                  </Badge>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="status-change-target"
                  className="text-xs font-semibold text-slate-700"
                >
                  Novo status *
                </Label>
                <Select value={statusChangeTarget} onValueChange={(v) => setStatusChangeTarget(v)}>
                  <SelectTrigger id="status-change-target" className="h-9 text-xs">
                    <SelectValue placeholder="Selecione o novo status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pendente">Pendente</SelectItem>
                    <SelectItem value="em_atraso">Em Atraso</SelectItem>
                    <SelectItem value="parcial">Parcial</SelectItem>
                    <SelectItem value="pago">Pago</SelectItem>
                    <SelectItem value="cancelado">Cancelado</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {statusChangeTarget === 'cancelado' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="status-change-reason"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Motivo do cancelamento *
                    </Label>
                    <span
                      className={`text-[11px] font-semibold ${
                        statusChangeReason.trim() ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      obrigatório
                    </span>
                  </div>
                  <Textarea
                    id="status-change-reason"
                    value={statusChangeReason}
                    onChange={(e) => setStatusChangeReason(e.target.value)}
                    placeholder="Ex.: cliente rescindiu o contrato; fatura emitida em duplicidade..."
                    className="h-20 text-xs"
                    maxLength={500}
                  />
                  {statusChangeTarget === 'cancelado' && !statusChangeReason.trim() && (
                    <p className="text-[11px] text-amber-700">
                      O motivo fica gravado no campo cancel_reason da fatura.
                    </p>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setStatusChangeInv(null)
                    setStatusChangeTarget('')
                    setStatusChangeReason('')
                  }}
                  disabled={statusChanging}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="bg-teal-600 hover:bg-teal-700 text-white"
                  onClick={confirmStatusChange}
                  disabled={
                    statusChanging ||
                    !statusChangeTarget ||
                    (statusChangeTarget === 'cancelado' && !statusChangeReason.trim())
                  }
                >
                  {statusChanging ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                      Aplicando...
                    </>
                  ) : (
                    'Confirmar novo status'
                  )}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal de confirmação de pagamento com multa por atraso */}
      <Dialog open={!!payConfirmInv} onOpenChange={(v) => !v && setPayConfirmInv(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-800">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Confirmar Recebimento de Fatura
            </DialogTitle>
          </DialogHeader>
          {payConfirmInv &&
            (() => {
              const calc = calculateInvoiceLateFee(payConfirmInv, payConfirmInv.expand?.contract_id)
              const finalReceiving = applyLateFeeOnPay ? calc.totalWithFee : calc.originalAmount

              return (
                <div className="space-y-4 py-1">
                  <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Fatura:</span>
                      <span className="font-mono font-bold text-slate-800">
                        {payConfirmInv.invoice_number ||
                          (payConfirmInv.id ? `#${payConfirmInv.id.slice(0, 8)}` : '—')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Cliente:</span>
                      <span className="font-semibold text-slate-800">
                        {payConfirmInv.expand?.client_id?.name || 'Cliente Geral'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Vencimento Original:</span>
                      <span className="font-medium text-slate-700">
                        {formatBRDate(payConfirmInv.due_date)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Valor Original:</span>
                      <span className="font-semibold text-slate-800">
                        {fmt(calc.originalAmount)}
                      </span>
                    </div>
                  </div>

                  {calc.isOverdue && calc.feeAmount > 0 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs text-amber-800 font-semibold">
                        <span>
                          ⚠️ Fatura em atraso há {calc.daysOverdue}{' '}
                          {calc.daysOverdue === 1 ? 'dia' : 'dias'}.
                        </span>
                      </div>

                      <div className="flex items-start gap-2 pt-1">
                        <Checkbox
                          id="apply-late-fee"
                          checked={applyLateFeeOnPay}
                          onCheckedChange={(checked) => {
                            const isChecked = Boolean(checked)
                            setApplyLateFeeOnPay(isChecked)
                            setPayAmountInput(
                              String(isChecked ? calc.totalWithFee : calc.originalAmount),
                            )
                          }}
                          className="mt-0.5"
                        />
                        <Label
                          htmlFor="apply-late-fee"
                          className="text-xs text-slate-800 leading-snug cursor-pointer select-none"
                        >
                          Incluir multa por atraso de <strong>{calc.percent}%</strong> (
                          {fmt(calc.feeAmount)}) — Total sugerido:{' '}
                          <strong>{fmt(calc.totalWithFee)}</strong>
                        </Label>
                      </div>
                    </div>
                  )}

                  {/* Campos mínimos de confirmação de baixa */}
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div className="space-y-1">
                      <Label htmlFor="pay-date" className="text-xs font-semibold text-slate-700">
                        Data do Pagamento *
                      </Label>
                      <Input
                        id="pay-date"
                        type="date"
                        value={payDateInput}
                        onChange={(e) => setPayDateInput(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="pay-method" className="text-xs font-semibold text-slate-700">
                        Forma de Pagamento *
                      </Label>
                      <Select
                        value={payMethodInput}
                        onValueChange={(v: any) => setPayMethodInput(v)}
                      >
                        <SelectTrigger id="pay-method" className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Pix">Pix</SelectItem>
                          <SelectItem value="Boleto">Boleto</SelectItem>
                          <SelectItem value="Transferência">Transferência</SelectItem>
                          <SelectItem value="Dinheiro">Dinheiro</SelectItem>
                          <SelectItem value="Cartão">Cartão</SelectItem>
                          <SelectItem value="Outro">Outro</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <Label htmlFor="pay-amount" className="text-xs font-semibold text-slate-700">
                        Valor Recebido (R$) *
                      </Label>
                      {parseFloat(payAmountInput) <
                        (applyLateFeeOnPay ? calc.totalWithFee : calc.originalAmount) && (
                        <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                          Pagamento Parcial
                        </span>
                      )}
                    </div>
                    <Input
                      id="pay-amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={payAmountInput}
                      onChange={(e) => setPayAmountInput(e.target.value)}
                      placeholder="0,00"
                      className="h-9 text-xs font-semibold"
                    />
                    <p className="text-[11px] text-slate-500">
                      Se o valor recebido for menor que o valor da fatura, a fatura permanecerá com
                      status parcial em aberto.
                    </p>
                  </div>

                  <div className="flex justify-between items-center border-t border-slate-200 pt-3">
                    <span className="font-bold text-sm text-slate-800">Total a liquidar:</span>
                    <span className="font-bold text-xl text-emerald-700">
                      {fmt(parseFloat(payAmountInput) || 0)}
                    </span>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPayConfirmInv(null)}
                      disabled={paying === payConfirmInv.id}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                      onClick={() => executePay(payConfirmInv.id)}
                      disabled={paying === payConfirmInv.id || !payDateInput || !payAmountInput}
                    >
                      {paying === payConfirmInv.id ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                          Processando...
                        </>
                      ) : (
                        'Confirmar Pagamento'
                      )}
                    </Button>
                  </div>
                </div>
              )
            })()}
        </DialogContent>
      </Dialog>
    </div>
  )
}
