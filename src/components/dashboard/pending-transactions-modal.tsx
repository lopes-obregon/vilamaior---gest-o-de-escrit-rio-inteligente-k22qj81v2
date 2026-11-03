import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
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
import {
  Clock,
  Calendar,
  ArrowUpRight,
  ArrowDownLeft,
  ExternalLink,
  RefreshCw,
  Search,
  AlertTriangle,
  Layers,
  CheckCircle2,
} from 'lucide-react'
import { formatBRDate } from '@/lib/date-utils'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/hooks/use-auth'
import { cn } from '@/lib/utils'

export type PendingModalMode = 'overdue' | 'future'

interface PendingTransactionsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: PendingModalMode
  initialCount?: number
  initialTotal?: number
  formatCurrency: (val: unknown) => string
}

interface TransactionItem {
  id: string
  description?: string
  amount?: number
  type?: string
  date?: string
  category?: string
  category_group?: string
  account_type?: string
  paid_date?: string
  is_active?: boolean
}

const PAGE_SIZE = 50

export function PendingTransactionsModal({
  open,
  onOpenChange,
  mode,
  initialCount = 0,
  initialTotal = 0,
  formatCurrency,
}: PendingTransactionsModalProps) {
  const navigate = useNavigate()
  const { canViewFinancial, isOperacional } = useAuth()
  const canSeeFinance = canViewFinancial && !isOperacional

  const [items, setItems] = useState<TransactionItem[]>([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalItems, setTotalItems] = useState(initialCount)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const isOverdue = mode === 'overdue'

  // Debounce da busca
  useEffect(() => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current)
    searchTimeoutRef.current = setTimeout(() => {
      setDebouncedSearch(search.trim())
    }, 300)
    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current)
    }
  }, [search])

  const buildFilter = useCallback(() => {
    const todayStr = new Date().toISOString().slice(0, 10)
    // Mesmo critério do card: SOMENTE conta PJ (pessoal e sem account_type ficam fora).
    const baseFilter = isOverdue
      ? `(is_active = true || is_active = null) && (paid_date = '' || paid_date = null) && type = 'saida' && account_type = 'pj' && date != '' && date <= '${todayStr}'`
      : `(is_active = true || is_active = null) && (paid_date = '' || paid_date = null) && type = 'saida' && account_type = 'pj' && date != '' && date > '${todayStr}'`

    if (debouncedSearch) {
      // Escape safe pocketbase filter string
      const sanitized = debouncedSearch.replace(/["'\\]/g, '')
      return `${baseFilter} && description ~ "${sanitized}"`
    }
    return baseFilter
  }, [isOverdue, debouncedSearch])

  const fetchItems = useCallback(
    async (pageToLoad: number, append: boolean = false) => {
      if (append) {
        setLoadingMore(true)
      } else {
        setLoading(true)
      }

      try {
        const filterStr = buildFilter()
        // Ordenação por descrição + data (facilita muito a visualização de duplicatas contíguas)
        const sortStr = isOverdue ? 'description,-date' : 'date,description'

        const res = await pb
          .collection('transactions')
          .getList<TransactionItem>(pageToLoad, PAGE_SIZE, {
            filter: filterStr,
            sort: sortStr,
            fields: 'id,description,amount,type,date,category,category_group,account_type',
            requestKey: `modal_trans_${mode}_${pageToLoad}_${debouncedSearch}`,
          })

        const safeNewItems = Array.isArray(res.items) ? res.items : []
        if (append) {
          setItems((prev) => [...prev, ...safeNewItems])
        } else {
          setItems(safeNewItems)
          setTotalItems(res.totalItems)
          setTotalPages(res.totalPages)
        }
        setPage(pageToLoad)
      } catch (err) {
        console.warn('[PendingTransactionsModal] Erro ao carregar transações:', err)
        if (!append) setItems([])
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [buildFilter, isOverdue, mode, debouncedSearch],
  )

  // Quando o modal abre ou altera modo/busca, carrega do início
  useEffect(() => {
    if (open) {
      setPage(1)
      fetchItems(1, false)
    } else {
      setItems([])
      setSearch('')
      setDebouncedSearch('')
    }
  }, [open, mode, debouncedSearch, fetchItems])

  const handleLoadMore = () => {
    if (page < totalPages && !loadingMore) {
      fetchItems(page + 1, true)
    }
  }

  // Identifica duplicatas de descrição no lote já carregado
  const descriptionFrequency = useMemo(() => {
    const map = new Map<string, number>()
    items.forEach((item) => {
      const key = (item.description || '').trim().toLowerCase()
      if (key && key !== 'sem descrição') {
        map.set(key, (map.get(key) || 0) + 1)
      }
    })
    return map
  }, [items])

  const handleNavigateToFinance = () => {
    onOpenChange(false)
    const periodoParam = isOverdue ? 'vencidas' : 'futuras'
    navigate(
      `/financeiro?tab=movimentacoes&status=pendente&tipo=saida&periodo=${periodoParam}&conta=pj&origem=dashboard`,
    )
  }

  const safeFormat = (val: unknown) => {
    if (!canSeeFinance) return '••••••'
    return formatCurrency(val)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden bg-white">
        {/* Header */}
        <DialogHeader className="p-6 pb-4 border-b border-slate-100 bg-slate-50/60">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-xs',
                  isOverdue ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-800',
                )}
              >
                {isOverdue ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <Calendar className="w-5 h-5" />
                )}
              </div>
              <div>
                <DialogTitle className="text-xl font-bold text-slate-800">
                  {isOverdue ? 'Contas Vencidas — Detalhamento' : 'Parcelas Futuras — Detalhamento'}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 mt-0.5">
                  {isOverdue
                    ? 'Listagem detalhada das contas vencidas até hoje. Ordenadas por descrição e data para facilitar a identificação de duplicatas.'
                    : 'Listagem detalhada das parcelas futuras agendadas no sistema.'}
                </DialogDescription>
              </div>
            </div>

            {canSeeFinance && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleNavigateToFinance}
                className="shrink-0 border-blue-200 text-blue-800 hover:bg-blue-50 font-semibold gap-1.5 shadow-2xs"
              >
                <span>Ver no Financeiro</span>
                <ExternalLink className="w-3.5 h-3.5 text-blue-700" />
              </Button>
            )}
          </div>

          {/* Cards resumo de contagem e valor */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
            <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-medium text-slate-500">
                  {isOverdue ? 'Qtd. Contas Vencidas' : 'Qtd. Parcelas Futuras'}
                </span>
                <p className="text-lg font-black text-slate-800 leading-tight">
                  {totalItems || initialCount}
                </p>
              </div>
              <Layers className="w-4 h-4 text-slate-400" />
            </div>

            <div
              className={cn(
                'p-3 rounded-lg border shadow-2xs flex items-center justify-between',
                isOverdue
                  ? 'bg-rose-50/50 border-rose-200 text-rose-900'
                  : 'bg-slate-50 border-slate-200 text-slate-900',
              )}
            >
              <div>
                <span className="text-[11px] font-medium text-slate-600">
                  {isOverdue ? 'Valor Total Vencido' : 'Valor Total Futuro'}
                </span>
                <p className="text-lg font-black leading-tight">{safeFormat(initialTotal)}</p>
              </div>
              <Clock className="w-4 h-4 text-slate-400" />
            </div>

            <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-medium text-slate-500">Carregados em tela</span>
                <p className="text-lg font-black text-slate-800 leading-tight">
                  {items.length} de {totalItems}
                </p>
              </div>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
          </div>

          {/* Barra de busca rápida */}
          <div className="relative mt-3">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por descrição (ex: Sieg, Vivo, Aluguel, Sistema)..."
              className="pl-9 h-9 text-xs bg-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
              >
                Limpar
              </button>
            )}
          </div>
        </DialogHeader>

        {/* Content list */}
        <div className="flex-1 overflow-y-auto p-6 space-y-2.5 divide-y divide-slate-100">
          {loading && items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <RefreshCw className="w-6 h-6 text-slate-400 animate-spin mx-auto" />
              <p className="text-xs text-slate-500 font-medium">
                Carregando registros de contas pendentes...
              </p>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">Nenhum registro encontrado</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                {debouncedSearch
                  ? `Nenhuma conta correspondente à busca "${debouncedSearch}".`
                  : isOverdue
                    ? 'Nenhuma conta vencida pendente no momento.'
                    : 'Nenhuma parcela futura agendada no momento.'}
              </p>
            </div>
          ) : (
            items.map((tx, idx) => {
              const isEntrada = tx?.type === 'entrada'
              const rawAmt = tx?.amount
              const parsedAmt = typeof rawAmt === 'number' ? rawAmt : Number(rawAmt)
              const amtNum = !isNaN(parsedAmt) && isFinite(parsedAmt) ? parsedAmt : 0
              const desc = tx?.description?.trim() || 'Sem descrição'
              const dateFormatted = tx?.date ? formatBRDate(tx.date) : 'Data não informada'
              const category = tx?.category || tx?.category_group || 'Geral'
              // Todo o conjunto listado é PJ (filtro PJ aplicado na consulta);
              // mostra "PJ" também para registros legados sem account_type preenchido.
              const accountType = tx?.account_type === 'pessoal' ? 'PF' : 'PJ'

              const cleanDesc = desc.toLowerCase()
              const occurrences = descriptionFrequency.get(cleanDesc) || 1
              const hasPossibleDuplicates = occurrences > 1

              return (
                <div
                  key={tx.id || `${idx}-${desc}`}
                  className="pt-2.5 first:pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-lg hover:bg-slate-50/80 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {/* Indicativo Entrada/Saída */}
                    <div
                      className={cn(
                        'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5',
                        isEntrada
                          ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                          : 'bg-rose-50 text-rose-600 border border-rose-200',
                      )}
                      title={isEntrada ? 'Entrada' : 'Saída'}
                    >
                      {isEntrada ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-slate-800 break-words">
                          {desc}
                        </span>

                        {hasPossibleDuplicates && (
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 bg-amber-50 text-amber-800 border-amber-300 font-semibold"
                            title={`Esta descrição aparece ${occurrences} vezes neste lote de conferência.`}
                          >
                            {occurrences}x duplicata provável
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-500">
                        <span className="font-medium text-slate-700 flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          Venc.: {dateFormatted}
                        </span>
                        <span>&bull;</span>
                        <Badge
                          variant="secondary"
                          className={cn(
                            'text-[10px] px-1.5 py-0',
                            isEntrada
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800',
                          )}
                        >
                          {isEntrada ? 'Entrada' : 'Saída'}
                        </Badge>
                        <span>&bull;</span>
                        <span className="text-slate-400">{category}</span>
                        <span>&bull;</span>
                        <span className="text-[11px] font-semibold text-slate-600">
                          Conta {accountType}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Valor */}
                  <div className="text-left sm:text-right shrink-0 pl-11 sm:pl-0">
                    <span
                      className={cn(
                        'text-sm font-bold',
                        isEntrada ? 'text-emerald-700' : 'text-slate-800',
                      )}
                    >
                      {safeFormat(amtNum)}
                    </span>
                    <p className="text-[10px] text-slate-400">Pendente de quitação</p>
                  </div>
                </div>
              )
            })
          )}

          {/* Botão carregar mais */}
          {page < totalPages && (
            <div className="pt-4 pb-2 text-center">
              <Button
                variant="outline"
                size="sm"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="w-full sm:w-auto px-6 h-9 text-xs border-slate-300 text-slate-700 hover:bg-slate-100 shadow-2xs"
              >
                {loadingMore ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 mr-2 animate-spin text-slate-500" />
                    Carregando próximos 50 registros...
                  </>
                ) : (
                  <>
                    Carregar mais 50 registros ({items.length} de {totalItems})
                  </>
                )}
              </Button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>
              Mostrando <strong>{items.length}</strong> de <strong>{totalItems}</strong> registros
            </span>
            {isOverdue && (
              <span className="hidden sm:inline text-slate-400">
                &bull; Backlog pronto para conferência antes da limpeza
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {canSeeFinance && (
              <Button
                size="sm"
                variant="ghost"
                onClick={handleNavigateToFinance}
                className="text-xs text-blue-800 hover:text-blue-950 font-medium"
              >
                Abrir Financeiro filtrado &rarr;
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              Fechar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
