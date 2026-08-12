import { useEffect, useState, useCallback, useRef } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import { getTransactions, type Transaction } from '@/services/transactions'
import { api } from '@/services/api'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ResetDataDialog } from '@/components/finance/reset-data-dialog'
import { BankingMovements } from '@/components/finance/banking-movements'
import { FixedExpenses } from '@/components/finance/fixed-expenses'
import { ContractRevenues } from '@/components/finance/contract-revenues'
import { FinancialDashboard } from '@/components/finance/financial-dashboard'
import { Button } from '@/components/ui/button'
import { RotateCcw, ArrowLeftRight } from 'lucide-react'
import { InvoicesSection } from '@/components/finance/invoices-section'
import { CapitalTransferDialog } from '@/components/finance/capital-transfer-dialog'

export default function Financeiro() {
  const { user } = useAuth()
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
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-slate-800">Financeiro</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setTransferOpen(true)}>
            <ArrowLeftRight className="w-4 h-4 mr-1" /> Transferência PF/PJ
          </Button>
          {user?.role === 'admin' && (
            <Button
              variant="outline"
              className="border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => setResetOpen(true)}
            >
              <RotateCcw className="w-4 h-4 mr-1" /> Resetar Dados
            </Button>
          )}
        </div>
      </div>

      <Tabs defaultValue="dashboard">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="movimentacoes">Movimentações</TabsTrigger>
          <TabsTrigger value="contas-fixas">Contas Fixas</TabsTrigger>
          <TabsTrigger value="contratos">Contratos e Receitas</TabsTrigger>
          <TabsTrigger value="faturas">Faturas</TabsTrigger>
        </TabsList>
        <TabsContent value="dashboard" className="mt-4">
          <FinancialDashboard transactions={transactions} users={users} />
        </TabsContent>
        <TabsContent value="movimentacoes" className="mt-4">
          <BankingMovements transactions={transactions} userId={user?.id} onReload={load} />
        </TabsContent>
        <TabsContent value="contas-fixas" className="mt-4">
          <FixedExpenses transactions={transactions} userId={user?.id} onReload={load} />
        </TabsContent>
        <TabsContent value="contratos" className="mt-4">
          <ContractRevenues
            transactions={transactions}
            users={users}
            userId={user?.id}
            onReload={load}
          />
        </TabsContent>
        <TabsContent value="faturas" className="mt-4">
          <InvoicesSection onReload={load} />
        </TabsContent>
      </Tabs>

      <CapitalTransferDialog
        open={transferOpen}
        onOpenChange={setTransferOpen}
        onTransferred={load}
      />
      <ResetDataDialog open={resetOpen} onOpenChange={setResetOpen} onReset={load} />
    </div>
  )
}
