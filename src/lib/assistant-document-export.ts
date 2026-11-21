/**
 * Exportação de documentos a partir das respostas do agente Ô Vila (ITEM 2).
 *
 * Formatos: MD (markdown puro), TXT (texto limpo sem marcação), DOC (.doc via
 * HTML wrapper que o Word abre — sem dependência pesada) e PDF (janela de
 * impressão do navegador com folha de estilo limpa de documento, cabeçalho
 * com o nome do escritório e data).
 *
 * Frontend puro: nenhum arquivo é gerado no servidor.
 */

const OFFICE_HEADER_NAME = 'VILAMAIOR CONTABILIDADE E ASSESSORIA LTDA'

const MIME_BY_EXT: Record<string, string> = {
  md: 'text/markdown;charset=utf-8',
  txt: 'text/plain;charset=utf-8',
  doc: 'application/msword',
}

/** Data de hoje no fuso do escritório (America/Campo_Grande) — para o nome de arquivo. */
function todayStamp(): string {
  try {
    // toISODate espera Date; extrai a data no fuso do escritório via Intl.
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Campo_Grande',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    return fmt.format(new Date()) // en-CA → YYYY-MM-DD
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

export function buildAssistantFileName(ext: 'md' | 'txt' | 'doc' | 'pdf'): string {
  return `resposta-o-vila-${todayStamp()}.${ext}`
}

/** Dispara o download de um Blob no navegador (mobile-friendly). */
function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

// ---------------------------------------------------------------------------
// Conversão markdown → HTML (leve, sem dependências): cobre títulos, listas,
// tabelas, blocos de código, negrito/itálico/código inline e links — o mesmo
// tipo de saída que o MarkdownRenderer exibe no balão.
// ---------------------------------------------------------------------------

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function inlineToHtml(md: string): string {
  let s = escapeHtml(md)
  // código inline primeiro (protege o conteúdo)
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>')
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  s = s.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>')
  s = s.replace(/(^|[\s(])_([^_\n]+)_/g, '$1<em>$2</em>')
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>')
  s = s.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/g,
    (_m, label: string, href: string) =>
      `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`,
  )
  return s
}

export function markdownToDocumentHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  let inCode = false
  let listType: 'ul' | 'ol' | null = null
  let tableRows: string[][] = []

  const closeList = () => {
    if (listType) {
      out.push(`</${listType}>`)
      listType = null
    }
  }
  const flushTable = () => {
    if (tableRows.length === 0) return
    const [head, ...body] = tableRows
    out.push('<table><thead><tr>')
    head.forEach((c) => out.push(`<th>${inlineToHtml(c)}</th>`))
    out.push('</tr></thead><tbody>')
    body.forEach((row) => {
      out.push('<tr>')
      row.forEach((c) => out.push(`<td>${inlineToHtml(c)}</td>`))
      out.push('</tr>')
    })
    out.push('</tbody></table>')
    tableRows = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    // Bloco de código cercado
    if (line.trim().startsWith('```')) {
      if (inCode) {
        out.push('</code></pre>')
        inCode = false
      } else {
        flushTable()
        closeList()
        out.push('<pre><code>')
        inCode = true
      }
      continue
    }
    if (inCode) {
      out.push(escapeHtml(line))
      continue
    }

    // Tabela markdown (linha atual e a seguinte são separadores)
    if (
      /^\s*\|(.+)\|\s*$/.test(line) &&
      i + 1 < lines.length &&
      /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])
    ) {
      flushTable()
      closeList()
      tableRows.push(
        line
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim()),
      )
      continue
    }
    if (tableRows.length > 0 && /^\s*\|(.+)\|\s*$/.test(line)) {
      tableRows.push(
        line
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim()),
      )
      continue
    }
    flushTable()

    // Linha separadora de tabela já consumida acima
    if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) continue

    // Títulos
    const heading = line.match(/^(#{1,6})\s+(.*)$/)
    if (heading) {
      closeList()
      const level = Math.min(heading[1].length + 1, 6) // h2..h6 no documento
      out.push(`<h${level}>${inlineToHtml(heading[2])}</h${level}>`)
      continue
    }

    // Listas
    const ul = line.match(/^\s*[-*+]\s+(.*)$/)
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/)
    if (ul || ol) {
      const want: 'ul' | 'ol' = ul ? 'ul' : 'ol'
      if (listType !== want) {
        closeList()
        out.push(`<${want}>`)
        listType = want
      }
      out.push(`<li>${inlineToHtml((ul ? ul[1] : ol![1]).trim())}</li>`)
      continue
    }
    closeList()

    // Citação
    const quote = line.match(/^\s*>\s?(.*)$/)
    if (quote) {
      out.push(`<blockquote>${inlineToHtml(quote[1])}</blockquote>`)
      continue
    }

    // Linha horizontal
    if (/^\s*([-*_]\s*){3,}$/.test(line)) {
      out.push('<hr />')
      continue
    }

    if (line.trim() === '') {
      out.push('')
      continue
    }
    out.push(`<p>${inlineToHtml(line.trim())}</p>`)
  }
  flushTable()
  closeList()
  if (inCode) out.push('</code></pre>')
  return out.join('\n')
}

// ---------------------------------------------------------------------------
// Texto limpo (sem marcação markdown)
// ---------------------------------------------------------------------------

export function markdownToPlainText(md: string): string {
  return md
    .replace(/\r\n/g, '\n')
    .replace(/```[a-zA-Z]*\n?/g, '')
    .replace(/^\s*\|(.+)\|\s*$/gm, (m) =>
      m
        .replace(/^\s*\||\|\s*$/g, '')
        .split('|')
        .map((c) => c.trim())
        .filter((c) => !/^:?-+:?$/.test(c))
        .join(' — '),
    )
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1$2')
    .replace(/(^|[\s(])_([^_\n]+)_/g, '$1$2')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1 ($2)')
    .replace(/^\s*([-*_]\s*){3,}$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// ---------------------------------------------------------------------------
// HTML do documento (usado no DOC e na janela de impressão/PDF)
// ---------------------------------------------------------------------------

function buildDocumentHtml(md: string, bodyStyle: 'screen' | 'print'): string {
  const contentHtml = markdownToDocumentHtml(md)
  const dateBr = (() => {
    try {
      return new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Campo_Grande',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }).format(new Date())
    } catch {
      return new Date().toLocaleDateString('pt-BR')
    }
  })()

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${OFFICE_HEADER_NAME} — Documento do assistente</title>
<style>
  * { box-sizing: border-box; }
  body {
    font-family: Georgia, 'Times New Roman', serif;
    color: #1e293b;
    line-height: 1.6;
    margin: 0;
    padding: ${bodyStyle === 'print' ? '32px 40px' : '24px'};
    max-width: 800px;
    margin-inline: auto;
    font-size: 14px;
  }
  .doc-header {
    text-align: center;
    border-bottom: 3px double #0f766e;
    padding-bottom: 12px;
    margin-bottom: 24px;
  }
  .doc-header .office-name {
    font-size: 15px;
    font-weight: bold;
    letter-spacing: 0.04em;
    color: #0f766e;
    text-transform: uppercase;
    margin: 0;
  }
  .doc-header .doc-date { font-size: 12px; color: #64748b; margin: 6px 0 0; }
  h2, h3, h4, h5, h6 { color: #0f172a; margin: 1.2em 0 0.4em; }
  h2 { font-size: 18px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
  h3 { font-size: 16px; }
  p { margin: 0.5em 0; }
  ul, ol { margin: 0.5em 0; padding-left: 1.6em; }
  li { margin: 0.2em 0; }
  table { border-collapse: collapse; width: 100%; margin: 0.8em 0; font-size: 12px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-weight: bold; }
  pre {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 10px;
    font-size: 12px;
    overflow-x: auto;
    font-family: 'Courier New', monospace;
  }
  code { font-family: 'Courier New', monospace; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; font-size: 12px; }
  pre code { background: none; padding: 0; }
  blockquote { border-left: 3px solid #0f766e; margin: 0.8em 0; padding: 4px 12px; color: #475569; background: #f8fafc; }
  hr { border: none; border-top: 1px solid #cbd5e1; margin: 1.2em 0; }
  a { color: #0f766e; }
  @media print {
    @page { margin: 18mm 16mm; }
    body { padding: 0; max-width: none; }
  }
</style>
</head>
<body>
  <div class="doc-header">
    <p class="office-name">${OFFICE_HEADER_NAME}</p>
    <p class="doc-date">Documento gerado pelo assistente Ô Vila em ${dateBr}</p>
  </div>
  ${contentHtml}
</body>
</html>`
}

// ---------------------------------------------------------------------------
// Exportações públicas
// ---------------------------------------------------------------------------

export function exportAssistantMarkdown(md: string): void {
  downloadBlob(new Blob([md], { type: MIME_BY_EXT.md }), buildAssistantFileName('md'))
}

export function exportAssistantTxt(md: string): void {
  downloadBlob(
    new Blob([markdownToPlainText(md)], { type: MIME_BY_EXT.txt }),
    buildAssistantFileName('txt'),
  )
}

export function exportAssistantDoc(md: string): void {
  const html =
      `<html xmlns:o="urn:schemas-microsoft-com:office:office" ` +
      `xmlns:w="urn:schemas-microsoft-com:office:word" ` +
      `xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8" />` +
      `<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->` +
      `</head><body>${buildDocumentHtml(md, 'print')
        .replace(/^[\s\S]*?<body>/, '')
        .replace(/<\/body>[\s\S]*$/, '')}</body></html>`,
    blob = new Blob(['\ufeff', html], { type: MIME_BY_EXT.doc })
  downloadBlob(blob, buildAssistantFileName('doc'))
}

export function printAssistantPdf(md: string): void {
  const html = buildDocumentHtml(md, 'print')
  const win = window.open('', '_blank')
  if (!win) {
    // Popup bloqueado: fallback para o caminho de impressão da própria aba.
    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    document.body.appendChild(iframe)
    const doc = iframe.contentDocument
    if (doc) {
      doc.open()
      doc.write(html)
      doc.close()
      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus()
          iframe.contentWindow?.print()
        } catch {
          /* usuário pode imprimir manualmente */
        }
        setTimeout(() => document.body.removeChild(iframe), 30000)
      }
    }
    return
  }
  win.document.open()
  win.document.write(html)
  win.document.close()
  // Aguarda a renderização do conteúdo antes de abrir o diálogo de impressão.
  setTimeout(() => {
    try {
      win.focus()
      win.print()
    } catch {
      /* o usuário pode imprimir manualmente (Ctrl+P / Compartilhar no mobile) */
    }
  }, 350)
}
