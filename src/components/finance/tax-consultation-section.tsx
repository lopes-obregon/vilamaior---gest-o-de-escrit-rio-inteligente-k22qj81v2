// Consulta Tributária — Reforma Tributária (CBS/IBS/IS).
// Fonte dos dados: coleções REAIS tax_codes / tax_rates (migration 0140, base
// Receita Federal) via filtro server-side do PocketBase — nada hardcoded.
// Busca única com normalização de acentos e de código (mesma regra do HTML de
// origem), filtro por tipo (CST/cClassTrib/NCM/NBS) e paginação no servidor
// (NCM/NBS têm milhares de registros — nunca carregar tudo de uma vez).

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import pb from '@/lib/pocketbase/client'
import { Search, Scale, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { anoCorrente } from '@/services/reforma-tributaria'

interface TaxCodeRecord {
  id: string
  kind: string
  code: string
  description: string
  is_is: boolean
  inicio_vigencia: string
  fim_vigencia?: string
}

interface TaxRateRecord {
  id: string
  tributo: 'CBS' | 'IBS_ESTADUAL' | 'IBS_MUNICIPAL' | 'IS'
  ano: string
  valor: number
  origem?: string
  norma?: string
}

const KIND_LABELS: Record<string, string> = {
  cclasstrib: 'cClassTrib',
  cst: 'CST',
  ncm: 'NCM',
  nbs: 'NBS',
}

const KIND_ORDER = ['cst', 'cclasstrib', 'ncm', 'nbs']

const KIND_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Todos os tipos' },
  { value: 'cst', label: 'CST' },
  { value: 'cclasstrib', label: 'cClassTrib' },
  { value: 'ncm', label: 'NCM' },
  { value: 'nbs', label: 'NBS' },
]

const PAGE_SIZE = 50

// Normaliza acentos e deixa minúsculo (mesma regra do HTML de origem).
function sa(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

// Remove zeros à esquerda e pontuação — busca por código.
function so(s: string): string {
  return s.replace(/[.\-\s]/g, '').replace(/^0+/, '') || '0'
}

const hojeISO = new Date().toISOString().slice(0, 10)

export function TaxConsultationSection() {
  const [query, setQuery] = useState('')
  const [kindFilter, setKindFilter] = useState('')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<TaxCodeRecord[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searched, setSearched] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const inputRef = useRef<HTMLInputElement>(null)

  // ---- Alíquotas: dados REAIS da coleção tax_rates ----
  const [rates, setRates] = useState<TaxRateRecord[] | null>(null)
  const [ratesLoading, setRatesLoading] = useState(true)
  const [ratesError, setRatesError] = useState<string | null>(null)

  const loadRates = useCallback(() => {
    setRatesLoading(true)
    setRatesError(null)
    pb.collection('tax_rates')
      .getFullList({ sort: 'ano,tributo', requestKey: 'tax_consult_rates' })
      .then((items) => {
        setRates(items as unknown as TaxRateRecord[])
      })
      .catch(() => {
        setRatesError('Falha ao carregar as alíquotas. Tente novamente.')
      })
      .finally(() => setRatesLoading(false))
  }, [])

  useEffect(() => {
    loadRates()
  }, [loadRates])

  // Busca com filtro no SERVIDOR (PocketBase filter) + paginação server-side.
  const fetchPage = useCallback((q: string, kind: string, targetPage: number) => {
    const norm = sa(q)
    setLoading(true)
    setSearched(true)
    setError(null)
    const filters: string[] = []
    if (kind) {
      filters.push(pb.filter('kind = {:kind}', { kind }))
    }
    if (norm.length >= 2) {
      const digits = /^\d/.test(norm)
      if (digits) {
        filters.push(pb.filter('code ~ {:q}', { q: so(q) }))
      } else {
        filters.push(pb.filter('description ~ {:q}', { q: norm }))
      }
    }
    const filter = filters.length ? filters.join(' && ') : ''
    pb.collection('tax_codes')
      .getList(targetPage, PAGE_SIZE, { filter, sort: 'kind,code', requestKey: null })
      .then((res) => {
        setRows(res.items as unknown as TaxCodeRecord[])
        setTotalItems(res.totalItems)
        setTotalPages(Math.max(1, Math.ceil(res.totalItems / PAGE_SIZE)))
        setError(null)
      })
      .catch(() => setError('Falha ao consultar as tabelas tributárias. Tente novamente.'))
      .finally(() => setLoading(false))
  }, [])

  // Ao abrir a aba: primeira página já carregada (sem busca digitada).
  useEffect(() => {
    fetchPage('', '', 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  const runSearch = (q: string, kind: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    setPage(1)
    fetchPage(q, kind, 1)
  }

  const handleQueryChange = (v: string) => {
    setQuery(v)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => runSearch(v, kindFilter), 300)
  }

  const handleKindChange = (kind: string) => {
    setKindFilter(kind)
    runSearch(query, kind)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      runSearch(query, kindFilter)
    }
  }

  const goToPage = (target: number) => {
    const clamped = Math.min(Math.max(1, target), totalPages)
    setPage(clamped)
    fetchPage(query, kindFilter, clamped)
  }

  const grouped = useMemo(() => {
    const byKind: Record<string, TaxCodeRecord[]> = {}
    rows.forEach((r) => {
      byKind[r.kind] = byKind[r.kind] || []
      byKind[r.kind].push(r)
    })
    return byKind
  }, [rows])

  const kindsPresent = KIND_ORDER.filter((k) => grouped[k])

  const anosRates = useMemo(() => {
    const byAno: Record<string, TaxRateRecord[]> = {}
    ;(rates || []).forEach((r) => {
      byAno[r.ano] = byAno[r.ano] || []
      byAno[r.ano].push(r)
    })
    return Object.entries(byAno).sort(([a], [b]) => a.localeCompare(b))
  }, [rates])

  const anoAtual = anoCorrente()
  const ratesDoAno = (rates || []).filter((r) => r.ano === anoAtual)

  return (
    <div className="space-y-6" data-testid="consulta-tributaria">
      <div>
        <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
          <Scale className="w-5 h-5 text-blue-900" /> Consulta Tributária — Reforma Tributária
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Base de códigos e alíquotas da Receita Federal (LC 214/2025 e Lei 15.588/2026), armazenada
          no sistema. A emissão oficial de NFS-e continua pelo gateway fiscal; a integração direta
          (ADN/SEFAZ) exige certificado A1 e não é suportada nesta plataforma.
        </p>
      </div>

      <Tabs defaultValue="codigos">
        <TabsList>
          <TabsTrigger value="codigos">Códigos (CST / cClassTrib / NCM / NBS)</TabsTrigger>
          <TabsTrigger value="aliquotas">Alíquotas por ano</TabsTrigger>
        </TabsList>

        <TabsContent value="codigos" className="space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            <label htmlFor="tax-search" className="sr-only">
              Buscar código ou descrição
            </label>
            <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            <Input
              id="tax-search"
              ref={inputRef}
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Busque por código (CST, cClassTrib, NCM, NBS) ou descrição — ex.: 000001, tributação integral"
              autoComplete="off"
              className="min-w-[260px] flex-1"
              aria-describedby="tax-search-help"
            />
            <Button variant="outline" size="sm" onClick={() => runSearch(query, kindFilter)}>
              Buscar
            </Button>
          </div>

          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Filtrar por tipo de código"
          >
            {KIND_OPTIONS.map((opt) => (
              <Button
                key={opt.value || 'todos'}
                type="button"
                size="sm"
                variant={kindFilter === opt.value ? 'default' : 'outline'}
                aria-pressed={kindFilter === opt.value}
                onClick={() => handleKindChange(opt.value)}
                className="h-7 px-2.5 text-xs"
              >
                {opt.label}
              </Button>
            ))}
          </div>

          <p id="tax-search-help" className="text-xs text-slate-500">
            Acentos e pontuação do código são ignorados na busca. Resultados paginados no servidor (
            {PAGE_SIZE} por página).
          </p>

          {loading && (
            <div className="space-y-2" aria-live="polite">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-2/3" />
            </div>
          )}

          {error && (
            <div className="flex items-center gap-3" role="alert">
              <p className="text-sm text-rose-600">{error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => fetchPage(query, kindFilter, page)}
              >
                Tentar novamente
              </Button>
            </div>
          )}

          {!loading && !error && searched && rows.length === 0 && (
            <p className="text-sm text-slate-500" aria-live="polite">
              Nenhum código encontrado para “{query}”.
            </p>
          )}

          {!loading && kindsPresent.length > 0 && (
            <div className="space-y-4">
              {kindsPresent.map((kind) => (
                <div key={kind}>
                  <h3 className="text-sm font-semibold text-slate-700 mb-2">
                    {KIND_LABELS[kind] ?? kind}
                  </h3>
                  <div className="rounded-lg border border-slate-200 overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Código</TableHead>
                          <TableHead>Descrição</TableHead>
                          <TableHead>Imposto Seletivo</TableHead>
                          <TableHead>Início da vigência</TableHead>
                          <TableHead>Fim da vigência</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {grouped[kind].map((r) => (
                          <TableRow key={r.id}>
                            <TableCell className="font-mono text-sm">{r.code}</TableCell>
                            <TableCell className="text-sm">{r.description}</TableCell>
                            <TableCell className="text-sm">{r.is_is ? 'Sim' : 'Não'}</TableCell>
                            <TableCell className="text-sm whitespace-nowrap">
                              {r.inicio_vigencia}
                            </TableCell>
                            <TableCell className="text-sm whitespace-nowrap">
                              {r.fim_vigencia || '—'}
                              {r.fim_vigencia && r.fim_vigencia < hojeISO && (
                                <Badge variant="outline" className="ml-2 text-[10px]">
                                  encerrada
                                </Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ))}

              {/* Paginação server-side */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-slate-500">
                    {totalItems} registro{totalItems === 1 ? '' : 's'} — página {page} de{' '}
                    {totalPages}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1 || loading}
                      onClick={() => goToPage(page - 1)}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" /> Anterior
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages || loading}
                      onClick={() => goToPage(page + 1)}
                    >
                      Próxima <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}
              {totalPages === 1 && totalItems > 0 && (
                <p className="text-xs text-slate-500">
                  {totalItems} registro{totalItems === 1 ? '' : 's'}.
                </p>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="aliquotas" className="space-y-4">
          {ratesLoading && (
            <div className="space-y-2" aria-live="polite">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-3/4" />
            </div>
          )}

          {ratesError && !ratesLoading && (
            <div className="flex items-center gap-3" role="alert">
              <p className="text-sm text-rose-600">{ratesError}</p>
              <Button variant="outline" size="sm" onClick={loadRates}>
                Tentar novamente
              </Button>
            </div>
          )}

          {!ratesLoading && !ratesError && anosRates.length === 0 && (
            <p className="text-sm text-slate-500" aria-live="polite">
              Nenhuma alíquota cadastrada nas tabelas do sistema.
            </p>
          )}

          {anosRates.map(([ano, items]) => (
            <div key={ano} className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-700">Vigência {ano}</h3>
              <div className="rounded-lg border border-slate-200 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tributo</TableHead>
                      <TableHead>Alíquota</TableHead>
                      <TableHead>Origem</TableHead>
                      <TableHead>Norma</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="text-sm">
                          {r.tributo === 'IBS_ESTADUAL'
                            ? 'IBS (estadual)'
                            : r.tributo === 'IBS_MUNICIPAL'
                              ? 'IBS (municipal)'
                              : r.tributo}
                        </TableCell>
                        <TableCell className="text-sm font-mono">{r.valor.toFixed(2)}%</TableCell>
                        <TableCell className="text-xs text-slate-500">{r.origem || '—'}</TableCell>
                        <TableCell className="text-xs text-slate-500">{r.norma || '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          ))}

          {!ratesLoading && !ratesError && rates && rates.length > 0 && (
            <p className="text-xs text-slate-500">
              Ano corrente: {anoAtual}.{' '}
              {ratesDoAno.length === 0
                ? 'Nenhuma alíquota geral vigente registrada para este ano.'
                : 'Alíquotas aplicáveis ao ano de vigência corrente.'}
            </p>
          )}
          {!ratesLoading && !ratesError && ratesDoAno.length > 0 && (
            <Badge variant="outline">
              2026 é ano de teste (CBS 0,9% / IBS 0,1% por esfera) — LC 214/2025, art. 348, § 1º
            </Badge>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
