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
  historico: 'description',
  histórico: 'description',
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

  let headerIdx = 0
  for (let i = 0; i < Math.min(rawRows.length, 10); i++) {
    const rowStr = rawRows[i].map((c) => c.trim().toLowerCase())
    if (
      rowStr.includes('data') ||
      rowStr.includes('date') ||
      rowStr.includes('valor') ||
      rowStr.includes('amount') ||
      rowStr.includes('descrição') ||
      rowStr.includes('description') ||
      rowStr.includes('histórico')
    ) {
      headerIdx = i
      break
    }
  }

  const headers = rawRows[headerIdx].map(
    (h) => FIELD_MAP[h.trim().toLowerCase()] || h.trim().toLowerCase(),
  )
  const result: ParsedCSVRow[] = []

  for (let i = headerIdx + 1; i < rawRows.length; i++) {
    if (rawRows[i].length === 0 || (rawRows[i].length === 1 && !rawRows[i][0].trim())) continue

    const data: Record<string, string> = {}
    rawRows[i].forEach((val, idx) => {
      if (headers[idx]) data[headers[idx]] = val.trim()
    })

    const errors: string[] = []

    if (!data.amount) {
      errors.push('Valor é obrigatório')
    } else {
      let valStr = data.amount.replace(/\s/g, '')
      if (valStr.includes(',')) {
        valStr = valStr.replace(/\./g, '').replace(',', '.')
      }
      const num = parseFloat(valStr)
      if (isNaN(num)) {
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
      const t = data.type.toLowerCase()
      if (t === 'entrada' || t === 'entradas' || t === 'c' || t === 'crédito' || t === 'credito') {
        data.type = 'entrada'
      } else if (
        t === 'saida' ||
        t === 'saída' ||
        t === 'saidas' ||
        t === 'saídas' ||
        t === 'd' ||
        t === 'débito' ||
        t === 'debito'
      ) {
        data.type = 'saida'
      } else {
        errors.push('Tipo deve ser "entrada" ou "saida"')
      }
    }

    if (!data.date) {
      errors.push('Data é obrigatória')
    } else {
      let dStr = data.date
      if (dStr.includes('/')) {
        const parts = dStr.split('/')
        if (parts.length >= 3) {
          let year = parts[2]
          if (year.length === 2) year = '20' + year
          dStr = `${year}-${parts[1]}-${parts[0]}`
        }
      }
      const d = new Date(dStr)
      if (isNaN(d.getTime())) {
        errors.push('Data inválida')
      } else {
        data.date = d.toISOString().slice(0, 10)
      }
    }

    if (!data.description) data.description = 'Sem descrição'
    if (!data.category) data.category = ''

    result.push({ rowIndex: i, data, errors, valid: errors.length === 0 })
  }

  return {
    rows: result,
    validCount: result.filter((r) => r.valid).length,
    invalidCount: result.filter((r) => !r.valid).length,
  }
}
