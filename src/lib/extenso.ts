/**
 * Utilitário para conversão de valores monetários numéricos em reais por extenso.
 * Ex: 250 -> "duzentos e cinquenta reais"
 * Ex: 1500.50 -> "um mil e quinhentos reais e cinquenta centavos"
 * Ex: 1 -> "um real"
 * Ex: 0.25 -> "vinte e cinco centavos"
 */

const UNIDADES = [
  '',
  'um',
  'dois',
  'três',
  'quatro',
  'cinco',
  'seis',
  'sete',
  'oito',
  'nove',
  'dez',
  'onze',
  'doze',
  'treze',
  'quatorze',
  'quinze',
  'dezesseis',
  'dezessete',
  'dezoito',
  'dezenove',
]

const DEZENAS = [
  '',
  '',
  'vinte',
  'trinta',
  'quarenta',
  'cinquenta',
  'sessenta',
  'setenta',
  'oitenta',
  'noventa',
]

const CENTENAS = [
  '',
  'cento',
  'duzentos',
  'trezentos',
  'quatrocentos',
  'quinhentos',
  'seiscentos',
  'setecentos',
  'oitocentos',
  'novecentos',
]

/**
 * Converte um número de 1 a 999 em palavras
 */
function centenasPorExtenso(n: number): string {
  if (n === 0) return ''
  if (n === 100) return 'cem'

  const c = Math.floor(n / 100)
  const resto = n % 100

  const partes: string[] = []
  if (c > 0) partes.push(CENTENAS[c])

  if (resto > 0) {
    if (resto < 20) {
      partes.push(UNIDADES[resto])
    } else {
      const d = Math.floor(resto / 10)
      const u = resto % 10
      partes.push(DEZENAS[d])
      if (u > 0) partes.push(UNIDADES[u])
    }
  }

  return partes.join(' e ')
}

/**
 * Converte um valor numérico em reais por extenso
 */
/**
 * Converte um número inteiro (ou percentual) em palavras em português (0 a 100).
 */
export function numeroPorExtenso(num: number): string {
  const n = Math.round(Math.abs(Number(num) || 0))
  if (n === 0) return 'zero'
  if (n <= 999) return centenasPorExtenso(n)
  return String(n)
}

/**
 * Converte um percentual em string formatada: "10% (DEZ POR CENTO)"
 * Se <= 0 ou nulo, retorna string vazia.
 */
export function percentualPorExtenso(pct?: number | null): string {
  const val = Number(pct)
  if (isNaN(val) || val <= 0) return ''
  const formattedNum = Number.isInteger(val)
    ? String(val)
    : new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }).format(
        val,
      )
  const extenso = numeroPorExtenso(val).toUpperCase()
  return `${formattedNum}% (${extenso} POR CENTO)`
}

export function valorPorExtenso(valor: number): string {
  const num = Math.abs(Number(valor) || 0)
  if (num === 0) return 'zero reais'

  // Arredonda para centavos com precisão
  const totalCentavos = Math.round(num * 100)
  const inteiros = Math.floor(totalCentavos / 100)
  const centavos = totalCentavos % 100

  const partesReais: string[] = []

  if (inteiros > 0) {
    // Quebrar em grupos de 3 dígitos: bilhões, milhões, milhares, unidades
    const bilhoes = Math.floor(inteiros / 1_000_000_000) % 1000
    const milhoes = Math.floor(inteiros / 1_000_000) % 1000
    const milhares = Math.floor(inteiros / 1000) % 1000
    const unidades = inteiros % 1000

    if (bilhoes > 0) {
      const ext = centenasPorExtenso(bilhoes)
      partesReais.push(`${ext} ${bilhoes === 1 ? 'bilhão' : 'bilhões'}`)
    }

    if (milhoes > 0) {
      const ext = centenasPorExtenso(milhoes)
      partesReais.push(`${ext} ${milhoes === 1 ? 'milhão' : 'milhões'}`)
    }

    if (milhares > 0) {
      // Regra comum em contratos: "um mil" ou "mil"
      const ext = milhares === 1 ? 'um mil' : centenasPorExtenso(milhares) + ' mil'
      partesReais.push(ext)
    }

    if (unidades > 0) {
      partesReais.push(centenasPorExtenso(unidades))
    }
  }

  let textoReais = ''
  if (inteiros > 0) {
    textoReais = partesReais.join(' e ')
    const moeda = inteiros === 1 ? 'real' : 'reais'
    textoReais = `${textoReais} ${moeda}`
  }

  let textoCentavos = ''
  if (centavos > 0) {
    const extCentavos = centenasPorExtenso(centavos)
    const moedaCentavos = centavos === 1 ? 'centavo' : 'centavos'
    textoCentavos = `${extCentavos} ${moedaCentavos}`
  }

  if (textoReais && textoCentavos) {
    return `${textoReais} e ${textoCentavos}`
  }

  return textoReais || textoCentavos || 'zero reais'
}
