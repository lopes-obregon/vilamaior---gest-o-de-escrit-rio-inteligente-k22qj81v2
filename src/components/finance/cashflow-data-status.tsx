import { useEffect, useState } from 'react'
import { AlertTriangle, RefreshCw, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { fetchCashFlowTransactions, type CashFlowFetchResult } from '@/services/cashflow-data'
type CashFlowTransaction = CashFlowFetchResult['transactions'][number]
import { getErrorMessage } from '@/lib/pocketbase/errors'

/**
 * Carrega o intervalo de dados necessário ao Fluxo de Caixa diretamente do
 * backend (busca paginada e server-side por período, sem expand) e informa
 * explicitamente a falha — o painel não pode mais renderizar R$ 0,00 como se
 * fosse dado real quando a consulta estoura o timeout do backend.
 */
export function useCashFlowData() {
  const [transactions, setTransactions] = useState<CashFlowTransaction[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    fetchCashFlowTransactions()
      .then((result) => {
        if (cancelled) return
        setTransactions(result.transactions)
      })
      .catch((err) => {
        if (cancelled) return
        // Sem transações, o painel mostra explicitamente a falha (nunca R$ 0,00 engolido).
        setTransactions([])
        setError(getErrorMessage(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloadToken])

  return {
    transactions,
    loading,
    error,
    reload: () => setReloadToken((t) => t + 1),
  }
}

export function CashFlowDataStatus({
  loading,
  error,
  onRetry,
}: {
  loading: boolean
  error: string | null
  onRetry: () => void
}) {
  if (!loading && !error) return null

  return (
    <div
      className={
        error
          ? 'p-4 bg-rose-50 border border-rose-300 rounded-xl flex items-start gap-3 text-rose-900 shadow-xs'
          : 'p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-3 text-slate-700 shadow-xs'
      }
      role={error ? 'alert' : 'status'}
    >
      {error ? (
        <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
      ) : (
        <Loader2 className="w-5 h-5 text-slate-500 shrink-0 mt-0.5 animate-spin" />
      )}
      <div className="space-y-1 min-w-0">
        {error ? (
          <>
            <h4 className="font-semibold text-sm text-rose-950">
              Falha ao carregar movimentações do Fluxo de Caixa
            </h4>
            <p className="text-xs text-rose-800 leading-relaxed break-words">
              A consulta ao banco não retornou os dados ({error}). Os valores exibidos abaixo NÃO
              são reais enquanto a busca não for concluída — tente novamente antes de tomar
              decisões.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={onRetry}
              className="border-rose-300 text-rose-800 hover:bg-rose-100"
            >
              <RefreshCw className="w-4 h-4 mr-1" /> Tentar novamente
            </Button>
          </>
        ) : (
          <p className="text-xs text-slate-600">Carregando movimentações do período…</p>
        )}
      </div>
    </div>
  )
}
