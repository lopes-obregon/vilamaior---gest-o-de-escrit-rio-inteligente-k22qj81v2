/**
 * Parser de extrato bancário OFX (SGML e XML) e CSV (data;histórico;valor).
 * 100% frontend — nenhum serviço externo, nenhum upload para terceiros.
 * Saída normalizada: data ISO (AAAA-MM-DD), valor positivo e direção.
 */
import { generateSourceHash } from '@/lib/source-hash'

export interface ParsedBankMovement {
  date: string // ISO AAAA-MM-DD
  description: string
  amount: number // sempre > 0
  direction: 'entrada' | 'saida'
  sourceHash: string
}

export interface ParseStatementResult {
  movements: ParsedBankMovement[]
  skipped: number
  fileName: string
}

function normalizeDescription(desc: string): string {
  return desc
    .replace(/\s+/g, ' ')
    .replace(/\s*-\s*$/, '')
    .trim()
}

/** Converte AAAAMMDD (OFX) ou DD/MM/AAAA, DD-MM-AAAA, AAAA-MM-DD (CSV) para ISO. */
export function parseStatementDate(raw: string): string | null {
  const v = raw.trim()
  let m = /^(\d{4})(\d{2})(\d{2})/.exec(v)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = /^(\d{2})[/\-.](\d{2})[/\-.](\d{4})/.exec(v)
  if (m) return `${m[3]}-${m[2]}-${m[1]}`
  return null
}

/** Aceita 1234.56, -1234,56, "1.234,56", "R$ 1.234,56" — sempre positivo. */
export function parseStatementAmount(raw: string): number | null {
  let v = raw.trim().replace(/[R$\s]/g, '')
  if (!v) return null
  const negative = v.startsWith('-') || v.startsWith('(')
  v = v.replace(/^[-+(]|[-)]+$/g, '')
  let normalized: string
  if (v.includes(',') && v.includes('.')) {
    // o último separador é o decimal
    normalized =
      v.lastIndexOf(',') > v.lastIndexOf('.')
        ? v.replace(/\./g, '').replace(',', '.')
        : v.replace(/,/g, '')
  } else if (v.includes(',')) {
    normalized = v.replace(',', '.')
  } else {
    normalized = v
  }
  const n = Number(normalized)
  if (!isFinite(n)) return null
  return Math.abs(n)
}

function buildMovement(
  date: string,
  description: string,
  amount: number,
): ParsedBankMovement | null {
  if (!date) return null
  const desc = normalizeDescription(description) || '(sem descrição)'
  const hash = generateSourceHash(date, (amount < 0 ? -amount : amount).toFixed(2), desc)
  return {
    date,
    description: desc,
    amount,
    direction: amount < 0 ? 'saida' : 'entrada',
    sourceHash: `ofx:${hash}`,
  }
}

/** Extrai o valor de tags OFX (TRNAMT aceita sinal; DTPOSTED não). */
function tagValue(block: string, tag: string): string | null {
  const re = new RegExp(`<${tag}>\\s*([^<\\r\\n]+)`, 'i')
  const m = re.exec(block)
  return m ? m[1].trim() : null
}

export function parseOfx(content: string): ParseStatementResult {
  const movements: ParsedBankMovement[] = []
  let skipped = 0

  // Blocos de transação (funciona para SGML e XML)
  const blocks = content.split(/<STMTTRN>/i).slice(1)
  for (const block of blocks) {
    const end = block.search(/<\/STMTTRN>/i)
    const body = end >= 0 ? block.slice(0, end) : block

    const dateRaw = tagValue(body, 'DTPOSTED') || ''
    const date = parseStatementDate(dateRaw)
    const amountRaw = tagValue(body, 'TRNAMT') || ''
    const amount = parseStatementAmount(amountRaw)
    const description =
      tagValue(body, 'MEMO') || tagValue(body, 'NAME') || tagValue(body, 'PAYEE') || ''

    if (!date || amount === null || amount === 0) {
      skipped++
      continue
    }
    const mv = buildMovement(date, description, amount)
    if (mv) movements.push(mv)
    else skipped++
  }

  return { movements, skipped, fileName: '' }
}

/**
 * CSV: uma linha por movimentação, colunas data/histórico/valor (ordem livre,
 * cabeçalho opcional). Separador detectado (vírgula, ponto-e-vírgula ou tab).
 */
export function parseStatementCsv(content: string): ParseStatementResult {
  const movements: ParsedBankMovement[] = []
  let skipped = 0
  const lines = content.split(/\r?\n/).filter((l) => l.trim())
  if (lines.length === 0) return { movements, skipped, fileName: '' }

  const sep = [';', '\t', ',']
    .map((s) => ({ s, n: (lines[0].match(new RegExp(`\\${s}`, 'g')) || []).length }))
    .sort((a, b) => b.n - a.n)[0].s

  const rows = lines.map((line) => {
    // split simples respeitando aspas
    const cols: string[] = []
    let cur = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"'
          i++
        } else inQuotes = !inQuotes
      } else if (ch === sep && !inQuotes) {
        cols.push(cur)
        cur = ''
      } else cur += ch
    }
    cols.push(cur)
    return cols.map((c) => c.trim())
  })

  // Detecta as colunas pelo cabeçalho (quando presente)
  const header = rows[0].map((c) => c.toLowerCase())
  const idx = {
    date: header.findIndex((h) => h.includes('data') || h === 'date' || h.includes('posted')),
    desc: header.findIndex(
      (h) =>
        h.includes('histórico') ||
        h.includes('historico') ||
        h.includes('descri') ||
        h === 'memo' ||
        h === 'description',
    ),
    amount: header.findIndex((h) => h.includes('valor') || h === 'value' || h.includes('amount')),
  }
  const hasHeader = idx.date >= 0 && idx.amount >= 0
  const cols = hasHeader ? idx : { date: 0, desc: 1, amount: rows[0].length >= 3 ? 2 : 1 }
  const dataRows = hasHeader ? rows.slice(1) : rows

  for (const row of dataRows) {
    const date = parseStatementDate(row[cols.date] || '')
    const amount = parseStatementAmount(row[cols.amount] || '')
    if (!date || amount === null || amount === 0) {
      skipped++
      continue
    }
    const mv = buildMovement(date, row[cols.desc] || '', amount)
    if (mv) movements.push(mv)
    else skipped++
  }

  return { movements, skipped, fileName: '' }
}

export function parseStatementFile(fileName: string, content: string): ParseStatementResult {
  const isOfx = /\.ofx$/i.test(fileName) || /<OFX>/i.test(content) || /<STMTTRN>/i.test(content)
  const result = isOfx ? parseOfx(content) : parseStatementCsv(content)
  return { ...result, fileName }
}
