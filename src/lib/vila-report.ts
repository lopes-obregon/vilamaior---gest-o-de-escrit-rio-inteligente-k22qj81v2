/**
 * Utilitário para detecção, extração e impressão de relatórios estruturados
 * gerados pelo assistente nativo Ô Vila!
 */
import { getOfficeSettings } from '@/services/office-settings'

export interface VilaReportData {
  title: string
  subtitle?: string
  period?: string
  columns: string[]
  rows: (string | number)[][]
  summary?: string
  notes?: string
}

/**
 * Expressão regular para capturar blocos ```relatorio-vila ... ``` ou variações json com marcador
 */
const REPORT_BLOCK_REGEX = /```(?:relatorio-vila|report-vila|json:relatorio)\s*([\s\S]*?)```/i

/**
 * Tenta extrair dados de relatório estruturado do texto gerado pelo Ô Vila!
 */
export function extractVilaReport(content: string): VilaReportData | null {
  if (!content) return null

  // 1. Tentar correspondência explícita por bloco de código marcado
  const match = content.match(REPORT_BLOCK_REGEX)
  if (match && match[1]) {
    try {
      const parsed = JSON.parse(match[1].trim())
      if (parsed && parsed.title && Array.isArray(parsed.columns) && Array.isArray(parsed.rows)) {
        return parsed as VilaReportData
      }
    } catch {
      // Ignorar e tentar outros métodos se falhar
    }
  }

  // 2. Tentar correspondência por bloco JSON genérico que contenha as propriedades esperadas
  const jsonBlocks = content.match(/```json\s*([\s\S]*?)```/gi)
  if (jsonBlocks) {
    for (const block of jsonBlocks) {
      const clean = block
        .replace(/```json/i, '')
        .replace(/```/, '')
        .trim()
      try {
        const parsed = JSON.parse(clean)
        if (parsed && parsed.title && Array.isArray(parsed.columns) && Array.isArray(parsed.rows)) {
          return parsed as VilaReportData
        }
      } catch {
        continue
      }
    }
  }

  // 3. Fallback: procurar objeto JSON solto com "title", "columns", "rows"
  if (content.includes('"title"') && content.includes('"columns"') && content.includes('"rows"')) {
    const startIndex = content.indexOf('{')
    const lastIndex = content.lastIndexOf('}')
    if (startIndex !== -1 && lastIndex > startIndex) {
      const potentialJson = content.substring(startIndex, lastIndex + 1)
      try {
        const parsed = JSON.parse(potentialJson)
        if (parsed && parsed.title && Array.isArray(parsed.columns) && Array.isArray(parsed.rows)) {
          return parsed as VilaReportData
        }
      } catch {
        // Nada
      }
    }
  }

  return null
}

/**
 * Remove o bloco raw de dados ```relatorio-vila ... ``` da exibição visual da mensagem
 * mantendo o texto legível para o usuário
 */
export function cleanMessageContent(content: string): string {
  if (!content) return ''
  return content.replace(REPORT_BLOCK_REGEX, '').trim()
}

/**
 * Imprime o relatório gerado pelo Ô Vila em layout timbrado Vilamaior formato A4
 */
export async function printVilaReport(report: VilaReportData) {
  let office = {
    office_name: 'Vilamaior Organização Contábil & Assessoria Contábil LT',
    tax_id: '00.000.000/0001-00',
    doc_type: 'CNPJ',
    phone: '(67) 99999-9999',
    email: 'contato@vilamaior.com.br',
    city_state: 'Campo Grande - MS',
    representative_name: 'Felipe Vilamaior',
    representative_role: 'Contador Responsável • CRA / CRC',
  }

  try {
    const fetched = await getOfficeSettings()
    if (fetched) {
      office = {
        office_name: fetched.office_name || office.office_name,
        tax_id: fetched.tax_id || office.tax_id,
        doc_type: fetched.doc_type || office.doc_type,
        phone: fetched.phone || office.phone,
        email: fetched.email || office.email,
        city_state: fetched.city_state || office.city_state,
        representative_name: fetched.representative_name || office.representative_name,
        representative_role: fetched.representative_role || office.representative_role,
      }
    }
  } catch {
    // Mantém o padrão
  }

  const dateFormatted = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  const thead = report.columns
    .map(
      (c) =>
        `<th style="padding: 9px 12px; border-bottom: 2px solid #0f766e; text-align: left; font-size: 11px; text-transform: uppercase; color: #0f766e; font-weight: 700; letter-spacing: 0.5px;">${c}</th>`,
    )
    .join('')

  const tbody = report.rows
    .map((row, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc'
      const tds = row
        .map((cell, colIdx) => {
          const isNumeric =
            typeof cell === 'number' ||
            (typeof cell === 'string' && (cell.startsWith('R$') || cell.includes('%')))
          const align = isNumeric && colIdx === row.length - 1 ? 'right' : 'left'
          return `<td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; font-size: 11px; color: #334155; text-align: ${align};">${cell ?? ''}</td>`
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
  <title>${report.title} - Vilamaior Contabilidade</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 15mm 18mm 15mm 18mm;
    }
    *, *:before, *:after {
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 0;
      color: #0f172a;
      background: #fff;
      line-height: 1.45;
    }
    .header {
      border-bottom: 2.5px solid #0f766e;
      padding-bottom: 14px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-logo {
      width: 44px;
      height: 44px;
      border-radius: 10px;
      background: #0f766e;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 20px;
    }
    .brand-info h2 {
      margin: 0;
      font-size: 15px;
      font-weight: 800;
      color: #0f766e;
      letter-spacing: -0.2px;
    }
    .brand-info p {
      margin: 2px 0 0;
      font-size: 11px;
      color: #64748b;
    }
    .report-meta {
      text-align: right;
      font-size: 11px;
      color: #475569;
    }
    .report-meta strong {
      color: #0f172a;
    }
    .report-badge {
      display: inline-block;
      background: #f0fdf4;
      color: #166534;
      border: 1px solid #bbf7d0;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 600;
      margin-top: 4px;
      text-transform: uppercase;
    }
    .title-box {
      margin-bottom: 16px;
      padding: 12px 14px;
      background: #f8fafc;
      border-left: 4px solid #0f766e;
      border-radius: 4px;
    }
    .title-box h1 {
      margin: 0;
      font-size: 17px;
      font-weight: 800;
      color: #0f172a;
    }
    .title-box p {
      margin: 4px 0 0;
      font-size: 12px;
      color: #64748b;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
      margin-bottom: 16px;
    }
    .summary-box {
      margin-top: 14px;
      padding: 12px 16px;
      background: #f0fdfa;
      border: 1px solid #ccfbf1;
      border-radius: 6px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      font-weight: 700;
      color: #0f766e;
    }
    .notes-box {
      margin-top: 14px;
      padding: 10px 14px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      font-size: 11px;
      color: #475569;
    }
    .notes-box strong {
      color: #1e293b;
      display: block;
      margin-bottom: 2px;
    }
    .signatures {
      margin-top: 40px;
      display: flex;
      justify-content: space-between;
      gap: 30px;
      page-break-inside: avoid;
    }
    .sig-line {
      flex: 1;
      border-top: 1px solid #94a3b8;
      padding-top: 6px;
      text-align: center;
      font-size: 11px;
      color: #334155;
    }
    .sig-line strong {
      display: block;
      color: #0f172a;
    }
    .footer {
      margin-top: 28px;
      border-top: 1px solid #e2e8f0;
      padding-top: 8px;
      font-size: 10px;
      color: #94a3b8;
      display: flex;
      justify-content: space-between;
      align-items: center;
      page-break-inside: avoid;
    }
    @media print {
      body {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .signatures, .summary-box, .notes-box {
        page-break-inside: avoid;
      }
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <div class="brand-logo">Ô</div>
      <div class="brand-info">
        <h2>${office.office_name}</h2>
        <p>${office.doc_type}: ${office.tax_id} • ${office.city_state}</p>
        <p style="font-size: 10px; color: #94a3b8;">${office.email} • Tel: ${office.phone}</p>
      </div>
    </div>
    <div class="report-meta">
      <div><strong>Emissão:</strong> ${dateFormatted}</div>
      ${report.period ? `<div><strong>Competência/Período:</strong> ${report.period}</div>` : ''}
      <span class="report-badge">Relatório Executivo Oficial</span>
    </div>
  </div>

  <div class="title-box">
    <h1>${report.title}</h1>
    ${report.subtitle ? `<p>${report.subtitle}</p>` : ''}
  </div>

  <table>
    <thead>
      <tr>${thead}</tr>
    </thead>
    <tbody>
      ${tbody}
    </tbody>
  </table>

  ${report.summary ? `<div class="summary-box"><span>Totais Consolidados</span><span>${report.summary}</span></div>` : ''}

  ${
    report.notes
      ? `
  <div class="notes-box">
    <strong>Parecer / Observações do Assistente Contábil:</strong>
    ${report.notes}
  </div>`
      : ''
  }

  <div class="signatures">
    <div class="sig-line">
      <strong>${office.representative_name}</strong>
      <span>${office.representative_role}</span>
    </div>
    <div class="sig-line">
      <strong>Gestão Administrativa & Financeira</strong>
      <span>Vilamaior Organização Contábil & Assessoria</span>
    </div>
  </div>

  <div class="footer">
    <span>Emitido via Assistente Virtual Nativo "Ô Vila!" • Vilamaior Organização Contábil</span>
    <span>Documento gerado para controle interno e prestação de contas</span>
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
