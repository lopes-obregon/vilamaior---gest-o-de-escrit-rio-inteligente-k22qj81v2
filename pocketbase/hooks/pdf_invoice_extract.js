// @deps pako@2.1.0
routerAdd(
  'POST',
  '/backend/v1/extract-invoice',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('auth required')

    const uploaded = e.findUploadedFiles('file')
    if (!uploaded || uploaded.length === 0) return e.badRequestError('Nenhum arquivo enviado')

    const f = uploaded[0]
    if (!f.name.toLowerCase().endsWith('.pdf'))
      return e.badRequestError('Apenas arquivos PDF são aceitos')
    if (f.size > 5242880) return e.badRequestError('Arquivo muito grande. Máximo 5MB.')

    const bytes = f.bytes
    if (!bytes || bytes.length === 0) return e.badRequestError('Não foi possível ler o arquivo')

    let raw = ''
    const chunkSz = 8192
    for (let i = 0; i < bytes.length; i += chunkSz) {
      const end = Math.min(i + chunkSz, bytes.length)
      let chunk = ''
      for (let j = i; j < end; j++) chunk += String.fromCharCode(bytes[j])
      raw += chunk
    }

    let inflateFn = null
    try {
      inflateFn = require('pako').inflate
    } catch (_) {}

    function decodeStr(s) {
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

    function extractText(content) {
      let t = ''
      const r1 = /\(((?:[^()\\]|\\.)*)\)\s*Tj/g
      let m
      while ((m = r1.exec(content)) !== null) t += decodeStr(m[1])
      const r2 = /\[([\s\S]*?)\]\s*TJ/g
      while ((m = r2.exec(content)) !== null) {
        const strs = m[1].match(/\(((?:[^()\\]|\\.)*)\)/g)
        if (strs)
          for (let k = 0; k < strs.length; k++)
            t += decodeStr(strs[k].substring(1, strs[k].length - 1))
      }
      return t
    }

    let text = ''
    const sr = /stream\r?\n([\s\S]*?)endstream/g
    let match
    while ((match = sr.exec(raw)) !== null) {
      const sc = match[1]
      const before = raw.substring(Math.max(0, match.index - 300), match.index)
      const isFlate = before.indexOf('FlateDecode') !== -1
      if (isFlate && inflateFn) {
        try {
          const c = new Uint8Array(sc.length)
          for (let i = 0; i < sc.length; i++) c[i] = sc.charCodeAt(i) & 0xff
          const inf = inflateFn(c)
          let s = ''
          for (let i = 0; i < inf.length; i++) s += String.fromCharCode(inf[i])
          text += extractText(s)
        } catch (_) {}
      } else if (!isFlate) {
        text += extractText(sc)
      }
    }

    text = text.replace(/\s+/g, ' ').trim()

    if (!text || text.length < 10) {
      return e.json(200, {
        success: false,
        error:
          'Não foi possível extrair texto do PDF. O arquivo pode ser uma imagem escaneada. OCR não é suportado — favor inserir os dados manualmente.',
      })
    }

    const aiResult = $ai.chat({
      model: 'fast',
      messages: [
        {
          role: 'system',
          content:
            "Você é um assistente que extrai dados de faturas, notas fiscais e recibos em português brasileiro. Analise o texto extraído de um PDF e retorne APENAS um objeto JSON válido (sem markdown, sem texto adicional) com os campos: description (string com a descrição do documento), amount (número decimal sem formatação de moeda, apenas o valor numérico), type (string: 'entrada' para receitas ou 'saida' para despesas), date (string no formato YYYY-MM-DD), category (string com a categoria, ex: Serviços, Aluguel, Material, Tecnologia).",
        },
        {
          role: 'user',
          content:
            'Extraia os dados financeiros do seguinte texto extraído de uma fatura/nota fiscal:\n\n' +
            text.substring(0, 4000),
        },
      ],
    })

    let aiText = aiResult.choices[0].message.content
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
    const js = aiText.indexOf('{'),
      je = aiText.lastIndexOf('}')
    if (js !== -1 && je !== -1) aiText = aiText.substring(js, je + 1)

    let parsed
    try {
      parsed = JSON.parse(aiText)
    } catch (err) {
      return e.json(200, {
        success: false,
        error: 'Não foi possível processar os dados da fatura. Tente inserir manualmente.',
      })
    }

    if (!parsed.description || typeof parsed.amount !== 'number' || !parsed.type || !parsed.date) {
      return e.json(200, {
        success: false,
        error: 'Dados extraídos incompletos. Tente inserir manualmente.',
      })
    }

    if (parsed.type !== 'entrada' && parsed.type !== 'saida') {
      const lt = String(parsed.type).toLowerCase()
      parsed.type =
        lt.indexOf('entrada') !== -1 || lt.indexOf('receita') !== -1 ? 'entrada' : 'saida'
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) {
      const bm = String(parsed.date).match(/(\d{2})\/(\d{2})\/(\d{4})/)
      parsed.date = bm ? bm[3] + '-' + bm[2] + '-' + bm[1] : new Date().toISOString().slice(0, 10)
    }
    if (!parsed.category) parsed.category = ''

    return e.json(200, {
      success: true,
      data: {
        description: String(parsed.description),
        amount: Number(parsed.amount),
        type: parsed.type,
        date: parsed.date,
        category: String(parsed.category),
      },
    })
  },
  $apis.requireAuth(),
)
