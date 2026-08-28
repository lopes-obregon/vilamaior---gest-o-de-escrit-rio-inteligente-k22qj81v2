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
    const allowed = ['.pdf', '.docx', '.txt', '.doc', '.rtf', '.md']
    let valid = false
    for (let i = 0; i < allowed.length; i++) {
      if (fileName.endsWith(allowed[i])) {
        valid = true
        break
      }
    }

    if (!valid) {
      return e.badRequestError('Formato inválido. Envie arquivos PDF, DOCX, TXT ou MD.')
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
      return e.badRequestError('Não foi possível ler o arquivo.')
    }

    let raw = ''
    const chunkSz = 8192
    for (let i = 0; i < bytes.length; i += chunkSz) {
      const end = Math.min(i + chunkSz, bytes.length)
      let chunk = ''
      for (let j = i; j < end; j++) {
        chunk += String.fromCharCode(bytes[j])
      }
      raw += chunk
    }

    let extractedRawText = ''

    if (fileName.endsWith('.txt') || fileName.endsWith('.md')) {
      extractedRawText = raw
    } else if (fileName.endsWith('.pdf')) {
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

      function parsePdfStreams(content) {
        let t = ''
        const r1 = /\(((?:[^()\\]|\\.)*)\)\s*Tj/g
        let m
        while ((m = r1.exec(content)) !== null) t += decodePdfStr(m[1]) + ' '
        const r2 = /\[([\s\S]*?)\]\s*TJ/g
        while ((m = r2.exec(content)) !== null) {
          const strs = m[1].match(/\(((?:[^()\\]|\\.)*)\)/g)
          if (strs) {
            for (let k = 0; k < strs.length; k++) {
              t += decodePdfStr(strs[k].substring(1, strs[k].length - 1)) + ' '
            }
          }
        }
        return t
      }

      let pdfText = ''
      const sr = /stream\r?\n([\s\S]*?)endstream/g
      let match
      while ((match = sr.exec(raw)) !== null) {
        const sc = match[1]
        const before = raw.substring(Math.max(0, match.index - 300), match.index)
        const isFlate = before.indexOf('FlateDecode') !== -1
        if (!isFlate) {
          pdfText += parsePdfStreams(sc) + '\n'
        }
      }

      if (pdfText.trim().length > 30) {
        extractedRawText = pdfText
      } else {
        const printableMatches = raw.match(/[A-Za-zÀ-ÿ0-9\s.,;:\-_/()%$#@!'"?]{4,}/g)
        if (printableMatches && printableMatches.length > 0) {
          extractedRawText = printableMatches.join(' ')
        }
      }
    } else if (fileName.endsWith('.docx')) {
      const wtMatches = raw.match(/<w:t[^>]*>([^<]+)<\/w:t>/g)
      if (wtMatches && wtMatches.length > 0) {
        extractedRawText = wtMatches
          .map(function (m) {
            return m.replace(/<[^>]+>/g, '')
          })
          .join(' ')
      } else {
        const printableMatches = raw.match(/[A-Za-zÀ-ÿ0-9\s.,;:\-_/()%$#@!'"?]{4,}/g)
        if (printableMatches && printableMatches.length > 0) {
          extractedRawText = printableMatches.join(' ')
        }
      }
    } else {
      extractedRawText = raw.replace(/[^\x20-\x7E\n\r\tÀ-ÿ]/g, ' ')
    }

    extractedRawText = extractedRawText.replace(/\s+/g, ' ').trim()

    let aiPrompt =
      'Você é um assistente especialista em redação e formatação de contratos contábeis e jurídicos. ' +
      'Organize e estruture o texto abaixo como uma minuta/modelo completo de Contrato de Prestação de Serviços em Markdown bem formatado. ' +
      'Inclua título, preâmbulo (Contratante e Contratada), objeto, cláusulas numeradas claras (obrigações, prazos, rescisão, foro), serviços e espaço para valores e assinaturas. ' +
      'Mantenha todas as informações e termos relevantes encontrados no documento original.\n\n' +
      'DOCUMENTO BRUTO:\n' +
      (extractedRawText ? extractedRawText.substring(0, 8000) : 'Nome do arquivo: ' + f.name)

    let structuredContent = ''
    try {
      const agentResult = $ai.agent('contract-extractor').chat({
        user_id: userId,
        message: aiPrompt,
      })
      structuredContent = agentResult.content
    } catch (agentErr) {
      console.log('Agent error, falling back to $ai.chat:', agentErr)
      const fallbackResult = $ai.chat({
        model: 'fast',
        messages: [
          {
            role: 'system',
            content:
              'Você é um assistente especialista em estruturação e formatação de contratos em Markdown em português do Brasil.',
          },
          {
            role: 'user',
            content: aiPrompt,
          },
        ],
      })
      structuredContent = fallbackResult.choices[0].message.content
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
