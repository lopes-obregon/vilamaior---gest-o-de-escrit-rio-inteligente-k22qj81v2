import { useEffect, useState, useCallback, useRef } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import { getTransactions, type Transaction } from '@/services/transactions'
import { api } from '@/services/api'
import { ResetDataDialog } from '@/components/finance/reset-data-dialog'
import { BankingMovements } from '@/components/finance/banking-movements'
import { FixedExpenses } from '@/components/finance/fixed-expenses'
import { ContractRevenues } from '@/components/finance/contract-revenues'
import { FinancialDashboard } from '@/components/finance/financial-dashboard'
import { InvoicesSection } from '@/components/finance/invoices-section'
import { CapitalTransferDialog } from '@/components/finance/capital-transfer-dialog'
import { Button } from '@/components/ui/button'
import {
  RotateCcw,
  ArrowLeftRight,
  LayoutDashboard,
  FileSpreadsheet,
  ArrowRightLeft,
  CalendarClock,
  FileText,
  Building2,
  ChevronRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type NavSection = 'resumo' | 'faturas' | 'movimentacoes' | 'contas-fixas' | 'contratos'

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: any; category: string }> = [
  { id: 'resumo', label: 'Resumo Geral', icon: LayoutDashboard, category: 'Visão Geral' },
  { id: 'faturas', label: 'Faturas Anteriores', icon: FileSpreadsheet, category: 'Faturamento' },
  { id: 'movimentacoes', label: 'Movimentações', icon: ArrowRightLeft, category: 'Bancário' },
  { id: 'contas-fixas', label: 'Contas Fixas', icon: CalendarClock, category: 'Despesas' },
  { id: 'contratos', label: 'Contratos & Receitas', icon: FileText, category: 'Contratos' },
]

export default function Financeiro() {
  const { user } = useAuth()
  const [activeSection, setActiveSection] = useState<NavSection>('resumo')
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [resetOpen, setResetOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>()

  const loadTransactions = useCallback(() => {
    getTransactions()
      .then(setTransactions)
      .catch(() => {})
  }, [])

  const loadUsers = useCallback(() => {
    api
      .getUsers()
      .then(setUsers)
      .catch(() => {})
  }, [])

  const load = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      loadTransactions()
      loadUsers()
    }, 300)
  }, [loadTransactions, loadUsers])

  useEffect(() => {
    load()
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [load])

  useRealtime('transactions', loadTransactions)
  useRealtime('users', loadUsers)

  return (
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
            <Button
              variant="outline"
              size="sm"
              className="border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => setResetOpen(true)}
            >
              <RotateCcw className="w-4 h-4 mr-1" /> Resetar Dados
            </Button>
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
            {NAV_ITEMS.map((item) => {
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
        </div>

        {/* Main Content Pane */}
        <div className="lg:col-span-9 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          {activeSection === 'resumo' && (
            <FinancialDashboard transactions={transactions} users={users} />
          )}

          {activeSection === 'faturas' && <InvoicesSection onReload={load} />}

          {activeSection === 'movimentacoes' && (
            <BankingMovements transactions={transactions} userId={user?.id} onReload={load} />
          )}

          {activeSection === 'contas-fixas' && (
            <FixedExpenses transactions={transactions} userId={user?.id} onReload={load} />
          )}

          {activeSection === 'contratos' && (
            <ContractRevenues
              transactions={transactions}
              users={users}
              userId={user?.id}
              onReload={load}
            />
          )}
        </div>
      </div>

      <CapitalTransferDialog
        open={transferOpen}
        onOpenChange={setTransferOpen}
        onTransferred={load}
      />
      <ResetDataDialog open={resetOpen} onOpenChange={setResetOpen} onReset={load} />
    </div>
  )
}
