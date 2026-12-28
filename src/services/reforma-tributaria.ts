// Fundação local de dados da Reforma Tributária (CBS/IBS/IS), extraída do HTML
// de consulta "reforma-tributaria-consulta" (fonte: Receita Federal, LC 214/2025
// e Lei 15.588/2026). Os valores abaixo são o subconjunto essencial disponível
// offline na fundação local; as tabelas completas de NCM/NBS/cClassTrib vêm de
// importação da base oficial (coleção já estruturada para recebê-las).

export type TaxKind = 'cclasstrib' | 'cst' | 'ncm' | 'nbs'

export interface TaxCodeRow {
  kind: TaxKind
  code: string
  description: string
  is_is: boolean
  extra?: Record<string, unknown> | null
  inicio_vigencia: string
  fim_vigencia?: string | null
}

export interface TaxRateRow {
  tributo: 'CBS' | 'IBS_ESTADUAL' | 'IBS_MUNICIPAL' | 'IS'
  ano: string
  valor: number
  origem?: string | null
  norma?: string | null
}

// Alíquotas gerais por ano (LC 214/2025 + TCU AC 2933/2026). 2026 é ano de
// teste (CBS 0,9%, IBS 0,1% cada esfera); 2027 entra a CBS de referência 11,3%
// (reduzida em 0,1 pp pelo art. 347, exceto combustíveis); IS começa em 2027.
export const ALIQUOTAS_FUNDACAO: Array<
  Omit<TaxRateRow, 'origem' | 'norma'> & {
    origem?: string
    norma?: string
  }
> = [
  { tributo: 'CBS', ano: '2026', valor: 0.9, norma: 'LC 214/2025, art. 346' },
  { tributo: 'IBS_ESTADUAL', ano: '2026', valor: 0.1, norma: 'LC 214/2025, art. 343' },
  { tributo: 'IBS_MUNICIPAL', ano: '2026', valor: 0.1, norma: 'LC 214/2025, art. 344' },
  {
    tributo: 'CBS',
    ano: '2027',
    valor: 11.3,
    norma: 'Referência 2027 (TCU AC 2933/2026); art. 347 reduz 0,1 pp, exceto combustíveis',
  },
]

// Códigos essenciais do regime regular (tributação integral) — fundação local.
export const CODIGOS_FUNDACAO: Array<TaxCodeRow> = [
  {
    kind: 'cclasstrib',
    code: '000001',
    description: 'Tributação integral',
    is_is: false,
    extra: { cst: '000', origem: 'LC 214/2025' },
    inicio_vigencia: '2026-01-01',
  },
  {
    kind: 'cst',
    code: '000',
    description: 'Tributação integral',
    is_is: false,
    extra: { origem: 'LC 214/2025' },
    inicio_vigencia: '2026-01-01',
  },
]

// ---------- Aritmética exata (extraída do HTML: dec() e E10) ----------

export const E10 = 10n ** 10n // 1 em 10 casas decimais

// "1.234,56" | "1234.56" | 1234.56 → BigInt de 10 casas (racionais exatos).
export function dec(value: unknown): bigint {
  let s = String(value ?? '').trim()
  if (s === '') return 0n
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  const neg = s.startsWith('-')
  if (neg) s = s.slice(1)
  const [ip = '', fp = ''] = s.split('.')
  const frac = (fp + '0000000000').slice(0, 10)
  const out = BigInt((ip || '0') + frac)
  return neg ? -out : out
}

// Divide BigInt com arredondamento half-up (mesma regra do HTML).
export function divRound(a: bigint, b: bigint): bigint {
  if (b === 0n) return 0n
  const neg = a < 0n !== b < 0n
  const absA = a < 0n ? -a : a
  const absB = b < 0n ? -b : b
  const q = absA / absB
  const r = absA % absB
  const doubled = r * 2n
  const up = doubled >= absB
  const out = q + (up ? 1n : 0n)
  return neg ? -out : out
}

// BigInt de 10 casas → string "1.234,56" (2 casas, padrão BRL).
export function fmtBRL(v: bigint): string {
  const neg = v < 0n
  const abs = neg ? -v : v
  const ip = abs / E10
  const frac = (abs % E10).toString().padStart(10, '0')
  const cents = frac.slice(0, 2)
  const intPart = ip.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${neg ? '-' : ''}${intPart},${cents}`
}

// ---------- Estimativa de tributos sobre uma base ----------

export interface AliquotasDoAno {
  cbs: number // %
  ibs: number // % (estadual + municipal, quando ambas existem)
  is: number | null // % (null = não vigente no ano)
  ano: string
}

export function aliquotasParaAno(ano: string, rows: TaxRateRow[]): AliquotasDoAno {
  const doAno = rows.filter((r) => r.ano === ano)
  const pick = (t: TaxRateRow['tributo']) => doAno.find((r) => r.tributo === t)?.valor ?? null
  const cbs = pick('CBS')
  const est = pick('IBS_ESTADUAL')
  const mun = pick('IBS_MUNICIPAL')
  const is = pick('IS')
  const ibsParts = [est, mun].filter((v): v is number => v !== null)
  return {
    ano,
    cbs: cbs ?? 0,
    ibs: ibsParts.length ? ibsParts.reduce((a, b) => a + b, 0) : 0,
    is: is ?? null,
  }
}

export interface EstimativaTributaria {
  ano: string
  base: bigint
  cbs: bigint
  ibs: bigint
  is: bigint
  total: bigint
  aliquotas: { cbs: number; ibs: number; is: number | null }
}

// Base e alíquotas em % → BigInt de 10 casas, arredondamento half-up.
export function estimar(base: bigint, ali: AliquotasDoAno): EstimativaTributaria {
  const baseCents = divRound(base, 100000n) // 10 casas → centavos p/ multiplicação
  const cbs = divRound((baseCents * BigInt(Math.round(ali.cbs * 100)) * E10) / 1000000n, 1n)
  const ibs = divRound((baseCents * BigInt(Math.round(ali.ibs * 100)) * E10) / 1000000n, 1n)
  const is =
    ali.is === null
      ? 0n
      : divRound((baseCents * BigInt(Math.round(ali.is * 100)) * E10) / 1000000n, 1n)
  return {
    ano: ali.ano,
    base,
    cbs,
    ibs,
    is,
    total: cbs + ibs + is,
    aliquotas: { cbs: ali.cbs, ibs: ali.ibs, is: ali.is },
  }
}

// Ano corrente no fuso America/Campo_Grande (padrão do sistema).
export function anoCorrente(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Campo_Grande',
    year: 'numeric',
  }).format(new Date())
}
