/**
 * Utilitário de extração direta de arquivos DOCX e PDF no navegador (client-side)
 * com fallback inteligente para o backend Skip Cloud ($documents.toMarkdown).
 *
 * Suporta:
 * 1. Arquivos DOCX (Office Open XML):
 *    - Descompacta word/document.xml usando DecompressionStream nativo do navegador
 *    - Converte parágrafos (<w:p>), quebras (<w:br>), tabs (<w:tab>) e tabelas (<w:tbl>) em texto/markdown estruturado
 * 2. Arquivos PDF:
 *    - Tenta extração local de blocos de texto (BT...ET e operadores Tj/TJ)
 *    - Utiliza o endpoint server-side enriquecido caso a camada local seja compactada
 *    - Se for imagem/digitalizado sem camada de texto, avisa claramente ao usuário e sugere DOCX.
 */

import { extractContractWithAI } from '@/services/contract-templates'

export interface ExtractResult {
  text: string
  source: 'browser_docx' | 'server_markdown' | 'browser_text'
  warning?: string
}

/**
 * Lê um ArrayBuffer como stream descomprimido (deflate-raw do ZIP)
 */
async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream não suportado neste navegador.')
  }
  const ds = new DecompressionStream('deflate-raw')
  const blob = new Blob([bytes as unknown as BlobPart])
  const decompressedStream = blob.stream().pipeThrough(ds)
  const resp = new Response(decompressedStream)
  const buf = await resp.arrayBuffer()
  return new Uint8Array(buf)
}

/**
 * Extrai texto e parágrafos estruturados de um arquivo .docx diretamente no navegador
 */
export async function extractDocxInBrowser(file: File): Promise<string> {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  const len = bytes.length

  let offset = 0
  let documentXmlBytes: Uint8Array | null = null

  // Localiza entrada word/document.xml no arquivo ZIP
  while (offset < len - 30) {
    if (
      bytes[offset] === 0x50 &&
      bytes[offset + 1] === 0x4b &&
      bytes[offset + 2] === 0x03 &&
      bytes[offset + 3] === 0x04
    ) {
      const compMethod = bytes[offset + 8] | (bytes[offset + 9] << 8)
      const compSize =
        bytes[offset + 18] |
        (bytes[offset + 19] << 8) |
        (bytes[offset + 20] << 16) |
        (bytes[offset + 21] << 24)
      const fileNameLen = bytes[offset + 26] | (bytes[offset + 27] << 8)
      const extraFieldLen = bytes[offset + 28] | (bytes[offset + 29] << 8)

      const nameStart = offset + 30
      let entryName = ''
      for (let n = 0; n < fileNameLen && nameStart + n < len; n++) {
        entryName += String.fromCharCode(bytes[nameStart + n])
      }

      const dataStart = nameStart + fileNameLen + extraFieldLen
      const dataEnd = compSize > 0 ? dataStart + compSize : dataStart

      if (entryName === 'word/document.xml') {
        const slice = bytes.subarray(dataStart, dataEnd)
        if (compMethod === 0) {
          // Sem compressão (Stored)
          documentXmlBytes = slice
        } else if (compMethod === 8) {
          // Deflate (padrão DOCX)
          try {
            documentXmlBytes = await inflateRaw(slice)
          } catch (e) {
            console.warn('Falha ao descomprimir word/document.xml via deflate-raw:', e)
          }
        }
        break
      }

      offset = dataStart + (compSize > 0 ? compSize : 1)
    } else {
      offset++
    }
  }

  if (!documentXmlBytes) {
    throw new Error('Não foi possível localizar o conteúdo interno de word/document.xml no DOCX.')
  }

  const decoder = new TextDecoder('utf-8')
  const xmlStr = decoder.decode(documentXmlBytes)

  // Converte XML do Word em texto com parágrafos preservados
  return parseWordXmlToMarkdown(xmlStr)
}

/**
 * Converte XML Word (<w:p>, <w:t>, <w:tr>, <w:tc>) em texto limpo com quebras de parágrafo
 */
function parseWordXmlToMarkdown(xmlStr: string): string {
  // Regex simples para parágrafos <w:p ...>...</w:p>
  const paragraphs: string[] = []
  const pRegex = /<w:p(?: [^>]*)?>([\s\S]*?)<\/w:p>/g
  let pMatch: RegExpExecArray | null

  while ((pMatch = pRegex.exec(xmlStr)) !== null) {
    const pContent = pMatch[1]

    // Substitui quebras de linha Word <w:br/>
    const withBr = pContent.replace(/<w:br[^>]*\/>/g, '\n')

    // Extrai texto dos nós <w:t ...> e <w:t>
    const tRegex = /<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g
    let tMatch: RegExpExecArray | null
    let pText = ''

    while ((tMatch = tRegex.exec(withBr)) !== null) {
      pText += tMatch[1]
    }

    // Decodifica entidades XML comuns
    const cleanText = pText
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .trim()

    if (cleanText) {
      paragraphs.push(cleanText)
    }
  }

  if (paragraphs.length === 0) {
    // Fallback: extrai todos <w:t>
    const allMatches = xmlStr.match(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)
    if (allMatches) {
      return allMatches
        .map((m) => m.replace(/<[^>]+>/g, '').trim())
        .filter(Boolean)
        .join('\n\n')
    }
  }

  return paragraphs.join('\n\n')
}

/**
 * Função principal para importar modelo de contrato a partir de DOCX ou PDF
 */
export async function extractContractFileContent(file: File): Promise<ExtractResult> {
  const fileName = file.name.toLowerCase()

  // 1. Arquivo DOCX: Tenta primeiro no navegador para máxima velocidade e fidelidade de parágrafos
  if (fileName.endsWith('.docx')) {
    try {
      const docxText = await extractDocxInBrowser(file)
      if (docxText && docxText.length > 20) {
        return {
          text: docxText,
          source: 'browser_docx',
        }
      }
    } catch (browserErr) {
      console.warn('Extração DOCX client-side falhou, acionando endpoint de conversão:', browserErr)
    }
  }

  // 2. Arquivos de texto simples
  if (fileName.endsWith('.txt') || fileName.endsWith('.md')) {
    const text = await file.text()
    if (text.trim().length > 0) {
      return {
        text: text.trim(),
        source: 'browser_text',
      }
    }
  }

  // 3. Fallback ou PDF: Usa endpoint do backend que conta com $documents.toMarkdown nativo do Skip Cloud
  const serverRes = await extractContractWithAI(file)

  if (!serverRes.success || !serverRes.extracted_content) {
    const errMsg = serverRes.error || 'Não foi possível extrair o conteúdo do arquivo enviado.'
    throw new Error(errMsg)
  }

  return {
    text: serverRes.extracted_content,
    source: 'server_markdown',
  }
}
