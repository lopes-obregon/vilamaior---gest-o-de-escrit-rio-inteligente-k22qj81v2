import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import { getTransactions, type Transaction } from '@/services/transactions'
import { api } from '@/services/api'
import { ResetDataDialog } from '@/components/finance/reset-data-dialog'
import { BankingMovements } from '@/components/finance/banking-movements'
import { FixedExpenses } from '@/components/finance/fixed-expenses'
import { CashFlowPanel } from '@/components/finance/cashflow-panel'
import { getInvoices, type Invoice } from '@/services/invoices'
import { ContractRevenues } from '@/components/finance/contract-revenues'
import { FinancialDashboard } from '@/components/finance/financial-dashboard'
import { InvoicesSection } from '@/components/finance/invoices-section'
import { NfseReportsSection } from '@/components/finance/nfse-reports-section'
import { NfseEmissaoDialog } from '@/components/finance/nfse-emissao-dialog'
import { FiscalSettingsDialog } from '@/components/finance/fiscal-settings-dialog'
import { CapitalTransferDialog } from '@/components/finance/capital-transfer-dialog'
import { PendingInvoicesAlert } from '@/components/finance/pending-invoices-alert'
import { Button } from '@/components/ui/button'
import {
  RotateCcw,
  ArrowLeftRight,
  LayoutDashboard,
  TrendingUp,
  FileSpreadsheet,
  ArrowRightLeft,
  CalendarClock,
  FileText,
  Building2,
  ChevronRight,
  SlidersHorizontal,
  FileCheck2,
  Landmark,
  FileSearch,
  FilePlus2,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { getVisibility, saveVisibility, type FinanceVisibility } from '@/services/finance-settings'
import { Component, ReactNode, ErrorInfo } from 'react'

class FinanceErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: ReactNode }) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('FinanceErrorBoundary caught an error:', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 text-center bg-rose-50 border border-rose-200 rounded-2xl space-y-4 my-6">
          <h2 className="text-xl font-bold text-rose-800">
            Ops! Algo deu errado neste módulo financeiro.
          </h2>
          <p className="text-sm text-rose-600 max-w-md mx-auto">
            Ocorreu uma instabilidade pontual ao renderizar os dados financeiros. Seus registros
            estão seguros.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              this.setState({ hasError: false, error: null })
              window.location.reload()
            }}
            className="border-rose-300 text-rose-800 hover:bg-rose-100"
          >
            <RotateCcw className="w-4 h-4 mr-2" /> Recarregar Módulo
          </Button>
        </div>
      )
    }
    return this.props.children
  }
}
import {
  applySmartMappingToTransactions,
  deduplicateTransactions,
} from '@/services/finance-mapping'
import { DuplicatesSection } from '@/components/finance/duplicates-section'
import { Copy, Scale } from 'lucide-react'
// Scale importado acima (lucide) — mantido para Parâmetros Legais.
import LegalParametersSection from '@/components/finance/legal-parameters-section'
import { ExtratoBancarioSection } from '@/components/finance/extrato-bancario-section'
import { TaxConsultationSection } from '@/components/finance/tax-consultation-section'

type NavSection =
  | 'resumo'
  | 'fluxo-caixa'
  | 'faturas'
  | 'relatorios-nfse'
  | 'extrato-bancario'
  | 'movimentacoes'
  | 'contas-fixas'
  | 'contratos'
  | 'duplicatas'
  | 'parametros-legais'
  | 'consulta-tributaria'

const ALL_NAV_ITEMS: Array<{ id: NavSection; label: string; icon: any; category: string }> = [
  { id: 'resumo', label: 'Resumo Geral', icon: LayoutDashboard, category: 'Visão Geral' },
  { id: 'fluxo-caixa', label: 'Fluxo de Caixa (90D)', icon: TrendingUp, category: 'Visão Geral' },
  { id: 'faturas', label: 'Faturas', icon: FileSpreadsheet, category: 'Faturamento' },
  { id: 'relatorios-nfse', label: 'Relatórios NFS-e', icon: FileCheck2, category: 'Fiscal' },
  { id: 'extrato-bancario', label: 'Extrato Bancário (OFX)', icon: Landmark, category: 'Bancário' },
  { id: 'movimentacoes', label: 'Movimentações', icon: ArrowRightLeft, category: 'Bancário' },
  { id: 'contas-fixas', label: 'Contas Fixas', icon: CalendarClock, category: 'Despesas' },
  { id: 'contratos', label: 'Contratos & Receitas', icon: FileText, category: 'Contratos' },
  { id: 'duplicatas', label: 'Duplicatas', icon: Copy, category: 'Manutenção' },
  { id: 'parametros-legais', label: 'Parâmetros Legais', icon: Scale, category: 'Manutenção' },
  {
    id: 'consulta-tributaria',
    label: 'Consulta Tributária',
    icon: FileSearch,
    category: 'Fiscal',
  },
]

export default function Financeiro() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const tabParam = searchParams.get('tab') as NavSection | null
  const tipoParam = searchParams.get('tipo') || undefined
  const periodoParam = searchParams.get('periodo') || undefined
  const statusParam = searchParams.get('status') || undefined
  const contaParam = searchParams.get('conta') || undefined

  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [activeSection, setActiveSection] = useState<NavSection>(() => {
    if (tabParam && ALL_NAV_ITEMS.some((it) => it.id === tabParam)) {
      return tabParam
    }
    return 'resumo'
  })
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [resetOpen, setResetOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [fiscalSettingsOpen, setFiscalSettingsOpen] = useState(false)
  const [nfseEmissaoOpen, setNfseEmissaoOpen] = useState(false)
  const [visibility, setVisibility] = useState<FinanceVisibility>(() => {
    const current = getVisibility()
    // Se o usuário veio direcionado para a aba movimentações, habilitamos para esta sessão
    if (tabParam === 'movimentacoes' && !current.movimentacoes) {
      return { ...current, movimentacoes: true }
    }
    return current
  })
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Atualiza activeSection caso a URL mude com searchParams
  useEffect(() => {
    if (tabParam && ALL_NAV_ITEMS.some((it) => it.id === tabParam)) {
      if (tabParam === 'movimentacoes' && !visibility.movimentacoes) {
        updateVisibility({ ...visibility, movimentacoes: true })
      }
      setActiveSection(tabParam)
    }
  }, [tabParam])

  // Movimentações tab is hidden by default; admin can re-enable from settings.
  const navItems = useMemo(
    () => ALL_NAV_ITEMS.filter((item) => item.id !== 'movimentacoes' || visibility.movimentacoes),
    [visibility.movimentacoes],
  )

  // If the active section becomes hidden (admin toggled it off), fall back.
  useEffect(() => {
    if (activeSection === 'movimentacoes' && !visibility.movimentacoes) {
      setActiveSection('resumo')
    }
  }, [visibility.movimentacoes, activeSection])

  const updateVisibility = (next: FinanceVisibility) => {
    setVisibility(next)
    saveVisibility(next)
  }

  const [invoicesError, setInvoicesError] = useState<string | null>(null)
  const [invoicesLoading, setInvoicesLoading] = useState(false)

  const loadTransactions = useCallback(() => {
    getTransactions()
      .then((raw) => {
        try {
          // 1. Smart description mapping (apenas formatação pura em memória)
          const mapped = applySmartMappingToTransactions(raw || [])
          // 2. Global deduplication (apenas filtro puro em memória)
          const deduped = deduplicateTransactions(mapped)
          setTransactions(deduped)
        } catch (err) {
          console.error('Erro ao processar transações no financeiro:', err)
          setTransactions(Array.isArray(raw) ? raw : [])
        }
      })
      .catch((err) => {
        console.warn('Falha não fatal ao carregar transações:', err)
      })
  }, [])

  const loadUsers = useCallback(() => {
    api
      .getUsers()
      .then(setUsers)
      .catch((err) => {
        console.warn('Falha não fatal ao carregar usuários:', err)
      })
  }, [])

  const loadInvoices = useCallback(() => {
    setInvoicesLoading(true)
    getInvoices()
      .then((res) => {
        setInvoices(Array.isArray(res) ? res : [])
        setInvoicesError(null)
      })
      .catch((err) => {
        console.error('Falha ao carregar faturas no financeiro:', err)
        setInvoicesError(
          'Não foi possível carregar as faturas. Verifique sua conexão e tente novamente.',
        )
      })
      .finally(() => {
        setInvoicesLoading(false)
      })
  }, [])

  const load = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      loadTransactions()
      loadUsers()
      loadInvoices()
    }, 300)
  }, [loadTransactions, loadUsers, loadInvoices])

  useEffect(() => {
    load()
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [load])

  useRealtime('transactions', loadTransactions)
  useRealtime('users', loadUsers)
  useRealtime('invoices', loadInvoices)

  return (
    <FinanceErrorBoundary>
      <div className="space-y-6 animate-fade-in">
        {/* Top Bar Header */}
        <div className="flex flex-wrap justify-between items-center gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-blue-900 text-white flex items-center justify-center font-bold text-xl shadow-md">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">Gestão Financeira & Conta</h1>
              <p className="text-xs text-slate-500">
                Controle completo de movimentações, parcelas recorrentes e faturamento.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setTransferOpen(true)}>
              <ArrowLeftRight className="w-4 h-4 mr-1 text-slate-600" /> Transferência PF/PJ
            </Button>
            {user?.role === 'admin' && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setFiscalSettingsOpen(true)}
                  title="Provedor de NFS-e, município e ambiente de emissão"
                >
                  <FileCheck2 className="w-4 h-4 mr-1 text-slate-600" /> Configurações Fiscais
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSettingsOpen(true)}
                  title="Painel de Visibilidade"
                >
                  <SlidersHorizontal className="w-4 h-4 mr-1 text-slate-600" /> Configurações
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700"
                  onClick={() => setResetOpen(true)}
                >
                  <RotateCcw className="w-4 h-4 mr-1" /> Resetar Dados
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Main Content Layout with SIEG Reference Inspired Side Menu */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Sub-Navigation Sidebar */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-2">
            <div className="px-3 py-2">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Navegação Financeira
              </p>
            </div>

            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon
                const isActive = activeSection === item.id

                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveSection(item.id)}
                    className={cn(
                      'w-full flex items-center justify-between px-3 py-3 rounded-xl text-sm font-medium transition-all',
                      isActive
                        ? 'bg-blue-50 text-blue-900 font-semibold border-l-4 border-blue-900 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <Icon
                        className={cn('w-4 h-4', isActive ? 'text-blue-900' : 'text-slate-400')}
                      />
                      <span>{item.label}</span>
                    </div>
                    {isActive && <ChevronRight className="w-4 h-4 text-blue-900" />}
                  </button>
                )
              })}
            </nav>

            {/* Ação destacada: emitir NFS-e sem precisar navegar até a aba */}
            <div className="pt-3 mt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setNfseEmissaoOpen(true)}
                className="w-full flex items-center justify-center gap-2 px-3 py-3 rounded-xl text-sm font-semibold bg-blue-900 text-white shadow-sm transition-all hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
              >
                <FilePlus2 className="w-4 h-4" aria-hidden="true" />
                <span>Emitir NFS-e</span>
              </button>
            </div>
          </div>

          {/* Main Content Pane */}
          <div className="lg:col-span-9 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
            {activeSection === 'resumo' && (
              <FinanceErrorBoundary>
                <FinancialDashboard
                  transactions={transactions}
                  users={users}
                  pfEnabled={visibility.pf}
                />
              </FinanceErrorBoundary>
            )}

            {activeSection === 'fluxo-caixa' && (
              <FinanceErrorBoundary>
                <CashFlowPanel invoices={invoices} />
              </FinanceErrorBoundary>
            )}

            {activeSection === 'faturas' && (
              <FinanceErrorBoundary>
                <InvoicesSection
                  onReload={load}
                  invoices={invoices}
                  error={invoicesError}
                  loading={invoicesLoading}
                  onRetryInvoices={loadInvoices}
                  onNavigateToNfseReports={() => setActiveSection('relatorios-nfse')}
                />
              </FinanceErrorBoundary>
            )}

            {activeSection === 'relatorios-nfse' && (
              <FinanceErrorBoundary>
                <NfseReportsSection
                  invoices={invoices}
                  onReload={load}
                  onNavigateToInvoice={() => setActiveSection('faturas')}
                />
              </FinanceErrorBoundary>
            )}

            {activeSection === 'extrato-bancario' && (
              <FinanceErrorBoundary>
                <ExtratoBancarioSection onReload={load} />
              </FinanceErrorBoundary>
            )}

            {activeSection === 'movimentacoes' && (
              <FinanceErrorBoundary>
                <BankingMovements
                  transactions={transactions}
                  userId={user?.id}
                  onReload={load}
                  initialType={tipoParam}
                  initialPeriod={periodoParam}
                  initialStatus={statusParam}
                  initialAccount={contaParam}
                />
              </FinanceErrorBoundary>
            )}

            {activeSection === 'contas-fixas' && (
              <FinanceErrorBoundary>
                <FixedExpenses
                  transactions={transactions}
                  userId={user?.id}
                  onReload={load}
                  initialStatus={statusParam}
                  initialPeriod={periodoParam}
                />
              </FinanceErrorBoundary>
            )}

            {activeSection === 'contratos' && (
              <FinanceErrorBoundary>
                <ContractRevenues
                  transactions={transactions}
                  users={users}
                  userId={user?.id}
                  onReload={load}
                />
              </FinanceErrorBoundary>
            )}

            {activeSection === 'duplicatas' && (
              <FinanceErrorBoundary>
                <DuplicatesSection transactions={transactions} onReload={load} />
              </FinanceErrorBoundary>
            )}

            {activeSection === 'parametros-legais' && (
              <FinanceErrorBoundary>
                <LegalParametersSection isVisible={activeSection === 'parametros-legais'} />
              </FinanceErrorBoundary>
            )}

            {activeSection === 'consulta-tributaria' && (
              <FinanceErrorBoundary>
                <TaxConsultationSection />
              </FinanceErrorBoundary>
            )}
          </div>
        </div>

        <PendingInvoicesAlert onViewInvoices={() => setActiveSection('faturas')} />

        <CapitalTransferDialog
          open={transferOpen}
          onOpenChange={setTransferOpen}
          onTransferred={load}
        />
        <ResetDataDialog open={resetOpen} onOpenChange={setResetOpen} onReset={load} />
        <FiscalSettingsDialog open={fiscalSettingsOpen} onOpenChange={setFiscalSettingsOpen} />
        <NfseEmissaoDialog open={nfseEmissaoOpen} onOpenChange={setNfseEmissaoOpen} onDone={load} />

        <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-slate-600" /> Configurações Adicionais
              </DialogTitle>
              <DialogDescription>
                Painel de Visibilidade. Ocultar um recurso não apaga nenhum dado histórico — ele
                apenas esconde a aba/controle da interface. Reative quando desejar.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                <div>
                  <Label htmlFor="vis-mov" className="text-sm font-medium text-slate-800">
                    Aba Movimentações
                  </Label>
                  <p className="text-xs text-slate-500">
                    Exibe a aba "Movimentações" (lançamentos bancários) e permite registrar novos
                    lançamentos bancários. Desativada por padrão.
                  </p>
                </div>
                <Switch
                  id="vis-mov"
                  checked={visibility.movimentacoes}
                  onCheckedChange={(v) => updateVisibility({ ...visibility, movimentacoes: v })}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                <div>
                  <Label htmlFor="vis-pf" className="text-sm font-medium text-slate-800">
                    Contexto PF (Pessoal)
                  </Label>
                  <p className="text-xs text-slate-500">
                    Exibe o seletor "PF (Pessoal)" no Resumo Geral. Desativado por padrão — o
                    contexto PJ (Empresa) é o padrão ativo.
                  </p>
                </div>
                <Switch
                  id="vis-pf"
                  checked={visibility.pf}
                  onCheckedChange={(v) => updateVisibility({ ...visibility, pf: v })}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setSettingsOpen(false)}>
                Concluir
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </FinanceErrorBoundary>
  )
}
