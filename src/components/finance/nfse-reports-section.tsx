import { useState, useMemo, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  FileText,
  FileCheck2,
  FileX2,
  Search,
  Calendar,
  Building2,
  TrendingUp,
  Receipt,
  RotateCcw,
  Users,
  Eye,
  ExternalLink,
  ShieldAlert,
  ArrowUpDown,
  BarChart3,
  ListFilter,
} from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip } from 'recharts'
import { StickyTableContainer } from '@/components/finance/sticky-table-container'
import { ExportDropdown } from '@/components/export-dropdown'
import { SavedFiltersMenu } from '@/components/saved-filters-menu'
import { exportToCsv, exportToPrint, type ExportColumn } from '@/lib/export-utils'
import { formatBRDate, toISODate } from '@/lib/date-utils'
import { toast } from 'sonner'
import type { Invoice } from '@/services/invoices'
import {
  calculateNfseReportSummary,
  aggregateNfseByClient,
  aggregateNfseMonthlyTrend,
  getNfseEffectiveDate,
  getNfseEffectiveValue,
  getNfseClientName,
  formatNfseNumber,
  type NfseStatus,
} from '@/services/nfse'
import { NfseRegisterDialog } from '@/components/finance/nfse-register-dialog'

export type PeriodPreset =
  | 'current_month'
  | 'last_month'
  | 'last_90'
  | 'current_year'
  | 'all'
  | 'custom'

interface NfseReportsSectionProps {
  invoices: Invoice[]
  onReload?: () => void
  onNavigateToInvoice?: (invoiceId: string) => void
}

function fmtCurrency(val: number): string {
  const safe = isNaN(val) ? 0 : val
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(safe)
}

function getPeriodRange(preset: PeriodPreset): { start: string; end: string } {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()

  if (preset === 'current_month') {
    const firstDay = new Date(y, m, 1).toISOString().slice(0, 10)
    const lastDay = new Date(y, m + 1, 0).toISOString().slice(0, 10)
    return { start: firstDay, end: lastDay }
  }

  if (preset === 'last_month') {
    const firstDay = new Date(y, m - 1, 1).toISOString().slice(0, 10)
    const lastDay = new Date(y, m, 0).toISOString().slice(0, 10)
    return { start: firstDay, end: lastDay }
  }

  if (preset === 'last_90') {
    const end = now.toISOString().slice(0, 10)
    const past = new Date(now)
    past.setDate(past.getDate() - 90)
    return { start: past.toISOString().slice(0, 10), end }
  }

  if (preset === 'current_year') {
    const firstDay = `${y}-01-01`
    const lastDay = `${y}-12-31`
    return { start: firstDay, end: lastDay }
  }

  // 'all' ou 'custom' padrão vazio
  return { start: '', end: '' }
}

export function NfseReportsSection({
  invoices,
  onReload,
  onNavigateToInvoice,
}: NfseReportsSectionProps) {
  // Filtros
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('current_month')
  const [startDate, setStartDate] = useState<string>(() => getPeriodRange('current_month').start)
  const [endDate, setEndDate] = useState<string>(() => getPeriodRange('current_month').end)
  const [statusFilter, setStatusFilter] = useState<'all' | 'emitida' | 'cancelada'>('all')
  const [search, setSearch] = useState<string>('')
  const [activeTab, setActiveTab] = useState<'lista' | 'clientes' | 'evolucao'>('lista')

  // Diálogo para visualizar / gerenciar nota fiscal existente
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null)
  const [dialogOpen, setDialogOpen] = useState<boolean>(false)

  // Atualizar intervalo ao mudar o preset
  const handlePeriodChange = (val: PeriodPreset) => {
    setPeriodPreset(val)
    if (val !== 'custom') {
      const range = getPeriodRange(val)
      setStartDate(range.start)
      setEndDate(range.end)
    }
  }

  // Filtragem principal: apenas faturas que possuem NFS-e cadastrada (nfse_numero preenchido)
  const allNfseInvoices = useMemo(() => {
    return (invoices || []).filter((inv) =>
      Boolean(inv && inv.nfse_numero && inv.nfse_numero.trim()),
    )
  }, [invoices])

  const filteredInvoices = useMemo(() => {
    return allNfseInvoices.filter((inv) => {
      // 1. Filtro de Período pela data efetiva da NFS-e
      const effDate = getNfseEffectiveDate(inv)
      if (startDate && effDate && effDate < startDate) return false
      if (endDate && effDate && effDate > endDate) return false
      // Se tiver data inicial obrigatória e a nota não tiver nenhuma data, exclui no filtro com data
      if (startDate && !effDate) return false

      // 2. Filtro de Status
      const status = inv.nfse_status === 'cancelada' ? 'cancelada' : 'emitida'
      if (statusFilter !== 'all' && status !== statusFilter) return false

      // 3. Busca por número da nota ou cliente
      if (search.trim()) {
        const q = search.trim().toLowerCase()
        const numero = (inv.nfse_numero || '').toLowerCase()
        const serie = (inv.nfse_serie || '').toLowerCase()
        const faturaNum = (inv.invoice_number || inv.id || '').toLowerCase()
        const clientName = getNfseClientName(inv).toLowerCase()
        const obs = (inv.nfse_observacoes || '').toLowerCase()

        const match =
          numero.includes(q) ||
          serie.includes(q) ||
          faturaNum.includes(q) ||
          clientName.includes(q) ||
          obs.includes(q)

        if (!match) return false
      }

      return true
    })
  }, [allNfseInvoices, startDate, endDate, statusFilter, search])

  // Indicadores consolidados do período
  const summary = useMemo(() => {
    return calculateNfseReportSummary(filteredInvoices)
  }, [filteredInvoices])

  // Agrupamento por cliente
  const clientsData = useMemo(() => {
    return aggregateNfseByClient(filteredInvoices)
  }, [filteredInvoices])

  // Evolução mensal
  const monthlyTrend = useMemo(() => {
    return aggregateNfseMonthlyTrend(filteredInvoices)
  }, [filteredInvoices])

  // Identifica se o relatório abrange mais de um mês para sugerir visualização de evolução
  const spansMultipleMonths = monthlyTrend.length > 1

  // Filtros salvos
  const currentFiltersObj = useMemo(
    () => ({
      periodPreset,
      startDate,
      endDate,
      statusFilter,
      search,
    }),
    [periodPreset, startDate, endDate, statusFilter, search],
  )

  const handleApplySavedFilter = useCallback((filters: Record<string, any>) => {
    if (!filters) return
    if (filters.periodPreset) setPeriodPreset(filters.periodPreset)
    if (filters.startDate !== undefined) setStartDate(filters.startDate)
    if (filters.endDate !== undefined) setEndDate(filters.endDate)
    if (filters.statusFilter) setStatusFilter(filters.statusFilter)
    if (filters.search !== undefined) setSearch(filters.search)
  }, [])

  // Exportação (reutilizando padrão do Financeiro)
  const exportColumns: ExportColumn<Invoice>[] = [
    {
      header: 'Número NFS-e',
      format: (inv) => inv.nfse_numero || '—',
    },
    {
      header: 'Série',
      format: (inv) => inv.nfse_serie || '—',
    },
    {
      header: 'Data Emissão',
      format: (inv) => (inv.nfse_data_emissao ? formatBRDate(inv.nfse_data_emissao) : '—'),
    },
    {
      header: 'Status',
      format: (inv) => (inv.nfse_status === 'cancelada' ? 'Cancelada' : 'Emitida'),
    },
    {
      header: 'Valor NFS-e',
      format: (inv) => fmtCurrency(getNfseEffectiveValue(inv)),
    },
    {
      header: 'Cliente / Beneficiário',
      format: (inv) => getNfseClientName(inv),
    },
    {
      header: 'N° Fatura Vinculada',
      format: (inv) => inv.invoice_number || (inv.id ? `#${inv.id.slice(0, 8)}` : '—'),
    },
    {
      header: 'Observações',
      format: (inv) => inv.nfse_observacoes || '—',
    },
    {
      header: 'Registrado em',
      format: (inv) => (inv.nfse_registrado_em ? formatBRDate(inv.nfse_registrado_em) : '—'),
    },
    {
      header: 'Registrado por',
      format: (inv) => inv.nfse_registrado_por || '—',
    },
  ]

  const handleExportCsv = () => {
    exportToCsv('relatorio_nfse_financeiro', exportColumns, filteredInvoices)
    toast.success('Relatório de NFS-e exportado em CSV com sucesso!')
  }

  const handleExportPrint = () => {
    const summaryHtml = `
      <div style="display:flex; justify-content:space-between; width:100%;">
        <span>Total de Notas: <strong>${summary.totalNotas}</strong> (Emitidas: ${summary.countEmitidas} | Canceladas: ${summary.countCanceladas})</span>
        <span>Faturado Emitido: <strong>${fmtCurrency(summary.totalEmitidas)}</strong></span>
        <span>Ticket Médio: <strong>${fmtCurrency(summary.ticketMedio)}</strong></span>
      </div>
    `
    const periodLabel =
      startDate && endDate
        ? `Período de ${formatBRDate(startDate)} a ${formatBRDate(endDate)}`
        : 'Todos os períodos'

    exportToPrint(
      'Relatório de Notas Fiscais de Serviços (NFS-e)',
      `Demonstrativo fiscal e conciliação de faturamento • ${periodLabel}`,
      exportColumns,
      filteredInvoices,
      summaryHtml,
    )
    toast.success('Relatório de NFS-e impresso/gerado!')
  }

  const handleViewNfse = (inv: Invoice) => {
    setSelectedInvoice(inv)
    setDialogOpen(true)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Header Card */}
      <div className="flex flex-wrap justify-between items-center gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
              <FileCheck2 className="w-6 h-6 text-teal-600" />
              Relatórios de NFS-e
            </h2>
            <Badge
              variant="outline"
              className="bg-teal-50 text-teal-800 border-teal-300 text-xs font-mono"
            >
              Registro Manual
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Acompanhamento gerencial e fiscal das notas emitidas nos portais municipais e vinculadas
            às faturas.
          </p>
        </div>

        <div className="flex gap-2 flex-wrap items-center">
          <SavedFiltersMenu
            page="relatorios_nfse"
            currentFilters={currentFiltersObj}
            onApplyFilter={handleApplySavedFilter}
          />
          <ExportDropdown
            onExportCsv={handleExportCsv}
            onExportPrint={handleExportPrint}
            disabled={filteredInvoices.length === 0}
          />
        </div>
      </div>

      {/* Barra de Filtros e Seleção de Período */}
      <Card className="shadow-xs border-slate-200">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-end gap-3 justify-between">
            {/* Seletor de Período Preset */}
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-600 uppercase flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-slate-400" />
                  Período
                </label>
                <Select
                  value={periodPreset}
                  onValueChange={(val: PeriodPreset) => handlePeriodChange(val)}
                >
                  <SelectTrigger className="w-40 h-9 text-xs">
                    <SelectValue placeholder="Selecione o período" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="current_month">Mês Atual</SelectItem>
                    <SelectItem value="last_month">Mês Anterior</SelectItem>
                    <SelectItem value="last_90">Últimos 90 Dias</SelectItem>
                    <SelectItem value="current_year">Ano Corrente</SelectItem>
                    <SelectItem value="all">Todas as Datas</SelectItem>
                    <SelectItem value="custom">Personalizado</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Data Inicial e Final (customizáveis) */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-600 uppercase">De</label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value)
                    setPeriodPreset('custom')
                  }}
                  className="w-36 h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-600 uppercase">Até</label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value)
                    setPeriodPreset('custom')
                  }}
                  className="w-36 h-9 text-xs"
                />
              </div>

              {/* Filtro por Status da NFS-e */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-600 uppercase flex items-center gap-1">
                  <ListFilter className="w-3 h-3 text-slate-400" />
                  Status
                </label>
                <Select
                  value={statusFilter}
                  onValueChange={(v: 'all' | 'emitida' | 'cancelada') => setStatusFilter(v)}
                >
                  <SelectTrigger className="w-36 h-9 text-xs">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas (Emitidas e Canc.)</SelectItem>
                    <SelectItem value="emitida">Apenas Emitidas</SelectItem>
                    <SelectItem value="cancelada">Apenas Canceladas</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Busca textual por número ou cliente */}
            <div className="w-full sm:w-72 relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Buscar por Nº da nota, cliente ou fatura..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>
          </div>

          {/* Avisos/Limpeza rápida de filtro quando aplicados */}
          {(periodPreset !== 'current_month' || statusFilter !== 'all' || search.trim()) && (
            <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
              <span className="truncate">
                Filtros ativos:{' '}
                <strong className="text-slate-700">
                  {statusFilter !== 'all' ? `Status: ${statusFilter}` : 'Todos os status'}
                </strong>
                {startDate &&
                  endDate &&
                  ` • De ${formatBRDate(startDate)} a ${formatBRDate(endDate)}`}
                {search.trim() && ` • Busca: "${search.trim()}"`}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPeriodPreset('current_month')
                  const r = getPeriodRange('current_month')
                  setStartDate(r.start)
                  setEndDate(r.end)
                  setStatusFilter('all')
                  setSearch('')
                }}
                className="h-7 text-[11px] text-teal-700 hover:text-teal-800 hover:bg-teal-50 px-2"
              >
                <RotateCcw className="w-3 h-3 mr-1" />
                Redefinir Filtros
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Indicadores-Resumo do Período */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Emitidas */}
        <Card className="shadow-xs border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 font-medium truncate">Notas Emitidas</p>
              <p className="text-xl font-bold text-emerald-700">{summary.countEmitidas}</p>
              <span className="text-[10px] text-slate-400">no período</span>
            </div>
          </CardContent>
        </Card>

        {/* Faturado em NFS-e Emitidas */}
        <Card className="shadow-xs border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 font-medium truncate">Faturado Emitido</p>
              <p
                className="text-lg font-bold text-teal-800 truncate"
                title={fmtCurrency(summary.totalEmitidas)}
              >
                {fmtCurrency(summary.totalEmitidas)}
              </p>
              <span className="text-[10px] text-slate-400">soma das notas ativas</span>
            </div>
          </CardContent>
        </Card>

        {/* Ticket Médio */}
        <Card className="shadow-xs border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 font-medium truncate">Ticket Médio</p>
              <p
                className="text-lg font-bold text-blue-800 truncate"
                title={fmtCurrency(summary.ticketMedio)}
              >
                {fmtCurrency(summary.ticketMedio)}
              </p>
              <span className="text-[10px] text-slate-400">por nota emitida</span>
            </div>
          </CardContent>
        </Card>

        {/* Total Canceladas */}
        <Card className="shadow-xs border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-rose-100 text-rose-800 flex items-center justify-center shrink-0">
              <FileX2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 font-medium truncate">Notas Canceladas</p>
              <p className="text-xl font-bold text-rose-700">{summary.countCanceladas}</p>
              <span className="text-[10px] text-slate-400">no período</span>
            </div>
          </CardContent>
        </Card>

        {/* Total Cancelado (R$) */}
        <Card className="shadow-xs border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 font-medium truncate">Valor Cancelado</p>
              <p
                className="text-lg font-bold text-amber-800 truncate"
                title={fmtCurrency(summary.totalCanceladas)}
              >
                {fmtCurrency(summary.totalCanceladas)}
              </p>
              <span className="text-[10px] text-slate-400">estornos/cancelamentos</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Abas de Visualização: Tabela detalhada / Agrupamento por Cliente / Evolução Mensal */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={activeTab === 'lista' ? 'default' : 'outline'}
            onClick={() => setActiveTab('lista')}
            className={
              activeTab === 'lista' ? 'bg-teal-700 hover:bg-teal-800 text-white' : 'text-slate-600'
            }
          >
            <FileText className="w-3.5 h-3.5 mr-1.5" />
            Listagem de Notas ({filteredInvoices.length})
          </Button>

          <Button
            size="sm"
            variant={activeTab === 'clientes' ? 'default' : 'outline'}
            onClick={() => setActiveTab('clientes')}
            className={
              activeTab === 'clientes'
                ? 'bg-teal-700 hover:bg-teal-800 text-white'
                : 'text-slate-600'
            }
          >
            <Users className="w-3.5 h-3.5 mr-1.5" />
            Agrupado por Cliente ({clientsData.length})
          </Button>

          <Button
            size="sm"
            variant={activeTab === 'evolucao' ? 'default' : 'outline'}
            onClick={() => setActiveTab('evolucao')}
            className={
              activeTab === 'evolucao'
                ? 'bg-teal-700 hover:bg-teal-800 text-white'
                : 'text-slate-600'
            }
          >
            <BarChart3 className="w-3.5 h-3.5 mr-1.5" />
            Evolução Mensal {spansMultipleMonths && `(${monthlyTrend.length} meses)`}
          </Button>
        </div>

        <span className="text-xs text-slate-400 hidden sm:inline-block">
          {filteredInvoices.length} registro(s) encontrado(s)
        </span>
      </div>

      {/* CONTEÚDO DA ABA 1: TABELA DETALHADA */}
      {activeTab === 'lista' && (
        <StickyTableContainer className="bg-white rounded-xl shadow-xs border border-slate-200">
          <Table>
            <TableHeader className="bg-slate-50">
              <TableRow>
                <TableHead className="font-bold text-slate-700">NFS-e</TableHead>
                <TableHead className="font-bold text-slate-700">Data de Emissão</TableHead>
                <TableHead className="font-bold text-slate-700">Cliente / Beneficiário</TableHead>
                <TableHead className="font-bold text-slate-700">Fatura Vinculada</TableHead>
                <TableHead className="font-bold text-slate-700">Status</TableHead>
                <TableHead className="font-bold text-slate-700 text-right">Valor NFS-e</TableHead>
                <TableHead className="font-bold text-slate-700 text-center">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredInvoices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-12 text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FileCheck2 className="w-8 h-8 text-slate-300" />
                      <p className="font-medium text-slate-600">
                        Nenhuma NFS-e encontrada para o filtro selecionado.
                      </p>
                      <p className="text-xs text-slate-400 max-w-sm">
                        As notas fiscais são vinculadas às faturas na aba <strong>Faturas</strong>{' '}
                        através da opção de registro manual.
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                filteredInvoices.map((inv) => {
                  const valor = getNfseEffectiveValue(inv)
                  const isCancelada = inv.nfse_status === 'cancelada'
                  const clientName = getNfseClientName(inv)
                  const faturaLabel =
                    inv.invoice_number || (inv.id ? `#${inv.id.slice(0, 8)}` : '—')

                  return (
                    <TableRow key={inv.id} className="hover:bg-slate-50/60 transition-colors">
                      {/* Número e Série da NFS-e */}
                      <TableCell className="font-mono text-xs font-semibold text-slate-800">
                        <div className="flex items-center gap-1.5">
                          <span>{formatNfseNumber(inv.nfse_numero, inv.nfse_serie)}</span>
                        </div>
                      </TableCell>

                      {/* Data de Emissão */}
                      <TableCell className="text-slate-600 text-xs">
                        {inv.nfse_data_emissao ? (
                          formatBRDate(inv.nfse_data_emissao)
                        ) : inv.nfse_registrado_em ? (
                          <span className="text-slate-400 italic">
                            Reg: {formatBRDate(inv.nfse_registrado_em)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </TableCell>

                      {/* Cliente */}
                      <TableCell
                        className="text-xs font-medium text-slate-800 max-w-[220px] truncate"
                        title={clientName}
                      >
                        <div className="flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{clientName}</span>
                        </div>
                      </TableCell>

                      {/* Fatura Vinculada (com navegação opcional) */}
                      <TableCell className="text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[11px] border border-slate-200">
                            {faturaLabel}
                          </span>
                          {onNavigateToInvoice && (
                            <button
                              type="button"
                              onClick={() => onNavigateToInvoice(inv.id)}
                              className="text-teal-700 hover:text-teal-900 hover:underline inline-flex items-center text-[10px] font-medium"
                              title="Abrir detalhes desta fatura"
                            >
                              <ExternalLink className="w-3 h-3 ml-0.5" />
                            </button>
                          )}
                        </div>
                      </TableCell>

                      {/* Status */}
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-semibold gap-1 ${
                            isCancelada
                              ? 'bg-rose-50 text-rose-800 border-rose-300'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          }`}
                        >
                          {isCancelada ? (
                            <FileX2 className="w-3 h-3 text-rose-600" />
                          ) : (
                            <FileCheck2 className="w-3 h-3 text-emerald-600" />
                          )}
                          {isCancelada ? 'Cancelada' : 'Emitida'}
                        </Badge>
                      </TableCell>

                      {/* Valor */}
                      <TableCell className="text-right font-bold text-xs text-slate-800">
                        {fmtCurrency(valor)}
                      </TableCell>

                      {/* Ações */}
                      <TableCell className="text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleViewNfse(inv)}
                          className="h-7 px-2 text-xs text-slate-600 hover:text-teal-800 hover:bg-teal-50"
                          title="Visualizar registro da NFS-e"
                        >
                          <Eye className="w-3.5 h-3.5 mr-1" /> Detalhes
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </StickyTableContainer>
      )}

      {/* CONTEÚDO DA ABA 2: AGRUPAMENTO POR CLIENTE */}
      {activeTab === 'clientes' && (
        <Card className="shadow-xs border-slate-200">
          <CardHeader className="pb-3 border-b border-slate-100">
            <CardTitle className="text-base font-bold text-slate-800 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-600" />
                Faturamento NFS-e Agrupado por Cliente
              </span>
              <span className="text-xs font-normal text-slate-500">
                {clientsData.length} cliente(s) com notas no período
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="font-bold text-slate-700">Cliente / Beneficiário</TableHead>
                  <TableHead className="font-bold text-slate-700 text-center">
                    Notas Emitidas
                  </TableHead>
                  <TableHead className="font-bold text-slate-700 text-center">
                    Notas Canceladas
                  </TableHead>
                  <TableHead className="font-bold text-slate-700 text-right">
                    Valor Cancelado
                  </TableHead>
                  <TableHead className="font-bold text-slate-700 text-right">
                    Total Faturado (Emitido)
                  </TableHead>
                  <TableHead className="font-bold text-slate-700 text-right">
                    % do Período
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {clientsData.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-slate-400">
                      Nenhum cliente com notas fiscais no período selecionado.
                    </TableCell>
                  </TableRow>
                ) : (
                  clientsData.map((item) => {
                    const percent =
                      summary.totalEmitidas > 0
                        ? ((item.totalEmitidas / summary.totalEmitidas) * 100).toFixed(1)
                        : '0.0'

                    return (
                      <TableRow key={item.clientId} className="hover:bg-slate-50/60">
                        <TableCell className="font-medium text-xs text-slate-800">
                          <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-slate-400" />
                            <span>{item.clientName}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-center text-xs text-slate-700 font-semibold">
                          <Badge
                            variant="outline"
                            className="bg-emerald-50 text-emerald-800 border-emerald-200"
                          >
                            {item.countEmitidas}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center text-xs text-slate-700">
                          {item.countCanceladas > 0 ? (
                            <Badge
                              variant="outline"
                              className="bg-rose-50 text-rose-800 border-rose-200"
                            >
                              {item.countCanceladas}
                            </Badge>
                          ) : (
                            <span className="text-slate-400">0</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-xs text-rose-700 font-medium">
                          {item.totalCanceladas > 0 ? fmtCurrency(item.totalCanceladas) : '—'}
                        </TableCell>
                        <TableCell className="text-right text-xs font-bold text-emerald-800">
                          {fmtCurrency(item.totalEmitidas)}
                        </TableCell>
                        <TableCell className="text-right text-xs text-slate-600 font-mono">
                          {percent}%
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* CONTEÚDO DA ABA 3: EVOLUÇÃO MENSAL */}
      {activeTab === 'evolucao' && (
        <Card className="shadow-xs border-slate-200">
          <CardHeader className="pb-3 border-b border-slate-100">
            <CardTitle className="text-base font-bold text-slate-800 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-teal-600" />
                Evolução Mensal de Faturamento em NFS-e
              </span>
              <span className="text-xs font-normal text-slate-500">
                Total faturado por mês de emissão
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-6">
            {monthlyTrend.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                Nenhuma nota fiscal encontrada no período para demonstrar a evolução mensal.
              </div>
            ) : (
              <>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={monthlyTrend}
                      margin={{ top: 10, right: 10, left: 10, bottom: 0 }}
                    >
                      <XAxis dataKey="label" fontSize={11} stroke="#64748b" tickLine={false} />
                      <YAxis
                        fontSize={11}
                        stroke="#64748b"
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                      />
                      <Tooltip
                        formatter={(val: any) => [fmtCurrency(Number(val)), 'Faturado Emitido']}
                        labelFormatter={(label) => `Mês: ${label}`}
                        contentStyle={{
                          backgroundColor: '#ffffff',
                          borderRadius: '8px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey="totalEmitidas"
                        fill="#0d9488"
                        radius={[4, 4, 0, 0]}
                        name="Faturado Emitido"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Tabela de valores mês a mês */}
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead className="font-bold text-slate-700">Mês</TableHead>
                        <TableHead className="font-bold text-slate-700 text-center">
                          Notas Emitidas
                        </TableHead>
                        <TableHead className="font-bold text-slate-700 text-center">
                          Notas Canceladas
                        </TableHead>
                        <TableHead className="font-bold text-slate-700 text-right">
                          Valor Emitido
                        </TableHead>
                        <TableHead className="font-bold text-slate-700 text-right">
                          Valor Cancelado
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {monthlyTrend.map((m) => (
                        <TableRow key={m.yearMonth}>
                          <TableCell className="font-semibold text-xs text-slate-800">
                            {m.label}
                          </TableCell>
                          <TableCell className="text-center text-xs text-slate-700 font-medium">
                            {m.countEmitidas}
                          </TableCell>
                          <TableCell className="text-center text-xs text-slate-700">
                            {m.countCanceladas > 0 ? (
                              <span className="text-rose-600 font-medium">{m.countCanceladas}</span>
                            ) : (
                              '0'
                            )}
                          </TableCell>
                          <TableCell className="text-right text-xs font-bold text-teal-800">
                            {fmtCurrency(m.totalEmitidas)}
                          </TableCell>
                          <TableCell className="text-right text-xs text-rose-700">
                            {m.totalCanceladas > 0 ? fmtCurrency(m.totalCanceladas) : '—'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Diálogo para visualizar / atualizar nota fiscal existente com segurança */}
      {selectedInvoice && (
        <NfseRegisterDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          invoice={selectedInvoice}
          onSaved={() => {
            if (onReload) onReload()
          }}
        />
      )}
    </div>
  )
}
