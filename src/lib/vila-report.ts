/**
 * Utilitário para detecção, extração, geração de PDF baixável e impressão
 * de relatórios estruturados gerados pelo assistente nativo Ô Vila!
 */
import { getOfficeSettings } from '@/services/office-settings'
import { OFFICE_TIMEZONE } from '@/lib/timezone'

// html2pdf.js é carregado sob demanda (dynamic import): um módulo pesado com
// efeitos no escopo global não pode derrubar a montagem inteira da página
// /assistente quando falha ao inicializar (causa do ErrorBoundary).
let html2pdfModule: any = null
async function loadHtml2pdf(): Promise<any> {
  if (!html2pdfModule) {
    html2pdfModule = (await import('html2pdf.js')).default
  }
  return html2pdfModule
}

export interface VilaReportData {
  title: string
  subtitle?: string
  period?: string
  columns: string[]
  rows: (string | number)[][]
  actions?: string[]
  summary?: string
  notes?: string
}

/**
 * Expressão regular para capturar blocos ```relatorio-vila ... ``` ou variações json com marcador
 */
const REPORT_BLOCK_REGEX = /```(?:relatorio-vila|report-vila|json:relatorio)\s*([\s\S]*?)```/i

/**
 * Normaliza qualquer objeto bruto retornado ou parseado para VilaReportData seguro,
 * garantindo que rows, columns e actions sejam sempre arrays válidos.
 */
function normalizeReportObject(raw: any): VilaReportData | null {
  if (!raw || typeof raw !== 'object') return null
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : null
  if (!title) return null

  const columns: string[] = Array.isArray(raw.columns)
    ? raw.columns.map((c: any) => String(c ?? ''))
    : []

  const rows: (string | number)[][] = Array.isArray(raw.rows)
    ? raw.rows
        .filter((r: any) => Array.isArray(r))
        .map((r: any[]) => r.map((cell: any) => (cell === null || cell === undefined ? '' : cell)))
    : []

  const actions: string[] = Array.isArray(raw.actions)
    ? raw.actions.map((a: any) => String(a ?? ''))
    : []

  return {
    title,
    subtitle: raw.subtitle ? String(raw.subtitle) : undefined,
    period: raw.period ? String(raw.period) : undefined,
    columns,
    rows,
    actions,
    summary: raw.summary ? String(raw.summary) : undefined,
    notes: raw.notes ? String(raw.notes) : undefined,
  }
}

/**
 * Tenta extrair dados de relatório estruturado do texto gerado pelo Ô Vila!
 * Blindado contra payloads parciais/malformados comuns durante streaming.
 */
export function extractVilaReport(content: any): VilaReportData | null {
  if (!content) return null
  const str = typeof content === 'string' ? content : String(content)
  if (!str.trim()) return null

  // 1. Tentar correspondência explícita por bloco de código marcado
  const match = str.match(REPORT_BLOCK_REGEX)
  if (match && match[1]) {
    try {
      const parsed = JSON.parse(match[1].trim())
      const normalized = normalizeReportObject(parsed)
      if (normalized) return normalized
    } catch {
      // Ignorar e tentar outros métodos se falhar
    }
  }

  // 2. Tentar correspondência por bloco JSON genérico que contenha as propriedades esperadas
  const jsonBlocks = str.match(/```json\s*([\s\S]*?)```/gi)
  if (jsonBlocks) {
    for (const block of jsonBlocks) {
      const clean = block
        .replace(/```json/i, '')
        .replace(/```/, '')
        .trim()
      try {
        const parsed = JSON.parse(clean)
        const normalized = normalizeReportObject(parsed)
        if (normalized) return normalized
      } catch {
        continue
      }
    }
  }

  // 3. Fallback: procurar objeto JSON solto com "title", "columns" ou "rows"
  if (str.includes('"title"') && (str.includes('"columns"') || str.includes('"rows"'))) {
    const startIndex = str.indexOf('{')
    const lastIndex = str.lastIndexOf('}')
    if (startIndex !== -1 && lastIndex > startIndex) {
      const potentialJson = str.substring(startIndex, lastIndex + 1)
      try {
        const parsed = JSON.parse(potentialJson)
        const normalized = normalizeReportObject(parsed)
        if (normalized) return normalized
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
export function cleanMessageContent(content: any): string {
  if (!content) return ''
  const str = typeof content === 'string' ? content : String(content)
  return str.replace(REPORT_BLOCK_REGEX, '').trim()
}

/**
 * Gera um slug amigável para nome de arquivo
 */
export function slugify(text: string): string {
  return (
    text
      .toString()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // remove diacríticos
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'relatorio'
  )
}

/**
 * Retorna o nome padrão do arquivo PDF: slug do relatório + data (ex.: relatorio-financeiro-02-09-2026.pdf)
 */
export function getReportFileName(title: string): string {
  const slug = slugify(title)
  const now = new Date()
  const day = String(now.getDate()).padStart(2, '0')
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const year = now.getFullYear()
  return `${slug}-${day}-${month}-${year}.pdf`
}

/**
 * Monta o documento HTML completo e timbrado com a identidade visual da Vilamaior Contabilidade
 */
export async function buildVilaReportHtml(report: VilaReportData): Promise<string> {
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
    timeZone: OFFICE_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  const safeColumns = Array.isArray(report.columns) ? report.columns : []
  const safeRows = Array.isArray(report.rows) ? report.rows : []

  const thead = safeColumns
    .map(
      (c) =>
        `<th style="padding: 9px 12px; border-bottom: 2px solid #0f766e; text-align: left; font-size: 11px; text-transform: uppercase; color: #0f766e; font-weight: 700; letter-spacing: 0.5px;">${c}</th>`,
    )
    .join('')

  const tbody = safeRows
    .map((row, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc'
      const safeCells = Array.isArray(row) ? row : []
      const tds = safeCells
        .map((cell, colIdx) => {
          const isNumeric =
            typeof cell === 'number' ||
            (typeof cell === 'string' && (cell.startsWith('R$') || cell.includes('%')))
          const align = isNumeric && colIdx === safeCells.length - 1 ? 'right' : 'left'
          return `<td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; font-size: 11px; color: #334155; text-align: ${align};">${cell ?? ''}</td>`
        })
        .join('')
      return `<tr style="background: ${bg};">${tds}</tr>`
    })
    .join('')

  return `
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
}

/**
 * Cria o elemento HTML isolado pronto para renderização via html2canvas / html2pdf
 */
function createReportContainerElement(htmlContent: string): HTMLDivElement {
  const container = document.createElement('div')
  container.style.position = 'fixed'
  container.style.top = '-99999px'
  container.style.left = '-99999px'
  container.style.width = '794px' // A4 width at 96 DPI (~210mm)
  container.style.padding = '32px 36px'
  container.style.background = '#ffffff'
  container.style.color = '#0f172a'
  container.style.fontFamily =
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
  container.style.boxSizing = 'border-box'

  // Extrair o conteúdo do <body> do HTML gerado
  const bodyMatch = htmlContent.match(/<body[^>]*>([\s\S]*)<\/body>/i)
  const innerHtml = bodyMatch ? bodyMatch[1] : htmlContent
  container.innerHTML = innerHtml

  return container
}

/**
 * Gera e BAIXA o relatório estruturado como arquivo PDF timbrado em formato A4
 */
export async function downloadVilaReportPdf(report: VilaReportData): Promise<string> {
  const html = await buildVilaReportHtml(report)
  const filename = getReportFileName(report.title)

  // Inserir elemento no DOM temporariamente para html2pdf
  const container = createReportContainerElement(html)
  document.body.appendChild(container)

  try {
    const opt = {
      margin: [10, 10, 10, 10] as [number, number, number, number],
      filename,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        letterRendering: true,
        logging: false,
        windowWidth: 800,
      },
      jsPDF: {
        unit: 'mm',
        format: 'a4',
        orientation: 'portrait' as const,
        compress: true,
      },
      pagebreak: {
        mode: ['avoid-all', 'css', 'legacy'],
        avoid: ['.signatures', '.summary-box', '.notes-box', 'tr'],
      },
    }

    // Executa o html2pdf para gerar e salvar diretamente o PDF
    const html2pdf = await loadHtml2pdf()
    if (typeof html2pdf !== 'function') {
      throw new Error('Biblioteca de PDF indisponível neste momento.')
    }
    await html2pdf().set(opt).from(container).save()
    return filename
  } finally {
    if (container.parentNode) {
      container.parentNode.removeChild(container)
    }
  }
}

/**
 * Imprime o relatório gerado pelo Ô Vila em layout timbrado Vilamaior formato A4 (opção secundária)
 */
export async function printVilaReport(report: VilaReportData) {
  const html = await buildVilaReportHtml(report)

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
