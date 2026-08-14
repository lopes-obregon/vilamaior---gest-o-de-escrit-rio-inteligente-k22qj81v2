export interface ParsedCSVRow {
  rowIndex: number
  data: Record<string, string>
  errors: string[]
  valid: boolean
}

export interface ParsedCSVResult {
  rows: ParsedCSVRow[]
  validCount: number
  invalidCount: number
  detectedFormat: string
}

function detectDelimiter(text: string): string {
  const firstLine = text.split('\n')[0] || ''
  const semicolonCount = (firstLine.match(/;/g) || []).length
  const commaCount = (firstLine.match(/,/g) || []).length
  return semicolonCount > commaCount ? ';' : ','
}

function parseCSVText(text: string): string[][] {
  const delimiter = detectDelimiter(text)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else {
      if (ch === '"') {
        inQuotes = true
      } else if (ch === delimiter) {
        row.push(field)
        field = ''
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++
        row.push(field)
        field = ''
        if (row.some((f) => f.trim())) rows.push(row)
        row = []
      } else {
        field += ch
      }
    }
  }
  if (field || row.length) {
    row.push(field)
    if (row.some((f) => f.trim())) rows.push(row)
  }
  return rows
}

const FIELD_MAP: Record<string, string> = {
  description: 'description',
  descricao: 'description',
  descrição: 'description',
  historico: 'description',
  histórico: 'description',
  'histórico/descrição': 'description',
  'historico/descricao': 'description',
  documento: 'documento',
  'nº documento': 'documento',
  'n. documento': 'documento',
  'no documento': 'documento',
  lancamento: 'description',
  lançamento: 'description',
  detalhes: 'detalhes',
  detalhe: 'detalhes',
  details: 'detalhes',
  'tipo lançamento': 'type',
  'tipo lancamento': 'type',
  'tipo lancto': 'type',
  'tipo de lançamento': 'type',
  'tipo de lancamento': 'type',
  amount: 'amount',
  valor: 'amount',
  type: 'type',
  tipo: 'type',
  date: 'date',
  data: 'date',
  'data mov': 'date',
  'data movimento': 'date',
  'data lanc': 'date',
  'data lançamento': 'date',
  'data balancete': 'date',
  category: 'category',
  categoria: 'category',
  'categoria mcc': 'category',
}

function detectFormat(headers: string[]): string {
  const lower = headers.map((h) => h.trim().toLowerCase())
  if (
    lower.some((h) => h.includes('banco do brasil')) ||
    lower.includes('agência') ||
    lower.includes('agencia')
  ) {
    return 'banco_do_brasil'
  }
  if (lower.some((h) => h.includes('histórico')) || lower.some((h) => h.includes('historico'))) {
    return 'banco_do_brasil'
  }
  if ((lower.includes('lançamento') || lower.includes('lancamento')) && lower.includes('valor')) {
    return 'generic_brazilian'
  }
  if (lower.includes('data') && lower.includes('valor')) {
    return 'generic_brazilian'
  }
  if (lower.includes('date') && lower.includes('amount')) {
    return 'generic_en'
  }
  return 'unknown'
}

function parseBrazilianAmount(raw: string): number | null {
  let valStr = raw.trim()
  if (!valStr) return null

  valStr = valStr.replace(/[^\d,.\-()]/g, '')

  let isNegative = false
  if (valStr.startsWith('-')) {
    isNegative = true
    valStr = valStr.slice(1)
  }
  if (valStr.startsWith('(') && valStr.endsWith(')')) {
    isNegative = true
    valStr = valStr.slice(1, -1)
  }
  if (valStr.endsWith('-')) {
    isNegative = true
    valStr = valStr.slice(0, -1)
  }

  valStr = valStr.trim()

  if (valStr.includes(',') && valStr.includes('.')) {
    valStr = valStr.replace(/\./g, '').replace(',', '.')
  } else if (valStr.includes(',')) {
    valStr = valStr.replace(',', '.')
  }

  const num = parseFloat(valStr)
  if (isNaN(num)) return null
  return isNegative ? -Math.abs(num) : Math.abs(num)
}

function normalizeDate(raw: string): string | null {
  let dStr = raw.trim()
  if (!dStr) return null

  if (dStr.includes('/')) {
    const parts = dStr.split('/')
    if (parts.length >= 3) {
      let year = parts[2].trim()
      let month = parts[1].trim()
      let day = parts[0].trim()
      if (year.length === 2) year = '20' + year
      if (month.length === 1) month = '0' + month
      if (day.length === 1) day = '0' + day
      dStr = `${year}-${month}-${day}`
    }
  }

  const d = new Date(dStr + 'T00:00:00')
  if (isNaN(d.getTime())) return null
  return d.toISOString().slice(0, 10)
}

export function parseTransactionsCSV(text: string): ParsedCSVResult {
  const rawRows = parseCSVText(text)
  if (rawRows.length < 2) {
    return { rows: [], validCount: 0, invalidCount: 0, detectedFormat: 'unknown' }
  }

  let headerIdx = 0
  for (let i = 0; i < Math.min(rawRows.length, 10); i++) {
    const rowStr = rawRows[i].map((c) => c.trim().toLowerCase())
    if (
      rowStr.some((h) => FIELD_MAP[h]) ||
      rowStr.includes('data') ||
      rowStr.includes('date') ||
      rowStr.includes('valor') ||
      rowStr.includes('amount') ||
      rowStr.includes('descrição') ||
      rowStr.includes('description') ||
      rowStr.includes('detalhes') ||
      rowStr.includes('histórico') ||
      rowStr.includes('historico') ||
      rowStr.includes('lançamento') ||
      rowStr.includes('lancamento') ||
      rowStr.includes('tipo lançamento')
    ) {
      headerIdx = i
      break
    }
  }

  const rawHeaders = rawRows[headerIdx].map((h) => h.trim())
  const detectedFormat = detectFormat(rawHeaders)
  const headers = rawHeaders.map((h) => FIELD_MAP[h.trim().toLowerCase()] || h.trim().toLowerCase())
  const result: ParsedCSVRow[] = []

  for (let i = headerIdx + 1; i < rawRows.length; i++) {
    const rawRow = rawRows[i]
    if (rawRow.length === 0 || (rawRow.length === 1 && !rawRow[0].trim())) continue

    const data: Record<string, string> = {}
    rawRow.forEach((val, idx) => {
      if (headers[idx]) data[headers[idx]] = val.trim()
    })

    if (data.detalhes) {
      const parts = [data.description, data.detalhes].filter((p) => p && p.trim())
      data.description = parts.join(' — ')
      delete data.detalhes
    }

    const errors: string[] = []

    if (!data.amount) {
      errors.push('Valor é obrigatório')
    } else {
      const num = parseBrazilianAmount(data.amount)
      if (num === null) {
        errors.push('Valor inválido')
      } else {
        if (!data.type) {
          data.type = num < 0 ? 'saida' : 'entrada'
        }
        data.amount = String(Math.abs(num))
      }
    }

    if (!data.type) {
      errors.push('Tipo é obrigatório')
    } else {
      const t = data.type.toLowerCase().trim()
      if (
        t === 'entrada' ||
        t === 'entradas' ||
        t === 'c' ||
        t === 'credito' ||
        t === 'crédito' ||
        t === 'receita' ||
        t === 'credit'
      ) {
        data.type = 'entrada'
      } else if (
        t === 'saida' ||
        t === 'saída' ||
        t === 'saidas' ||
        t === 'saídas' ||
        t === 'd' ||
        t === 'debito' ||
        t === 'débito' ||
        t === 'debit' ||
        t === 'despesa'
      ) {
        data.type = 'saida'
      } else {
        errors.push('Tipo deve ser "entrada" ou "saida"')
      }
    }

    if (!data.date) {
      errors.push('Data é obrigatória')
    } else {
      const normalized = normalizeDate(data.date)
      if (!normalized) {
        errors.push('Data inválida')
      } else {
        data.date = normalized
      }
    }

    if (!data.description || !data.description.trim()) {
      data.description = 'Sem descrição'
    } else {
      // Apply intelligent description mapping rules (e.g. SANESUL -> Água, ENERGISA -> Energia, VERI -> Veri - sistema)
      const upperDesc = data.description.toUpperCase()
      if (upperDesc.includes('SANESUL')) {
        data.description = 'Água'
        if (!data.category) data.category = 'Custo'
      } else if (upperDesc.includes('ENERGISA')) {
        data.description = 'Energia'
        if (!data.category) data.category = 'Custo'
      } else if (
        upperDesc.includes('VERI SOLUCOES') ||
        upperDesc.includes('VERI SOLUÇÕES') ||
        upperDesc.includes('VERI SOLUCOES TECNOLOGICA') ||
        upperDesc.includes('VERI SOLUÇÕES TECNOLÓGICA') ||
        upperDesc.includes('VERI SOLUCOES TECNOLOGICAS') ||
        upperDesc.includes('VERI SOLUÇÕES TECNOLÓGICAS')
      ) {
        data.description = 'Veri - sistema'
        if (!data.category) data.category = 'Custo'
      }
    }
    if (!data.category) data.category = ''

    result.push({ rowIndex: i, data, errors, valid: errors.length === 0 })
  }

  return {
    rows: result,
    validCount: result.filter((r) => r.valid).length,
    invalidCount: result.filter((r) => !r.valid).length,
    detectedFormat,
  }
}
