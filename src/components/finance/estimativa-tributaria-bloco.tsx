// Estimativa tributária (Reforma) — bloco do diálogo "Emitir NFS-e".
// Calcula CBS/IBS/IS sobre o valor da fatura com aritmética exata de inteiros
// (BigInt, 10 casas decimais) extraída do HTML de consulta da Receita Federal.
// É ESTIMATIVA: não substitui o cálculo do provedor fiscal (Focus NFe).

import { useEffect, useState } from 'react'
import { Landmark } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { pb } from '@/lib/pocketbase/client'
import {
  ALIQUOTAS_FUNDACAO,
  aliquotasParaAno,
  anoCorrente,
  dec,
  fmtBRL,
  type TaxRateRow,
  E10,
} from '@/services/reforma-tributaria'

interface Props {
  valor: string // valor da fatura como string ("1234.56" ou "1.234,56")
}

// Multiplica base (ponto fixo de 10 casas) por percentual (%) e arredonda half-up.
// base = V·E10; pctFixed = pct·E10 ⇒ base·pctFixed = V·pct·E10² ⇒ ÷(100·E10) = V·pct/100.
function aplicarPct(base: bigint, pct: number): bigint {
  const pctFixed = dec(pct.toFixed(10))
  return divRoundHalfUp(base * pctFixed, 100n * E10)
}

function divRoundHalfUp(a: bigint, b: bigint): bigint {
  if (b === 0n) return 0n
  const neg = a < 0n !== b < 0n
  const absA = a < 0n ? -a : a
  const absB = b < 0n ? -b : b
  const q = absA / absB
  const r = absA % absB
  const up = r * 2n >= absB
  const out = q + (up ? 1n : 0n)
  return neg ? -out : out
}

export function EstimativaTributariaBloco({ valor }: Props) {
  const [rates, setRates] = useState<TaxRateRow[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    pb.collection('tax_rates')
      .getFullList({ sort: 'ano,tributo' })
      .then((items) => {
        if (!alive) return
        setRates(items as unknown as TaxRateRow[])
      })
      .catch(() => {
        if (!alive) return
        // Fallback: alíquotas da fundação local (mesmos valores da migration 0140).
        setRates(ALIQUOTAS_FUNDACAO as TaxRateRow[])
        setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [])

  const ano = anoCorrente()
  const base = dec(valor)
  const ali = rates ? aliquotasParaAno(ano, rates) : null
  const cbs = ali && base !== 0n ? aplicarPct(base, ali.cbs) : 0n
  const ibs = ali && base !== 0n ? aplicarPct(base, ali.ibs) : 0n
  const is = ali?.is != null && base !== 0n ? aplicarPct(base, ali.is) : 0n
  const total = cbs + ibs + is

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-700 flex items-center gap-2">
          <Landmark className="w-4 h-4 text-blue-900" aria-hidden="true" />
          Estimativa tributária (Reforma)
        </p>
        <Badge variant="outline" className="font-mono text-xs">
          {ano}
        </Badge>
      </div>

      {rates === null && !failed ? (
        <div className="space-y-1" aria-live="polite">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ) : !ali ? (
        <p className="text-xs text-slate-500">
          Alíquotas indisponíveis — não foi possível estimar neste momento.
        </p>
      ) : base === 0n ? (
        <p className="text-xs text-slate-500">
          Informe o valor da fatura para calcular a estimativa.
        </p>
      ) : (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500">Base</dt>
            <dd className="font-mono text-slate-800">{fmtBRL(base)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">CBS ({ali.cbs.toFixed(2)}%)</dt>
            <dd className="font-mono text-slate-800">{fmtBRL(cbs)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">IBS ({ali.ibs.toFixed(2)}%)</dt>
            <dd className="font-mono text-slate-800">{fmtBRL(ibs)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">
              IS {ali.is != null ? `(${ali.is.toFixed(2)}%)` : '(não vigente)'}
            </dt>
            <dd className="font-mono text-slate-800">{fmtBRL(is)}</dd>
          </div>
          <div className="col-span-2 sm:col-span-4 border-t border-slate-200 pt-1">
            <dt className="text-xs text-slate-500">Total estimado</dt>
            <dd className="font-semibold font-mono text-slate-900">{fmtBRL(total)}</dd>
          </div>
        </dl>
      )}

      <p className="text-xs text-slate-500">
        Estimativa conforme a Reforma Tributária — não substitui o cálculo do provedor fiscal.
      </p>
    </div>
  )
}
