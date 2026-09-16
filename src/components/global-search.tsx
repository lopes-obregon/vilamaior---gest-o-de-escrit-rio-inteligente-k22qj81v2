import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search,
  Users,
  FileText,
  FileCheck,
  CheckSquare,
  DollarSign,
  BookOpen,
  Loader2,
  X,
  ExternalLink,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { searchGlobal, GroupedSearchResults } from '@/services/global-search'

const ENTITY_CONFIG = {
  clients: {
    label: 'Clientes',
    icon: Users,
    color: 'text-teal-600 bg-teal-50',
  },
  contracts: {
    label: 'Contratos',
    icon: FileText,
    color: 'text-blue-600 bg-blue-50',
  },
  documents: {
    label: 'Documentos',
    icon: FileCheck,
    color: 'text-amber-600 bg-amber-50',
  },
  tasks: {
    label: 'Tarefas',
    icon: CheckSquare,
    color: 'text-purple-600 bg-purple-50',
  },
  transactions: {
    label: 'Movimentações Financeiras',
    icon: DollarSign,
    color: 'text-emerald-600 bg-emerald-50',
  },
  knowledge_base: {
    label: 'Base de Conhecimento',
    icon: BookOpen,
    color: 'text-indigo-600 bg-indigo-50',
  },
}

export function GlobalSearch() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<GroupedSearchResults>({
    clients: [],
    contracts: [],
    documents: [],
    tasks: [],
    transactions: [],
    knowledge_base: [],
  })

  const containerRef = useRef<HTMLDivElement>(null)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Handle outside click to close dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Debounced search
  useEffect(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)

    if (!query.trim() || query.trim().length < 2) {
      setResults({
        clients: [],
        contracts: [],
        documents: [],
        tasks: [],
        transactions: [],
        knowledge_base: [],
      })
      setLoading(false)
      return
    }

    setLoading(true)
    debounceTimerRef.current = setTimeout(async () => {
      try {
        const res = await searchGlobal(query)
        setResults(res)
        setIsOpen(true)
      } catch (err) {
        console.error('Search error:', err)
      } finally {
        setLoading(false)
      }
    }, 300)

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    }
  }, [query])

  const handleSelect = (url: string) => {
    setIsOpen(false)
    setQuery('')
    navigate(url)
  }

  const totalResults =
    results.clients.length +
    results.contracts.length +
    results.documents.length +
    results.tasks.length +
    results.transactions.length +
    results.knowledge_base.length

  return (
    <div ref={containerRef} className="relative w-full max-w-xs sm:max-w-md">
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <Input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            if (!isOpen && e.target.value.trim().length >= 2) setIsOpen(true)
          }}
          onFocus={() => {
            if (query.trim().length >= 2) setIsOpen(true)
          }}
          placeholder="Busca global (clientes, contratos, docs, tarefas...)"
          className="pl-9 pr-8 h-9 text-xs bg-slate-50 border-slate-200 focus:bg-white rounded-lg"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setIsOpen(false)
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isOpen && query.trim().length >= 2 && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-white rounded-xl shadow-xl border border-slate-200 max-h-[75vh] overflow-y-auto z-50 divide-y divide-slate-100">
          <div className="p-2.5 bg-slate-50 flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>
              {loading ? (
                <span className="flex items-center gap-1 text-blue-700">
                  <Loader2 className="w-3 h-3 animate-spin" /> Pesquisando...
                </span>
              ) : (
                <span>
                  {totalResults} resultado{totalResults !== 1 ? 's' : ''} para "{query}"
                </span>
              )}
            </span>
            <span className="text-[10px] text-slate-400">Esc para fechar</span>
          </div>

          {!loading && totalResults === 0 && (
            <div className="p-6 text-center text-xs text-slate-400">
              Nenhum registro encontrado correspondente ao termo.
            </div>
          )}

          {(Object.keys(results) as Array<keyof GroupedSearchResults>).map((key) => {
            const list = results[key]
            if (list.length === 0) return null
            const config = ENTITY_CONFIG[key]
            const Icon = config.icon

            return (
              <div key={key} className="p-2">
                <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Icon className="w-3.5 h-3.5" />
                  <span>{config.label}</span>
                  <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 rounded-full font-semibold">
                    {list.length}
                  </span>
                </div>
                <div className="space-y-0.5 mt-1">
                  {list.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => handleSelect(item.url)}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 group"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-800 group-hover:text-blue-700 transition-colors truncate">
                          {item.title}
                        </div>
                        {item.subtitle && (
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {item.subtitle}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.badge && (
                          <Badge
                            variant="secondary"
                            className="text-[10px] font-normal px-1.5 py-0 bg-slate-100 text-slate-600 group-hover:bg-blue-50 group-hover:text-blue-800 border-none"
                          >
                            {item.badge}
                          </Badge>
                        )}
                        <ExternalLink className="w-3 h-3 text-slate-300 group-hover:text-blue-600 transition-colors" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
