/**
 * Detecção de intenção de documento/relatório na mensagem do USUÁRIO.
 *
 * Usado pelo AssistenteVila para exibir os botões de exportação (MD/TXT/DOC/PDF)
 * SOMENTE quando o usuário pediu um documento — "faça um relatório", "deixe um
 * relatório pronto", "produza um arquivo", "imprima", "exporte", "planilha" etc.
 * — e não em toda resposta do agente.
 *
 * Roda na RENDERIZAÇÃO (sem migration): como a thread tem user+assistant em
 * pares, a heurística é aplicada à pergunta do usuário que precedeu cada
 * resposta — funcionando também para conversas antigas já gravadas no banco.
 *
 * Dois níveis:
 *  - Substantivos de documento/arte fato (relatório, arquivo, planilha, PDF…)
 *    disparam SOZINHOS.
 *  - Verbos de produção (faça, monte, gere, deixe…) só disparam acompanhados
 *    de um substantivo — evita falso positivo em "crie uma fatura".
 *  - Verbos que inherently produzem arquivo (imprima, exporte, baixar)
 *    disparam sozinhos.
 *
 * Normalização: minúsculas + remoção de acentos (NFD), para cobrir variações
 * como "relatório"/"relatorio" com uma única lista de gatilhos.
 */

// Substantivos de documento/arte fato — disparam sozinhos.
const DOC_NOUN_REGEX =
  /\b(relatori\w*|arquivos?|documentos?|planilhas?|pdf|docx?|xlsx?|excel|word|csv|resumo|ata\b|oficio\w*|declaracao\w*|guia\w*|procuracao\w*|contrato\w*|recibo\w*|notas?\s+fiscais?|planilha\w*)\b/i

// Verbos que por si só produzem arquivo/imprensa — disparam sozinhos.
const DIRECT_EXPORT_VERB_REGEX = /\b(imprim\w*|export\w*|baixar|baixe|download\w*|salve)\b/i

// Verbos de produção/geração — só disparam quando há substantivo de documento
// na MESMA mensagem ("faça um relatório" ✓, "crie uma fatura" ✗).
const PRODUCTION_VERB_REGEX =
  /\b(fac\w*|deix\w*|prepar\w*|mont\w*|ger\w*|produz\w*|elabor\w*|cri\w*|gere)\b/i

/** true quando a mensagem do usuário pede um documento/relatório/arquivo. */
export function hasDocumentRequestIntent(text: unknown): boolean {
  if (typeof text !== 'string' || !text.trim()) return false
  const normalized = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  if (DOC_NOUN_REGEX.test(normalized)) return true
  if (DIRECT_EXPORT_VERB_REGEX.test(normalized)) return true
  // "produza um arquivo", "monte a planilha", "deixe o relatório pronto"…
  return PRODUCTION_VERB_REGEX.test(normalized) && DOC_NOUN_REGEX.test(normalized)
}

export default hasDocumentRequestIntent
