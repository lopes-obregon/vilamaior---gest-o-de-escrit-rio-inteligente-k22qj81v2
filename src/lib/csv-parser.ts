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
}

function parseCSVText(text: string): string[][] {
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
      } else if (ch === ',') {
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
  amount: 'amount',
  valor: 'amount',
  type: 'type',
  tipo: 'type',
  date: 'date',
  data: 'date',
  category: 'category',
  categoria: 'category',
}

export function parseTransactionsCSV(text: string): ParsedCSVResult {
  const rawRows = parseCSVText(text)
  if (rawRows.length < 2) {
    return { rows: [], validCount: 0, invalidCount: 0 }
  }

  const headers = rawRows[0].map((h) => FIELD_MAP[h.trim().toLowerCase()] || h.trim().toLowerCase())
  const result: ParsedCSVRow[] = []

  for (let i = 1; i < rawRows.length; i++) {
    const data: Record<string, string> = {}
    rawRows[i].forEach((val, idx) => {
      if (headers[idx]) data[headers[idx]] = val.trim()
    })

    const errors: string[] = []

    if (!data.amount) {
      errors.push('Valor é obrigatório')
    } else {
      const num = parseFloat(data.amount.replace(',', '.'))
      if (isNaN(num) || num < 0) {
        errors.push('Valor inválido')
      } else {
        data.amount = String(num)
      }
    }

    if (!data.type) {
      errors.push('Tipo é obrigatório')
    } else {
      const t = data.type.toLowerCase()
      if (t === 'entrada' || t === 'entradas') {
        data.type = 'entrada'
      } else if (t === 'saida' || t === 'saída' || t === 'saidas' || t === 'saídas') {
        data.type = 'saida'
      } else {
        errors.push('Tipo deve ser "entrada" ou "saida"')
      }
    }

    if (!data.date) {
      errors.push('Data é obrigatória')
    } else {
      const d = new Date(data.date)
      if (isNaN(d.getTime())) {
        errors.push('Data inválida')
      } else {
        data.date = d.toISOString().slice(0, 10)
      }
    }

    if (!data.description) data.description = ''
    if (!data.category) data.category = ''

    result.push({ rowIndex: i, data, errors, valid: errors.length === 0 })
  }

  return {
    rows: result,
    validCount: result.filter((r) => r.valid).length,
    invalidCount: result.filter((r) => !r.valid).length,
  }
}
