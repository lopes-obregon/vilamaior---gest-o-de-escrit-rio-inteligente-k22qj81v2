// Consulta Tributária — Reforma Tributária (CBS/IBS/IS).
// Fonte dos dados: coleções tax_codes / tax_rates (migration 0140, base Receita Federal).
// Busca única com normalização de acentos e de código (mesma regra do HTML de origem).

import { useState, useEffect, useMemo, useRef } from 'react'
import { pb } from '@/lib/pocketbase/client'
import { Search, Scale } from 'lucide-react'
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
import { ALIQUOTAS_FUNDACAO, anoCorrente } from '@/services/reforma-tributaria'

interface TaxCodeRecord {
  id: string
  kind: string
  code: string
  description: string
  is_is: boolean
  inicio_vigencia: string
  fim_vigencia?: string
}

const KIND_LABELS: Record<string, string> = {
  cclasstrib: 'cClassTrib',
  cst: 'CST',
  ncm: 'NCM',
  nbs: 'NBS',
}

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
  const [rows, setRows] = useState<TaxCodeRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searched, setSearched] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  const runSearch = (q: string) => {
    const norm = sa(q)
    if (norm.length < 2) {
      setRows([])
      setSearched(false)
      return
    }
    setLoading(true)
    setSearched(true)
    setError(null)
    const digits = /^\d/.test(norm)
    const filter = digits
      ? pb.filter('code ~ {:q}', { q: so(q) })
      : pb.filter('description ~ {:q}', { q: norm })
    pb.collection('tax_codes')
      .getList(1, 50, { filter, sort: 'kind,code' })
      .then((res) => {
        setRows(res.items as unknown as TaxCodeRecord[])
        setError(null)
      })
      .catch(() => setError('Falha ao consultar as tabelas tributárias. Tente novamente.'))
      .finally(() => setLoading(false))
  }

  const handleQueryChange = (v: string) => {
    setQuery(v)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => runSearch(v), 300)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (debounceRef.current) clearTimeout(debounceRef.current)
      runSearch(query)
    }
  }

  const grouped = useMemo(() => {
    const byKind: Record<string, TaxCodeRecord[]> = {}
    rows.forEach((r) => {
      byKind[r.kind] = byKind[r.kind] || []
      byKind[r.kind].push(r)
    })
    return byKind
  }, [rows])

  const anoAtual = anoCorrente()
  const aliquotasAno = ALIQUOTAS_FUNDACAO.filter((r) => r.ano === anoAtual)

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
          <div className="flex gap-2 items-center">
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
              aria-describedby="tax-search-help"
            />
            <Button variant="outline" size="sm" onClick={() => runSearch(query)}>
              Buscar
            </Button>
          </div>
          <p id="tax-search-help" className="text-xs text-slate-500">
            Digite ao menos 2 caracteres. Acentos e pontuação do código são ignorados na busca.
          </p>

          {loading && (
            <div className="space-y-2" aria-live="polite">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-2/3" />
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-rose-600">
              {error}
            </p>
          )}

          {!loading && !error && searched && rows.length === 0 && (
            <p className="text-sm text-slate-500" aria-live="polite">
              Nenhum código encontrado para “{query}”.
            </p>
          )}

          {!loading && Object.keys(grouped).length > 0 && (
            <div className="space-y-4">
              {Object.entries(grouped).map(([kind, items]) => (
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
                        {items.map((r) => (
                          <TableRow key={r.id}>
                            <TableCell className="font-mono text-sm">{r.code}</TableCell>
                            <TableCell className="text-sm">{r.description}</TableCell>
                            <TableCell className="text-sm">{r.is_is ? 'Sim' : 'Não'}</TableCell>
                            <TableCell className="text-sm">{r.inicio_vigencia}</TableCell>
                            <TableCell className="text-sm">{r.fim_vigencia || '—'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!searched && !loading && (
            <p className="text-sm text-slate-500">
              Use a busca acima para localizar códigos de CST, cClassTrib, NCM ou NBS com seu
              período de vigência.
            </p>
          )}
        </TabsContent>

        <TabsContent value="aliquotas" className="space-y-4">
          <div className="rounded-lg border border-slate-200 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ano</TableHead>
                  <TableHead>Tributo</TableHead>
                  <TableHead>Alíquota</TableHead>
                  <TableHead>Origem / norma</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ALIQUOTAS_FUNDACAO.map((r) => (
                  <TableRow key={`${r.tributo}-${r.ano}`}>
                    <TableCell className="text-sm font-medium">{r.ano}</TableCell>
                    <TableCell className="text-sm">
                      {r.tributo === 'IBS_ESTADUAL'
                        ? 'IBS (estadual)'
                        : r.tributo === 'IBS_MUNICIPAL'
                          ? 'IBS (municipal)'
                          : r.tributo}
                    </TableCell>
                    <TableCell className="text-sm font-mono">{r.valor.toFixed(2)}%</TableCell>
                    <TableCell className="text-xs text-slate-500">{r.norma}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="text-xs text-slate-500">
            Ano corrente: {anoAtual}.{' '}
            {aliquotasAno.length === 0
              ? 'Nenhuma alíquota geral vigente registrada para este ano.'
              : 'Alíquotas aplicáveis ao ano de vigência corrente.'}
          </p>
          <Badge variant="outline">
            2026 é ano de teste (CBS 0,9% / IBS 0,1% por esfera) — LC 214/2025, art. 348, § 1º
          </Badge>
        </TabsContent>
      </Tabs>
    </div>
  )
}
