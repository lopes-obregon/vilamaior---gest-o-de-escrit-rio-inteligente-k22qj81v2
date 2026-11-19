import { OFFICE_TIMEZONE } from '@/lib/timezone'

/**
 * Utility for CSV and Print/PDF document export
 * Follows the existing application style and print patterns.
 */

export interface ExportColumn<T> {
  header: string
  key?: keyof T | string
  format?: (item: T) => string | number | null | undefined
}

/**
 * Generates and triggers download of a CSV file compatible with Microsoft Excel (with UTF-8 BOM)
 */
export function exportToCsv<T>(filename: string, columns: ExportColumn<T>[], data: T[]) {
  // UTF-8 BOM so Excel opens accents correctly
  const BOM = '\uFEFF'

  const headers = columns.map((c) => `"${c.header.replace(/"/g, '""')}"`).join(';')

  const rows = data.map((item) => {
    return columns
      .map((col) => {
        let val: any = ''
        if (col.format) {
          val = col.format(item)
        } else if (col.key && (item as any)[col.key] !== undefined) {
          val = (item as any)[col.key]
        }
        if (val === null || val === undefined) val = ''
        const strVal = String(val).replace(/"/g, '""')
        return `"${strVal}"`
      })
      .join(';')
  })

  const csvContent = BOM + [headers, ...rows].join('\r\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.setAttribute('href', url)
  link.setAttribute('download', `${filename.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Opens browser print dialog with styled printable report layout
 */
export function exportToPrint<T>(
  title: string,
  subtitle: string,
  columns: ExportColumn<T>[],
  data: T[],
  summaryFooter?: string,
) {
  const dateFormatted = new Date().toLocaleDateString('pt-BR', {
    timeZone: OFFICE_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  const thead = columns
    .map(
      (c) =>
        `<th style="padding: 8px 10px; border-bottom: 2px solid #1e3a8a; text-align: left; font-size: 11px; text-transform: uppercase; color: #1e3a8a;">${c.header}</th>`,
    )
    .join('')

  const tbody = data
    .map((item, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc'
      const tds = columns
        .map((col) => {
          let val: any = ''
          if (col.format) {
            val = col.format(item)
          } else if (col.key && (item as any)[col.key] !== undefined) {
            val = (item as any)[col.key]
          }
          if (val === null || val === undefined) val = ''
          return `<td style="padding: 7px 10px; border-bottom: 1px solid #e2e8f0; font-size: 11px; color: #334155;">${String(val)}</td>`
        })
        .join('')
      return `<tr style="background: ${bg};">${tds}</tr>`
    })
    .join('')

  const html = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>${title} - Relatório Impresso</title>
  <style>
    @page { size: A4 portrait; margin: 15mm; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 0;
      color: #0f172a;
      background: #fff;
    }
    .header {
      border-bottom: 2px solid #1e3a8a;
      padding-bottom: 12px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }
    .header-title h1 {
      margin: 0;
      font-size: 18px;
      font-weight: 800;
      color: #1e3a8a;
    }
    .header-title p {
      margin: 4px 0 0;
      font-size: 12px;
      color: #64748b;
    }
    .header-meta {
      text-align: right;
      font-size: 11px;
      color: #64748b;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 10px;
    }
    .summary {
      margin-top: 16px;
      padding: 10px 14px;
      background: #f1f5f9;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      color: #1e293b;
      display: flex;
      justify-content: space-between;
    }
    .footer {
      margin-top: 24px;
      border-top: 1px solid #e2e8f0;
      padding-top: 8px;
      font-size: 10px;
      color: #94a3b8;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="header-title">
      <h1>${title}</h1>
      <p>${subtitle}</p>
    </div>
    <div class="header-meta">
      <div>Vilamaior Organização Contábil</div>
      <div>Gerado em: ${dateFormatted}</div>
      <div>Total de Registros: ${data.length}</div>
    </div>
  </div>

  <table>
    <thead><tr>${thead}</tr></thead>
    <tbody>${tbody}</tbody>
  </table>

  ${summaryFooter ? `<div class="summary">${summaryFooter}</div>` : ''}

  <div class="footer">
    <span>Vilamaior Organização Contábil & Assessoria • Sistema de Gestão</span>
    <span>Página 1 de 1</span>
  </div>
</body>
</html>
`

  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) {
    const w = window.open('', '_blank')
    if (w) {
      w.document.write(html)
      w.document.close()
      w.focus()
      setTimeout(() => {
        w.print()
        w.close()
      }, 350)
    }
    return
  }

  doc.open()
  doc.write(html)
  doc.close()

  iframe.contentWindow?.focus()
  setTimeout(() => {
    iframe.contentWindow?.print()
    setTimeout(() => {
      document.body.removeChild(iframe)
    }, 1500)
  }, 400)
}
