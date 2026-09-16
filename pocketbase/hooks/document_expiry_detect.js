// Route to extract document content and detect expiry dates
// Accepts PDF, DOCX, ODT, TXT, XML and uses server-side text extraction + AI detection
// Returns detected expiry_date if found, for user confirmation in frontend

routerAdd(
  'POST',
  '/backend/v1/detect-document-expiry',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('Autenticação necessária')

    const uploaded = e.findUploadedFiles('file')
    if (!uploaded || uploaded.length === 0) {
      return e.badRequestError('Nenhum arquivo enviado')
    }

    const f = uploaded[0]
    const fileName = (f.name || '').toLowerCase()

    let rawText = ''
    let truncated = false

    // 1. Try $documents.toMarkdown if PDF / DOCX
    if (fileName.endsWith('.pdf') || fileName.endsWith('.docx') || fileName.endsWith('.xlsx')) {
      try {
        const docRes = $documents.toMarkdown({ file: f })
        rawText = docRes.markdown || ''
        truncated = !!docRes.truncated
      } catch (docErr) {
        console.log(
          'Notice: $documents.toMarkdown threw, fallback to stream/byte reader:',
          docErr?.message || docErr,
        )
      }
    }

    // 2. Fallback byte reading if rawText is empty or for text files (.txt, .xml, etc.)
    if (!rawText && f.size <= 10485760) {
      try {
        const reader = f.reader.open()
        try {
          const bytes = new Uint8Array(f.size)
          let total = 0
          while (total < f.size) {
            const n = reader.read(bytes.subarray(total))
            if (n <= 0) break
            total += n
          }
          let str = ''
          const chunkSz = 8192
          for (let i = 0; i < total; i += chunkSz) {
            const end = Math.min(i + chunkSz, total)
            let chunk = ''
            for (let j = i; j < end; j++) {
              chunk += String.fromCharCode(bytes[j])
            }
            str += chunk
          }
          // Extract printable strings
          const matches = str.match(/[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9\s.,;:\-_/()%$#@!'"?]{4,}/g)
          if (matches) {
            rawText = matches.slice(0, 500).join(' ')
          }
        } finally {
          reader.close()
        }
      } catch (readErr) {
        console.log('Error in fallback byte read:', readErr)
      }
    }

    // 3. RegEx heuristics for Brazilian dates: "Validade: DD/MM/AAAA", "Vence em DD/MM/AAAA", "Vencimento: DD/MM/AAAA", etc.
    let detectedDate = ''
    let confidence = 'none'

    if (rawText) {
      const regexList = [
        /(?:validade|vencimento|venc|expir(?:a|ação)|valido\s+at[eé]|vig[eê]ncia)\s*[:=-]?\s*(\d{2})[\/.-](\d{2})[\/.-](\d{4})/i,
        /(\d{2})[\/.-](\d{2})[\/.-](\d{4})\s*(?:validade|vencimento)/i,
      ]

      for (let r = 0; r < regexList.length; r++) {
        const match = rawText.match(regexList[r])
        if (match && match[1] && match[2] && match[3]) {
          const d = match[1]
          const m = match[2]
          const y = match[3]
          // Check reasonable year (e.g. 2024 - 2040)
          const yearNum = parseInt(y, 10)
          const monthNum = parseInt(m, 10)
          const dayNum = parseInt(d, 10)
          if (
            yearNum >= 2020 &&
            yearNum <= 2045 &&
            monthNum >= 1 &&
            monthNum <= 12 &&
            dayNum >= 1 &&
            dayNum <= 31
          ) {
            detectedDate = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
            confidence = 'regex'
            break
          }
        }
      }

      // 4. If no regex match, ask $ai.chat (fast model) to detect expiry date
      if (!detectedDate && rawText.length > 20) {
        try {
          const prompt = `Analise o texto extraído do documento abaixo e verifique se há alguma data de validade, data de vencimento ou vigência final indicada.
Se houver uma data de validade clara para o documento (por exemplo: certificado digital, CND, alvará, licença, procuração, etc.), retorne APENAS um JSON no formato {"has_expiry": true, "expiry_date": "YYYY-MM-DD"}.
Se NÃO houver data de validade ou se for ambígua, retorne APENAS {"has_expiry": false, "expiry_date": ""}.
Texto:
${rawText.substring(0, 3000)}`

          const aiRes = $ai.chat({
            model: 'fast',
            messages: [
              {
                role: 'system',
                content:
                  'Você é um assistente de extração de dados cadastrais e datas de documentos em português do Brasil.',
              },
              { role: 'user', content: prompt },
            ],
          })

          const content = aiRes?.choices?.[0]?.message?.content || ''
          const jsonMatch = content.match(/\{[\s\S]*\}/)
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0])
            if (
              parsed.has_expiry &&
              parsed.expiry_date &&
              /^\d{4}-\d{2}-\d{2}$/.test(parsed.expiry_date)
            ) {
              detectedDate = parsed.expiry_date
              confidence = 'ai'
            }
          }
        } catch (aiErr) {
          console.log(
            'Notice: $ai.chat expiry detection failed or skipped:',
            aiErr?.message || aiErr,
          )
        }
      }
    }

    return e.json(200, {
      success: true,
      has_detected_expiry: !!detectedDate,
      detected_expiry_date: detectedDate || null,
      confidence: confidence,
      file_name: f.name,
      truncated: truncated,
    })
  },
  $apis.requireAuth(),
)
