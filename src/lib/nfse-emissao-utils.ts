/**
 * Utilitários do formulário de emissão de NFS-e (seções 1, 2, 3.1 e 4 da spec).
 * Funções puras — sem acesso a rede/PocketBase — para facilitar QA e reuso.
 */

export const UFS = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
] as const

export const FORMAS_PAGAMENTO = [
  { value: 'pix', label: 'PIX' },
  { value: 'boleto', label: 'Boleto' },
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'cartao', label: 'Cartão' },
  { value: 'a_prazo', label: 'A prazo' },
  { value: 'sem_pagamento', label: 'Sem pagamento' },
] as const

export const INDICADORES_IE = [
  { value: '1', label: 'Contribuinte ICMS' },
  { value: '2', label: 'Isento' },
  { value: '9', label: 'Não contribuinte' },
] as const

export function onlyDigits(v: string): string {
  return String(v || '').replace(/\D/g, '')
}

/** Máscara LGPD de CPF (000.000.000-00) ou CNPJ (00.000.000/0000-00). */
export function maskCpfCnpj(v: string): string {
  const d = onlyDigits(v).slice(0, 14)
  if (d.length <= 11) {
    return d
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
  }
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d{1,2})$/, '$1-$2')
}

export function maskCep(v: string): string {
  return onlyDigits(v)
    .slice(0, 8)
    .replace(/(\d{5})(\d{1,3})/, '$1-$2')
}

/** Aceita "1.234,56", "1234,56" e "1234.56". Inválido/vazio → 0. */
export function parseMoney(v: string): number {
  const s = String(v || '').trim()
  if (!s) return 0
  const normalizado = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s
  const n = Number(normalizado.replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

export function formatBRL(n: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n || 0)
}

/** Competência corrente no formato MM/AAAA. */
export function competenciaAtual(): string {
  const d = new Date()
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

export function isCompetenciaValida(v: string): boolean {
  return /^(0[1-9]|1[0-2])\/\d{4}$/.test(String(v || '').trim())
}

/** true quando a competência é de um mês futuro (bloqueia emissão). */
export function isCompetenciaFutura(v: string): boolean {
  if (!isCompetenciaValida(v)) return false
  const [mes, ano] = v.split('/').map(Number)
  const agora = new Date()
  return ano * 12 + mes > agora.getFullYear() * 12 + (agora.getMonth() + 1)
}

/** Substitui variáveis do tipo [VAR] no texto livre da discriminação. */
export function aplicarVariaveis(texto: string, vars: Record<string, string>): string {
  return String(texto || '').replace(/\[([A-Z_]+)\]/g, (chave, nome: string) => {
    const valor = vars[nome]
    return valor !== undefined ? valor : chave
  })
}

export interface NfseCalculo {
  valorServico: number
  descontoIncondicionado: number
  descontoCondicionado: number
  baseCalculo: number
  iss: number
  retencoesFederais: number
  totalRetencoes: number
  liquido: number
}

export interface NfseValoresForm {
  valor_servico: string
  desconto_incondicionado: string
  desconto_condicionado: string
  aliquota_iss: string
  iss_retido: boolean
  ret_ir: string
  ret_inss: string
  ret_pis: string
  ret_cofins: string
  ret_csll: string
}

export function calcularResumo(v: NfseValoresForm): NfseCalculo {
  const valorServico = parseMoney(v.valor_servico)
  const descontoIncondicionado = parseMoney(v.desconto_incondicionado)
  const baseCalculo = Math.max(0, valorServico - descontoIncondicionado)
  const iss = (baseCalculo * parseMoney(v.aliquota_iss)) / 100
  const retencoesFederais =
    parseMoney(v.ret_ir) +
    parseMoney(v.ret_inss) +
    parseMoney(v.ret_pis) +
    parseMoney(v.ret_cofins) +
    parseMoney(v.ret_csll)
  const totalRetencoes = retencoesFederais + (v.iss_retido ? iss : 0)
  return {
    valorServico,
    descontoIncondicionado,
    descontoCondicionado: parseMoney(v.desconto_condicionado),
    baseCalculo,
    iss,
    retencoesFederais,
    totalRetencoes,
    liquido: baseCalculo - totalRetencoes,
  }
}

export interface EmitenteInfo {
  id: string
  name: string
  tax_id: string
  fiscal_uf: string
  fiscal_municipio_ibge: string
  fiscal_ie: string
  fiscal_im: string
  fiscal_crt: string
  cert_a1_validade: string
}

export const CRT_LABELS: Record<string, string> = {
  '1': '1 — Simples Nacional',
  '2': '2 — Simples Nacional (excesso sublimite)',
  '3': '3 — Regime Normal',
}

export interface CertificadoStatus {
  ok: boolean
  label: string
  message: string
}

/** Status do certificado A1 a partir do campo users.cert_a1_validade. */
export function statusCertificadoA1(validade?: string): CertificadoStatus {
  const raw = String(validade || '').trim()
  if (!raw) {
    return {
      ok: false,
      label: 'Sem certificado',
      message: 'Certificado A1 não cadastrado para a empresa emitente.',
    }
  }
  const data = new Date(raw.length === 10 ? raw + 'T12:00:00' : raw)
  if (isNaN(data.getTime())) {
    return {
      ok: false,
      label: 'Sem certificado',
      message: 'Validade do certificado A1 inválida ou ausente.',
    }
  }
  const validoAte = data.toLocaleDateString('pt-BR')
  if (data.getTime() < Date.now()) {
    return {
      ok: false,
      label: `Expirado em ${validoAte}`,
      message: `O certificado A1 expirou em ${validoAte}. Renove o certificado antes de emitir.`,
    }
  }
  return {
    ok: true,
    label: `Válido até ${validoAte}`,
    message: `Certificado A1 válido até ${validoAte}.`,
  }
}

export interface PreFlightCtx {
  temEmitente: boolean
  certificado: CertificadoStatus
  ibgeEmitente: string
  ibgePrestacao: string
  codigoLc116: string
  competencia: string
  competenciasFechadas: string[]
  tomadorDoc: string
  tomadorNome: string
  descricao: string
  valorServico: number
}

export interface PreFlight {
  blocking: string[]
  warnings: string[]
  /** Campos com pendência de preenchimento/configuração (chaves do form). */
  campos: string[]
}

/**
 * Validação pré-voo: certificado, código IBGE, chaves fiscais (LC 116) e
 * bloqueio de competência — deve rodar ANTES de chamar a rota de emissão.
 */
export function validarPreVoo(ctx: PreFlightCtx): PreFlight {
  const blocking: string[] = []
  const warnings: string[] = []
  const campos: string[] = []

  if (!ctx.temEmitente) {
    blocking.push('Selecione a empresa emitente (cliente).')
    campos.push('emitente_id')
  }
  if (!ctx.certificado.ok) {
    blocking.push(`Certificado A1: ${ctx.certificado.message}`)
    campos.push('cert_a1')
  }
  if (onlyDigits(ctx.ibgeEmitente).length !== 7) {
    blocking.push('Código IBGE do município do emitente ausente ou inválido (7 dígitos).')
    campos.push('emitente_ibge')
  }
  if (onlyDigits(ctx.ibgePrestacao).length !== 7) {
    blocking.push('Código IBGE do município da prestação ausente ou inválido (7 dígitos).')
    campos.push('local_prestacao_ibge')
  }
  if (!String(ctx.codigoLc116 || '').trim()) {
    blocking.push('Código de tributação/item da LC 116 não informado.')
    campos.push('codigo_lc116')
  }
  if (!isCompetenciaValida(ctx.competencia)) {
    blocking.push('Competência contábil inválida — use o formato MM/AAAA.')
    campos.push('competencia')
  } else if (isCompetenciaFutura(ctx.competencia)) {
    blocking.push(
      'Competência contábil é futura — não é possível emitir para um período que ainda não começou.',
    )
    campos.push('competencia')
  } else if (ctx.competenciasFechadas.includes(ctx.competencia)) {
    blocking.push(
      `A competência ${ctx.competencia} está FECHADA na contabilidade — desbloqueie o período antes de emitir.`,
    )
    campos.push('competencia')
  }
  if (!onlyDigits(ctx.tomadorDoc)) {
    blocking.push('Informe o CPF/CNPJ do destinatário/tomador.')
    campos.push('tomador_doc')
  }
  if (!String(ctx.tomadorNome || '').trim()) {
    blocking.push('Informe o nome/razão social do destinatário/tomador.')
    campos.push('tomador_nome')
  }
  if (!String(ctx.descricao || '').trim()) {
    blocking.push('Informe a descrição/discriminação do serviço.')
    campos.push('descricao')
  }
  if (!(ctx.valorServico > 0)) {
    blocking.push('O valor do serviço deve ser maior que zero.')
    campos.push('valor_servico')
  }

  return { blocking, warnings, campos }
}

/** Chaves canônicas de campo destacado no formulário (PreFlight.campos). */
export type NfseCampoChave =
  | 'emitente_id'
  | 'emitente_ibge'
  | 'cert_a1'
  | 'tomador_doc'
  | 'tomador_nome'
  | 'tomador_municipio_ibge'
  | 'descricao'
  | 'codigo_lc116'
  | 'local_prestacao_ibge'
  | 'competencia'
  | 'valor_servico'
  | 'api_key_gateway'

/** Chaves de campo aceitas — filtra valores inesperados. */
export function ehCampoConhecido(chave: string): chave is NfseCampoChave {
  return [
    'emitente_id',
    'emitente_ibge',
    'cert_a1',
    'tomador_doc',
    'tomador_nome',
    'tomador_municipio_ibge',
    'descricao',
    'codigo_lc116',
    'local_prestacao_ibge',
    'competencia',
    'valor_servico',
    'api_key_gateway',
  ].includes(chave)
}

/** Lista de competências fechadas vinda de fiscal_settings.config (json). */
export function extrairCompetenciasFechadas(config: unknown): string[] {
  if (!config || typeof config !== 'object') return []
  const lista = (config as Record<string, unknown>)['competencias_fechadas']
  if (!Array.isArray(lista)) return []
  return lista.map((c) => String(c || '').trim()).filter(Boolean)
}

/** Número + série automáticos sugeridos (edição restrita a admin na UI). */
export function sugerirNumeracao(
  serieAtual: string,
  ultima: string | undefined,
): { serie: string; numero: string } {
  const proximo = String((Number(ultima || '0') || 0) + 1)
  return { serie: serieAtual || '1', numero: proximo.padStart(6, '0') }
}
