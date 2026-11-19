import { OFFICE_TIMEZONE } from './timezone'

export interface ContractorInfo {
  name: string
  docType?: 'CNPJ' | 'CPF' | string
  taxId?: string
  email?: string
  phone?: string
  address?: string
  cityState?: string
  representativeName?: string
  representativeRole?: string
}

export interface ContractDocumentData {
  title: string
  clientName: string
  clientTaxId?: string
  clientEmail?: string
  monthlyFee: number
  billingPeriod: 'mensal' | 'trimestral' | 'anual'
  status: string
  startDate?: string
  endDate?: string
  clauses?: string
  services: Array<{
    id: string
    name: string
    description?: string
    price: number
  }>
  servicesTotal: number
  grandTotal: number
  templateContent?: string
  // Identificação da Contratada (Escritório ou Usuário que monta)
  contractor?: ContractorInfo
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val || 0)
}

function formatDateBR(dateStr?: string): string {
  if (!dateStr) return 'A definir'
  try {
    const parts = dateStr.slice(0, 10).split('-')
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`
    }
    return new Date(dateStr).toLocaleDateString('pt-BR', { timeZone: OFFICE_TIMEZONE })
  } catch {
    return dateStr
  }
}

/**
 * Escapes HTML characters
 */
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

/**
 * Basic Markdown to HTML converter for contract minutas
 */
export function markdownToContractHtml(md: string): string {
  if (!md) return ''
  const lines = md.split('\n')
  const htmlLines: string[] = []
  let inList = false

  for (let rawLine of lines) {
    let line = escapeHtml(rawLine)

    // Bold & italic
    line = line.replace(/\*\*\*(.*?)\*\*\*/g, '<strong><em>$1</em></strong>')
    line = line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    line = line.replace(/\*(.*?)\*/g, '<em>$1</em>')
    line = line.replace(/__(.*?)__/g, '<u>$1</u>')

    // Headers
    if (line.startsWith('### ')) {
      if (inList) {
        htmlLines.push('</ul>')
        inList = false
      }
      htmlLines.push(`<h3 class="contract-h3">${line.replace(/^###\s+/, '')}</h3>`)
      continue
    }
    if (line.startsWith('## ')) {
      if (inList) {
        htmlLines.push('</ul>')
        inList = false
      }
      htmlLines.push(`<h2 class="contract-h2">${line.replace(/^##\s+/, '')}</h2>`)
      continue
    }
    if (line.startsWith('# ')) {
      if (inList) {
        htmlLines.push('</ul>')
        inList = false
      }
      htmlLines.push(`<h1 class="contract-h1">${line.replace(/^#\s+/, '')}</h1>`)
      continue
    }

    // List item
    if (line.startsWith('- ') || line.startsWith('* ')) {
      if (!inList) {
        htmlLines.push('<ul class="contract-list">')
        inList = true
      }
      htmlLines.push(`<li>${line.replace(/^[-*]\s+/, '')}</li>`)
      continue
    } else if (inList) {
      htmlLines.push('</ul>')
      inList = false
    }

    // Empty line
    if (!line.trim()) {
      htmlLines.push('<div class="contract-spacer"></div>')
      continue
    }

    // Standard paragraph
    htmlLines.push(`<p class="contract-p">${line}</p>`)
  }

  if (inList) {
    htmlLines.push('</ul>')
  }

  return htmlLines.join('\n')
}

/**
 * Builds the complete standalone printable / exportable HTML document
 */
export function generateContractPrintHtml(data: ContractDocumentData): string {
  const periodicityLabel =
    data.billingPeriod === 'anual'
      ? 'Anual'
      : data.billingPeriod === 'trimestral'
        ? 'Trimestral'
        : 'Mensal'

  const servicesRows = data.services
    .map(
      (s, idx) => `
      <tr>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #1e293b; text-align: center; width: 40px;">
          ${idx + 1}
        </td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #1e293b;">
          <strong>${escapeHtml(s.name)}</strong>
          ${s.description ? `<br><span style="font-size: 11px; color: #64748b;">${escapeHtml(s.description)}</span>` : ''}
        </td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #0f172a; text-align: right; font-weight: 600;">
          ${formatBRL(s.price)}
        </td>
      </tr>
    `,
    )
    .join('')

  const hasCustomMinuta = Boolean(data.templateContent && data.templateContent.trim().length > 15)
  const renderedMinutaHtml = hasCustomMinuta
    ? markdownToContractHtml(data.templateContent || '')
    : ''

  const todayBR = new Date().toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: OFFICE_TIMEZONE,
  })

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(data.title)} - ${escapeHtml(data.clientName)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 18mm 15mm 20mm 15mm;
    }
    
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0f172a;
      background-color: #ffffff;
      margin: 0;
      padding: 0;
      font-size: 13px;
      line-height: 1.6;
    }

    .contract-page {
      max-width: 800px;
      margin: 0 auto;
      padding: 24px;
      background: #ffffff;
    }

    /* Header */
    .contract-header {
      border-bottom: 2px solid #1e3a8a;
      padding-bottom: 16px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }

    .contract-header-left {
      flex: 1;
    }

    .contract-system-tag {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      font-weight: 700;
      color: #1e3a8a;
      margin-bottom: 4px;
    }

    .contract-main-title {
      font-size: 20px;
      font-weight: 800;
      color: #0f172a;
      margin: 0 0 6px 0;
      line-height: 1.25;
    }

    .contract-subtitle {
      font-size: 12px;
      color: #64748b;
      margin: 0;
    }

    .contract-header-badge {
      display: inline-block;
      padding: 4px 10px;
      background-color: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 700;
      color: #1d4ed8;
      text-transform: uppercase;
      margin-left: 16px;
    }

    /* Section Cards */
    .contract-section {
      margin-bottom: 22px;
      page-break-inside: avoid;
    }

    .section-title {
      font-size: 13px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #1e3a8a;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 4px;
      margin-bottom: 12px;
    }

    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
      background-color: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 14px 16px;
    }

    .info-item {
      display: flex;
      flex-direction: column;
    }

    .info-label {
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
      margin-bottom: 2px;
    }

    .info-value {
      font-size: 13px;
      font-weight: 600;
      color: #0f172a;
    }

    /* Services Table */
    .services-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6px;
      background-color: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      overflow: hidden;
    }

    .services-table th {
      background-color: #f1f5f9;
      padding: 10px 12px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #475569;
      border-bottom: 1px solid #cbd5e1;
      text-align: left;
    }

    /* Financial Summary Card */
    .financial-box {
      background-color: #f8fafc;
      border: 1.5px solid #cbd5e1;
      border-radius: 8px;
      padding: 14px 16px;
      margin-top: 12px;
    }

    .financial-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 5px 0;
      font-size: 12.5px;
      color: #334155;
      border-bottom: 1px dashed #e2e8f0;
    }

    .financial-row.total-row {
      border-bottom: none;
      border-top: 2px solid #1e3a8a;
      margin-top: 6px;
      padding-top: 10px;
      font-size: 15px;
      font-weight: 800;
      color: #1e3a8a;
    }

    /* Markdown Minuta Styles */
    .minuta-container {
      background-color: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 20px 24px;
      margin-top: 10px;
      font-size: 12.5px;
      line-height: 1.7;
      color: #1e293b;
    }

    .contract-h1 {
      font-size: 16px;
      font-weight: 800;
      color: #0f172a;
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 6px;
      margin-top: 14px;
      margin-bottom: 10px;
      text-transform: uppercase;
    }

    .contract-h2 {
      font-size: 14px;
      font-weight: 700;
      color: #1e3a8a;
      margin-top: 14px;
      margin-bottom: 6px;
      text-transform: uppercase;
    }

    .contract-h3 {
      font-size: 13px;
      font-weight: 700;
      color: #334155;
      margin-top: 10px;
      margin-bottom: 4px;
    }

    .contract-p {
      margin: 0 0 10px 0;
      text-align: justify;
    }

    .contract-list {
      margin: 6px 0 12px 20px;
      padding: 0;
    }

    .contract-list li {
      margin-bottom: 4px;
    }

    .contract-spacer {
      height: 8px;
    }

    /* Signatures Section */
    .signatures-section {
      margin-top: 40px;
      page-break-inside: avoid;
    }

    .signatures-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 40px;
      margin-top: 45px;
    }

    .signature-block {
      text-align: center;
    }

    .signature-line {
      border-top: 1px solid #0f172a;
      margin-bottom: 6px;
    }

    .signature-name {
      font-size: 12px;
      font-weight: 700;
      color: #0f172a;
    }

    .signature-role {
      font-size: 11px;
      color: #64748b;
    }

    /* Footer */
    .contract-footer {
      margin-top: 36px;
      padding-top: 12px;
      border-top: 1px solid #e2e8f0;
      font-size: 10px;
      color: #94a3b8;
      display: flex;
      justify-content: space-between;
      align-items: center;
      page-break-inside: avoid;
    }

    /* Print media specifics */
    @media print {
      body {
        background: #ffffff !important;
      }
      .contract-page {
        padding: 0 !important;
        max-width: 100% !important;
      }
      .no-print {
        display: none !important;
      }
    }
  </style>
</head>
<body>
  <div class="contract-page">
    <!-- Header -->
    <div class="contract-header">
      <div class="contract-header-left">
        <div class="contract-system-tag">Documento Contratual • Gestor Office</div>
        <h1 class="contract-main-title">${escapeHtml(data.title)}</h1>
        <p class="contract-subtitle">Cliente: <strong>${escapeHtml(data.clientName)}</strong> ${data.clientTaxId ? `• CPF/CNPJ: ${escapeHtml(data.clientTaxId)}` : ''}</p>
      </div>
      <div class="contract-header-badge">
        Status: ${escapeHtml(data.status)}
      </div>
    </div>

    <!-- Identificação das Partes & Dados Estruturados -->
    <div class="contract-section">
      <div class="section-title">1. Dados do Contrato e Vigência</div>
      <div class="info-grid">
        <div class="info-item">
          <span class="info-label">Contratante (Cliente)</span>
          <span class="info-value">${escapeHtml(data.clientName)}</span>
          ${data.clientTaxId ? `<span style="font-size: 11px; color: #64748b;">CPF/CNPJ: ${escapeHtml(data.clientTaxId)}</span>` : ''}
          ${data.clientEmail ? `<span style="font-size: 11px; color: #64748b;">E-mail: ${escapeHtml(data.clientEmail)}</span>` : ''}
        </div>
        <div class="info-item">
          <span class="info-label">Periodicidade de Cobrança</span>
          <span class="info-value">${periodicityLabel}</span>
        </div>
        <div class="info-item">
          <span class="info-label">Data de Início da Vigência</span>
          <span class="info-value">${formatDateBR(data.startDate)}</span>
        </div>
        <div class="info-item">
          <span class="info-label">Data de Término / Validade</span>
          <span class="info-value">${data.endDate ? formatDateBR(data.endDate) : 'Indeterminado / Renovação Automática'}</span>
        </div>
      </div>
    </div>

    <!-- Serviços Contratados (se houver) -->
    ${
      data.services.length > 0
        ? `
    <div class="contract-section">
      <div class="section-title">2. Serviços Contratados e Escopo</div>
      <table class="services-table">
        <thead>
          <tr>
            <th style="width: 40px; text-align: center;">#</th>
            <th>Descrição do Serviço</th>
            <th style="text-align: right; width: 140px;">Valor</th>
          </tr>
        </thead>
        <tbody>
          ${servicesRows}
        </tbody>
      </table>
    </div>
    `
        : ''
    }

    <!-- Resumo Financeiro / Honorários -->
    <div class="contract-section">
      <div class="section-title">${data.services.length > 0 ? '3' : '2'}. Honorários e Condições de Pagamento</div>
      <div class="financial-box">
        <div class="financial-row">
          <span>Honorário Base (${periodicityLabel}):</span>
          <strong>${formatBRL(data.monthlyFee)}</strong>
        </div>
        ${
          data.services.length > 0
            ? `
        <div class="financial-row">
          <span>Serviços Adicionais Contratados (${data.services.length}):</span>
          <strong>${formatBRL(data.servicesTotal)}</strong>
        </div>
        `
            : ''
        }
        <div class="financial-row total-row">
          <span>VALOR TOTAL (${periodicityLabel.toUpperCase()}):</span>
          <span>${formatBRL(data.grandTotal)}</span>
        </div>
      </div>
    </div>

    <!-- Cláusulas Adicionais ou Minuta Completa -->
    ${
      hasCustomMinuta
        ? `
    <div class="contract-section">
      <div class="section-title">${data.services.length > 0 ? '4' : '3'}. Termos e Cláusulas Contratuais (Minuta Integral)</div>
      <div class="minuta-container">
        ${renderedMinutaHtml}
      </div>
    </div>
    `
        : data.clauses
          ? `
    <div class="contract-section">
      <div class="section-title">${data.services.length > 0 ? '4' : '3'}. Cláusulas Especiais e Disposições Gerais</div>
      <div class="minuta-container">
        <p class="contract-p">${escapeHtml(data.clauses).replace(/\n/g, '<br>')}</p>
      </div>
    </div>
    `
          : ''
    }

    <!-- Seção de Assinaturas -->
    <div class="signatures-section">
      <p style="font-size: 11px; text-align: center; color: #64748b; margin-bottom: 30px;">
        E, por estarem assim justos e acordados, firmam o presente instrumento contratual.
      </p>
      <div class="signatures-grid">
        <div class="signature-block">
          <div class="signature-line"></div>
          <div class="signature-name">${escapeHtml(data.contractor?.name || 'Escritório Contábil & Financeiro')}</div>
          <div class="signature-role">
            CONTRATADA${
              data.contractor?.taxId
                ? ` • ${escapeHtml(data.contractor.docType || 'DOC')}: ${escapeHtml(data.contractor.taxId)}`
                : ''
            }
          </div>
        </div>
        <div class="signature-block">
          <div class="signature-line"></div>
          <div class="signature-name">${escapeHtml(data.clientName)}</div>
          <div class="signature-role">CONTRATANTE ${data.clientTaxId ? `(${escapeHtml(data.clientTaxId)})` : ''}</div>
        </div>
      </div>
    </div>

    <!-- Footer -->
    <div class="contract-footer">
      <span>Emitido em: ${todayBR} • Documento gerado pelo sistema</span>
      <span>Página 1 de 1</span>
    </div>
  </div>
</body>
</html>`
}

/**
 * Trigger immediate print via hidden iframe (clean, no UI elements, native dialog)
 */
export function printContractDocument(data: ContractDocumentData) {
  const html = generateContractPrintHtml(data)

  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  iframe.setAttribute('title', 'Impressão de Contrato')

  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) {
    // Fallback to opening new window
    const printWindow = window.open('', '_blank')
    if (printWindow) {
      printWindow.document.write(html)
      printWindow.document.close()
      printWindow.focus()
      setTimeout(() => {
        printWindow.print()
        printWindow.close()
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

/**
 * Downloads the complete contract document as a stand-alone formatted HTML / Document file,
 * which can be opened in any browser/Word and printed or converted to PDF.
 * Also initiates print-to-PDF when desired.
 */
export function downloadContractDocument(data: ContractDocumentData) {
  const html = generateContractPrintHtml(data)
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const sanitizedClient = (data.clientName || 'Cliente').replace(/[^a-zA-Z0-9_-]/g, '_')
  const sanitizedTitle = (data.title || 'Contrato').replace(/[^a-zA-Z0-9_-]/g, '_')
  const fileName = `Contrato_${sanitizedClient}_${sanitizedTitle}.html`

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
