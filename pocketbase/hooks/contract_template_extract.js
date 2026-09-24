routerAdd(
  'POST',
  '/backend/v1/extract-contract-template',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('auth required')

    const uploaded = e.findUploadedFiles('file')
    if (!uploaded || uploaded.length === 0) {
      return e.badRequestError('Nenhum arquivo enviado')
    }

    const f = uploaded[0]
    const fileName = (f.name || '').toLowerCase()
    const allowed = ['.pdf', '.docx', '.odt', '.txt', '.doc', '.rtf', '.md']
    let valid = false
    for (let i = 0; i < allowed.length; i++) {
      if (fileName.endsWith(allowed[i])) {
        valid = true
        break
      }
    }

    if (!valid) {
      return e.badRequestError('Formato inválido. Envie arquivos PDF, DOCX, ODT, TXT ou MD.')
    }

    if (f.size > 15728640) {
      return e.badRequestError('Arquivo muito grande. Limite de 15MB.')
    }

    let bytes
    const reader = f.reader.open()
    try {
      bytes = new Uint8Array(f.size)
      let total = 0
      while (total < f.size) {
        const n = reader.read(bytes.subarray(total))
        if (n <= 0) break
        total += n
      }
      if (total < f.size) bytes = bytes.subarray(0, total)
    } finally {
      reader.close()
    }

    if (!bytes || bytes.length === 0) {
      return e.badRequestError('Não foi possível ler o arquivo enviado.')
    }

    // ==========================================
    // PARSERS & EXTRACTORS
    // ==========================================

    // 1. Convert uint8 bytes to binary string
    function bytesToBinaryString(bArr) {
      let str = ''
      const chunkSz = 8192
      for (let i = 0; i < bArr.length; i += chunkSz) {
        const end = Math.min(i + chunkSz, bArr.length)
        let chunk = ''
        for (let j = i; j < end; j++) {
          chunk += String.fromCharCode(bArr[j])
        }
        str += chunk
      }
      return str
    }

    // 2. Decode standard PDF literal string escapes
    function decodePdfStr(s) {
      return s
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .replace(/\\b/g, '\b')
        .replace(/\\f/g, '\f')
        .replace(/\\\(/g, '(')
        .replace(/\\\)/g, ')')
        .replace(/\\\\/g, '\\')
        .replace(/\\(\d{1,3})/g, function (_, o) {
          return String.fromCharCode(parseInt(o, 8))
        })
    }

    // 3. Extract text from uncompressed PDF stream operators
    function parsePdfContent(streamContent) {
      let text = ''
      // Matches (Text) Tj
      const tjRegex = /\(((?:[^()\\]|\\.)*)\)\s*Tj/g
      let m
      while ((m = tjRegex.exec(streamContent)) !== null) {
        text += decodePdfStr(m[1]) + ' '
      }
      // Matches [(Text) 120 (More)] TJ
      const tjArrayRegex = /\[([\s\S]*?)\]\s*TJ/g
      while ((m = tjArrayRegex.exec(streamContent)) !== null) {
        const parts = m[1].match(/\(((?:[^()\\]|\\.)*)\)/g)
        if (parts) {
          for (let k = 0; k < parts.length; k++) {
            const clean = parts[k].substring(1, parts[k].length - 1)
            text += decodePdfStr(clean) + ' '
          }
        }
      }
      return text
    }

    // 4. Extract PDF text (including uncompressed streams, object dictionaries, and text runs)
    function extractTextFromPdf(rawStr, byteArr) {
      let result = ''

      // Look for PDF streams
      const streamRegex = /stream\r?\n([\s\S]*?)endstream/g
      let match
      while ((match = streamRegex.exec(rawStr)) !== null) {
        const sc = match[1]
        const before = rawStr.substring(Math.max(0, match.index - 350), match.index)
        const isFlate = before.indexOf('FlateDecode') !== -1 || before.indexOf('/Fl') !== -1
        if (!isFlate) {
          const streamText = parsePdfContent(sc)
          if (streamText.trim()) {
            result += streamText + '\n'
          }
        }
      }

      // If stream text is found, check if sufficient
      if (result.trim().length > 50) {
        return result
      }

      // Fallback 1: Extract BT ... ET (Text blocks) even if outside streams or within non-standard structure
      const btRegex = /BT([\s\S]*?)ET/g
      let btMatch
      while ((btMatch = btRegex.exec(rawStr)) !== null) {
        const blockText = parsePdfContent(btMatch[1])
        if (blockText.trim()) {
          result += blockText + ' '
        }
      }

      if (result.trim().length > 50) {
        return result
      }

      // Fallback 2: Extract printable sequences with Latin-1/Portuguese accents
      const latinMatches = rawStr.match(/[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9\s.,;:\-_/()%$#@!'"?]{6,}/g)
      if (latinMatches && latinMatches.length > 0) {
        const filtered = []
        for (let i = 0; i < latinMatches.length; i++) {
          const chunk = latinMatches[i].trim()
          // Filter out typical PDF keywords/metadata
          if (
            chunk.length > 5 &&
            !chunk.startsWith('/Font') &&
            !chunk.startsWith('/ColorSpace') &&
            !chunk.startsWith('endobj') &&
            !chunk.startsWith('xref')
          ) {
            filtered.push(chunk)
          }
        }
        if (filtered.length > 0) {
          return filtered.join(' ')
        }
      }

      return result
    }

    // 5. ZIP parser for DOCX (word/document.xml) and ODT (content.xml)
    function extractTextFromZipDoc(byteArr, rawStr, targetEntry) {
      // Find ZIP Local File Headers: 0x50 0x4B 0x03 0x04 (PK\x03\x04)
      let offset = 0
      const len = byteArr.length
      let accumulatedXml = ''

      while (offset < len - 30) {
        if (
          byteArr[offset] === 0x50 &&
          byteArr[offset + 1] === 0x4b &&
          byteArr[offset + 2] === 0x03 &&
          byteArr[offset + 3] === 0x04
        ) {
          const compMethod = byteArr[offset + 8] | (byteArr[offset + 9] << 8)
          const compSize =
            byteArr[offset + 18] |
            (byteArr[offset + 19] << 8) |
            (byteArr[offset + 20] << 16) |
            (byteArr[offset + 21] << 24)
          const uncompSize =
            byteArr[offset + 22] |
            (byteArr[offset + 23] << 8) |
            (byteArr[offset + 24] << 16) |
            (byteArr[offset + 25] << 24)
          const fileNameLen = byteArr[offset + 26] | (byteArr[offset + 27] << 8)
          const extraFieldLen = byteArr[offset + 28] | (byteArr[offset + 29] << 8)

          const nameStart = offset + 30
          let entryName = ''
          for (let n = 0; n < fileNameLen && nameStart + n < len; n++) {
            entryName += String.fromCharCode(byteArr[nameStart + n])
          }

          const dataStart = nameStart + fileNameLen + extraFieldLen
          const dataEnd = compSize > 0 ? dataStart + compSize : dataStart + uncompSize

          if (entryName === targetEntry || (targetEntry && entryName.endsWith(targetEntry))) {
            // Found target XML entry
            if (compMethod === 0) {
              // Stored (no compression)
              let xmlChunk = ''
              for (let d = dataStart; d < dataEnd && d < len; d++) {
                xmlChunk += String.fromCharCode(byteArr[d])
              }
              accumulatedXml += xmlChunk
            }
          }

          offset = dataStart + (compSize > 0 ? compSize : 1)
        } else {
          offset++
        }
      }

      // Also scan raw string for XML tags if stored uncompressed or partially compressed
      if (rawStr.indexOf('<w:t') !== -1 || rawStr.indexOf('<text:p') !== -1) {
        accumulatedXml += ' ' + rawStr
      }

      // Parse XML nodes
      let extracted = ''

      // DOCX: <w:t ...>Text</w:t> or <w:t>Text</w:t>
      const wtMatches = accumulatedXml.match(/<w:t[^>]*>([^<]+)<\/w:t>/g)
      if (wtMatches && wtMatches.length > 0) {
        for (let i = 0; i < wtMatches.length; i++) {
          extracted += wtMatches[i].replace(/<[^>]+>/g, '') + ' '
        }
      }

      // ODT: <text:p ...>Text</text:p> or <text:span ...>Text</text:span>
      const odtMatches = accumulatedXml.match(/<text:[a-z0-9-]+[^>]*>([^<]+)<\/text:[a-z0-9-]+>/g)
      if (odtMatches && odtMatches.length > 0) {
        for (let i = 0; i < odtMatches.length; i++) {
          extracted += odtMatches[i].replace(/<[^>]+>/g, '') + ' '
        }
      }

      // If XML tags extraction yielded text
      if (extracted.trim().length > 30) {
        return extracted
      }

      // Fallback: extract Latin strings
      const printableMatches = rawStr.match(/[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9\s.,;:\-_/()%$#@!'"?]{5,}/g)
      if (printableMatches && printableMatches.length > 0) {
        const cleanList = []
        for (let i = 0; i < printableMatches.length; i++) {
          const item = printableMatches[i].trim()
          if (
            !item.startsWith('word/') &&
            !item.startsWith('xl/') &&
            !item.startsWith('docProps/')
          ) {
            cleanList.push(item)
          }
        }
        return cleanList.join(' ')
      }

      return ''
    }

    // Execute extraction based on file extension
    // 0. Primary modern engine: $documents.toMarkdown (Skip Cloud / PocketBase)
    let extractedRawText = ''
    let usedToMarkdown = false
    let isScannedPdf = false

    if (
      fileName.endsWith('.pdf') ||
      fileName.endsWith('.docx') ||
      fileName.endsWith('.odt') ||
      fileName.endsWith('.doc')
    ) {
      try {
        const docResult = $documents.toMarkdown({ file: f })
        if (docResult && docResult.markdown && docResult.markdown.trim().length > 10) {
          extractedRawText = docResult.markdown.trim()
          usedToMarkdown = true
        }
      } catch (docErr) {
        console.log(
          '$documents.toMarkdown failed or not supported for file:',
          docErr?.message || docErr,
        )
        if (docErr && (docErr.status === 422 || (docErr.message || '').indexOf('OCR') !== -1)) {
          isScannedPdf = true
        }
      }
    }

    // 1. Fallback heuristic parsers if $documents.toMarkdown did not extract or for txt/md
    if (!extractedRawText) {
      const rawString = bytesToBinaryString(bytes)
      if (fileName.endsWith('.txt') || fileName.endsWith('.md')) {
        extractedRawText = rawString
      } else if (fileName.endsWith('.pdf')) {
        extractedRawText = extractTextFromPdf(rawString, bytes)
      } else if (fileName.endsWith('.docx') || fileName.endsWith('.doc')) {
        extractedRawText = extractTextFromZipDoc(bytes, rawString, 'word/document.xml')
      } else if (fileName.endsWith('.odt')) {
        extractedRawText = extractTextFromZipDoc(bytes, rawString, 'content.xml')
      } else {
        extractedRawText = rawString.replace(/[^\x20-\x7E\n\r\tÀ-ÿ]/g, ' ')
      }
    }

    if (!usedToMarkdown) {
      // Normalize spacing for heuristic extractions only
      extractedRawText = (extractedRawText || '').replace(/\s+/g, ' ').trim()
    }

    // Validate that some content was extracted
    if (!extractedRawText || extractedRawText.length < 15) {
      let fileTypeLabel = 'deste documento'
      if (fileName.endsWith('.pdf')) {
        return e.json(200, {
          success: false,
          error:
            'O PDF enviado parece ser uma imagem digitalizada ou não contém uma camada de texto pesquisável extraível. Sugerimos enviar o arquivo original em Word (.DOCX) ou copiar e colar as cláusulas diretamente no editor.',
          file_name: f.name,
        })
      }
      if (fileName.endsWith('.docx') || fileName.endsWith('.doc'))
        fileTypeLabel = 'deste arquivo Word (DOCX)'
      else if (fileName.endsWith('.odt')) fileTypeLabel = 'deste arquivo ODT'

      return e.json(200, {
        success: false,
        error:
          'Não foi possível extrair o texto ' +
          fileTypeLabel +
          '. O arquivo pode estar vazio ou corrompido. Você pode digitar ou colar a minuta diretamente no editor.',
        file_name: f.name,
      })
    }

    // AI Structuring Prompt
    const aiPrompt =
      'Você é um assistente especialista em redação e formatação de contratos contábeis e jurídicos no Brasil. ' +
      'Organize e estruture o texto abaixo como uma minuta/modelo completo e profissional de Contrato de Prestação de Serviços em Markdown bem formatado. ' +
      'Inclua:\n' +
      '1. Título do Contrato\n' +
      '2. Preâmbulo com identificação das Partes (Contratante e Contratada)\n' +
      '3. Objeto e escopo dos serviços detalhados\n' +
      '4. Cláusulas numeradas claras (obrigações da contratada, obrigações do contratante, prazos, periodicidade e valores de pagamento, reajuste, rescisão e aviso prévio, foro de eleição)\n' +
      '5. Espaço formal para data e assinaturas das partes e testemunhas.\n\n' +
      'Mantenha todos os dados, termos relevantes e cláusulas específicas encontradas no documento original.\n\n' +
      'DOCUMENTO BRUTO:\n' +
      extractedRawText.substring(0, 10000)

    let structuredContent = ''
    try {
      const agentResult = $ai.agent('contract-extractor').chat({
        user_id: userId,
        message: aiPrompt,
      })
      structuredContent = agentResult.content
    } catch (agentErr) {
      console.log('Agent contract-extractor fallback to $ai.chat:', agentErr)
      try {
        const fallbackResult = $ai.chat({
          model: 'fast',
          messages: [
            {
              role: 'system',
              content:
                'Você é um assistente especialista em estruturação e formatação de contratos contábeis e jurídicos em Markdown em português do Brasil.',
            },
            {
              role: 'user',
              content: aiPrompt,
            },
          ],
        })
        structuredContent = fallbackResult.choices[0].message.content
      } catch (fallbackErr) {
        console.log('Fallback AI chat also failed:', fallbackErr)
        structuredContent = extractedRawText
      }
    }

    return e.json(200, {
      success: true,
      extracted_content: structuredContent || extractedRawText,
      file_name: f.name,
      file_size: f.size,
    })
  },
  $apis.requireAuth(),
)
