import pb from '@/lib/pocketbase/client'
import { getMeuEscritorio } from '@/services/escritorios'
import { withRetry } from '@/lib/pocketbase/retry'

/**
 * Serviço frontend do módulo fiscal NFS-e (Parte 3).
 *
 * Configurações fiscais (fiscal_settings, 1:1 com escritorios) + chamadas às
 * rotas do backend fiscal (settings / emit / status / cancel), que aplicam o
 * gate 0.0.297 (cargo admin/contador OU dono da fatura via created_by).
 *
 * A api_key do provedor NUNCA é retornada pelo backend nem lida aqui: o campo
 * é `hidden` na coleção e a UI mostra apenas "configurada/não configurada".
 */

export type FiscalAmbiente = 'HOMOLOGATION' | 'PRODUCTION'
export type FiscalProvider = 'focus_nfe' | 'none'

/** Configuração fiscal do escritório (fiscal_settings) — sem api_key. */
export interface FiscalSettings {
  id: string
  escritorio_id: string
  provider: FiscalProvider
  issuer_uf: string
  municipio_ibge: string
  ambiente: FiscalAmbiente
  /** true quando a api_key já foi configurada (o valor nunca volta do backend). */
  api_key_configured: boolean
  enabled: boolean
  cnae_code: string
  item_lista_servico: string
  codigo_tributario_municipio: string
  aliquota: number
  iss_retido: boolean
  descricao_padrao: string
  /** Bloco json livre da coleção fiscal_settings (ex.: competencias_fechadas). */
  config: Record<string, unknown> | null
}

/** Documento fiscal (fiscal_documents) — payload das rotas /backend/v1/fiscal/*. */
export interface FiscalDocument {
  id: string
  invoice_id: string
  client_id: string
  status: 'pendente_envio' | 'processando' | 'autorizada' | 'cancelada' | 'rejeitada' | string
  provedor: string
  external_id: string
  numero: string
  serie: string
  valor: number
  ambiente: string
  pdf_url: string
  xml_url: string
  verification_code: string
  error_message: string
  data_emissao: string
  created: string
  updated: string
}

export interface FiscalResult {
  success: boolean
  message: string
  /** Texto de erro devolvido pelo backend em falhas de transmissão. */
  error?: string
  document: FiscalDocument | null
}

const VALID_UFS = [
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
]

/** Resolve o escritório do usuário (auth.escritorio_id -> cadastro ativo). */
export async function resolveFiscalEscritorioId(): Promise<string> {
  const authModel = pb.authStore.model as { escritorio_id?: string; id?: string } | null
  if (authModel?.escritorio_id) return authModel.escritorio_id
  const esc = await getMeuEscritorio()
  if (esc?.id) return esc.id
  throw new Error(
    'Escritório não vinculado ao seu usuário. Salve o cadastro em Dados do Escritório antes de usar o módulo fiscal.',
  )
}

function mapRecordToSettings(o: Record<string, unknown>): FiscalSettings {
  return {
    id: String(o.id || ''),
    escritorio_id: String(o.escritorio_id || ''),
    provider: (o.provider as FiscalProvider) || 'none',
    issuer_uf: String(o.issuer_uf || ''),
    municipio_ibge: String(o.municipio_ibge || ''),
    ambiente: (o.ambiente as FiscalAmbiente) || 'HOMOLOGATION',
    // fiscal_settings.api_key é hidden: o valor NUNCA volta — só o indicador.
    api_key_configured: Boolean(o.api_key_configured ?? false),
    enabled: Boolean(o.enabled ?? true),
    cnae_code: String(o.cnae_code || ''),
    item_lista_servico: String(o.item_lista_servico || ''),
    codigo_tributario_municipio: String(o.codigo_tributario_municipio || ''),
    aliquota: Number(o.aliquota) || 0,
    iss_retido: Boolean(o.iss_retido ?? false),
    descricao_padrao: String(o.descricao_padrao || ''),
    config: normalizarConfigJson(o.config),
  }
}

/** Aceita objeto já parseado ou string json — devolve objeto ou null. */
function normalizarConfigJson(v: unknown): Record<string, unknown> | null {
  if (!v) return null
  if (typeof v === 'object') return v as Record<string, unknown>
  if (typeof v === 'string') {
    try {
      const p = JSON.parse(v) as unknown
      return p && typeof p === 'object' ? (p as Record<string, unknown>) : null
    } catch {
      return null
    }
  }
  return null
}

function fiscalErrorMessage(err: unknown, fallback: string): string {
  const e = err as { response?: { message?: string; data?: unknown }; message?: string }
  const respMsg = e?.response?.message
  return (typeof respMsg === 'string' && respMsg) || e?.message || fallback
}

/**
 * Carrega as configurações fiscais do escritório via rota do backend
 * (GET /backend/v1/fiscal/settings) — devolve os campos sanitizados e o
 * indicador api_key_configured (o campo hidden api_key NUNCA volta).
 * Retorna null quando o escritório ainda não tem registro (primeira configuração).
 */
export async function getFiscalSettings(): Promise<FiscalSettings | null> {
  try {
    const res = await pb.send<{ success: boolean; settings: Record<string, unknown> | null }>(
      '/backend/v1/fiscal/settings',
      { method: 'GET' },
    )
    if (!res || !res.settings) return null
    return mapRecordToSettings(res.settings)
  } catch (err: unknown) {
    // Sem configuração ainda o backend responde 200 com settings null; qualquer
    // outro erro (rede/permissão) sobe com mensagem em português.
    throw new Error(fiscalErrorMessage(err, 'Falha ao carregar as Configurações Fiscais.'))
  }
}

export interface FiscalSettingsInput {
  provider: FiscalProvider
  issuer_uf: string
  municipio_ibge: string
  ambiente: FiscalAmbiente
  /** Enviar somente para (re)definir a chave; vazio/undefined mantém a atual. */
  api_key?: string
  enabled: boolean
  cnae_code?: string
  item_lista_servico?: string
  codigo_tributario_municipio?: string
  aliquota?: number
  iss_retido?: boolean
  descricao_padrao?: string
}

/** Validação local (mensagens em português) antes de gravar. */
function validateSettings(input: FiscalSettingsInput): string | null {
  if (!input.provider || input.provider === 'none') {
    return 'Selecione o provedor de NFS-e (ex.: Focus NFe).'
  }
  if (!VALID_UFS.includes(String(input.issuer_uf || '').toUpperCase())) {
    return 'Informe a UF emissora válida (sigla com 2 letras, ex.: MS).'
  }
  const ibge = String(input.municipio_ibge || '').trim()
  if (!/^\d{7}$/.test(ibge)) {
    return 'O código IBGE do município deve ter exatamente 7 dígitos.'
  }
  if (input.ambiente !== 'HOMOLOGATION' && input.ambiente !== 'PRODUCTION') {
    return 'Selecione o ambiente: Homologação ou Produção.'
  }
  return null
}

/**
 * Salva (cria ou atualiza) as configurações fiscais do escritório.
 * Regras da coleção: create/update exigem role admin.
 */
export async function saveFiscalSettings(input: FiscalSettingsInput): Promise<FiscalSettings> {
  const erro = validateSettings(input)
  if (erro) throw new Error(erro)

  const escritorioId = await resolveFiscalEscritorioId()
  const existente = await getFiscalSettings()

  const data: Record<string, unknown> = {
    escritorio_id: escritorioId,
    provider: input.provider,
    issuer_uf: String(input.issuer_uf || '').toUpperCase(),
    municipio_ibge: String(input.municipio_ibge || '').trim(),
    ambiente: input.ambiente,
    enabled: input.enabled,
    cnae_code: String(input.cnae_code || '').trim(),
    item_lista_servico: String(input.item_lista_servico || '').trim(),
    codigo_tributario_municipio: String(input.codigo_tributario_municipio || '').trim(),
    aliquota: Number(input.aliquota) || 0,
    iss_retido: Boolean(input.iss_retido),
    descricao_padrao: String(input.descricao_padrao || '').trim(),
  }

  // api_key: só grava quando o usuário digitou uma nova. O campo é `hidden`
  // (write-only na prática): nunca é devolvido por leitura.
  if (input.api_key && String(input.api_key).trim()) {
    data.api_key = String(input.api_key).trim()
  }

  let saved: Record<string, unknown>
  if (existente?.id) {
    saved = (await withRetry(() =>
      pb.collection('fiscal_settings').update(existente.id, data),
    )) as unknown as Record<string, unknown>
  } else {
    if (!input.api_key || !String(input.api_key).trim()) {
      throw new Error(
        'Informe a chave de API (api_key) do provedor no primeiro salvamento das Configurações Fiscais.',
      )
    }
    saved = (await withRetry(() =>
      pb.collection('fiscal_settings').create(data),
    )) as unknown as Record<string, unknown>
  }

  const mapped = mapRecordToSettings(saved)
  // create/update respondem sem o campo hidden — reflete "configurada" a partir
  // da própria operação (definiu api_key => configurada; senão mantém o estado).
  if (input.api_key && String(input.api_key).trim()) mapped.api_key_configured = true
  else if (existente?.api_key_configured) mapped.api_key_configured = true
  return mapped
}

/** Estado atual da api_key conforme o backend (sem expor o valor). */
export async function getFiscalApiKeyStatus(): Promise<boolean> {
  const settings = await getFiscalSettings()
  return Boolean(settings?.api_key_configured)
}

/** POST /backend/v1/fiscal/emit — emite a NFS-e da fatura no provedor. */
export async function emitirNfse(invoiceId: string): Promise<FiscalResult> {
  try {
    return await pb.send<FiscalResult>('/backend/v1/fiscal/emit', {
      method: 'POST',
      body: JSON.stringify({ invoice_id: invoiceId }),
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err: unknown) {
    throw new Error(fiscalErrorMessage(err, 'Falha ao emitir a NFS-e. Tente novamente.'))
  }
}

export interface EmitenteFiscal {
  id: string
  name: string
  tax_id: string
  email: string
  phone: string
  role: string
  classification: string
  fiscal_uf: string
  fiscal_municipio_ibge: string
  fiscal_ie: string
  fiscal_im: string
  fiscal_crt: string
  cert_a1_validade: string
  certificado_valido: boolean
}

/**
 * GET /backend/v1/fiscal/emitentes?q=... — busca empresas emitentes (coleção
 * users do escritório do usuário) por CNPJ/CPF ou razão social, com os dados
 * fiscais preenchidos automaticamente (UF, município IBGE, IE, IM, CRT, cert).
 */
export async function buscarEmitentes(q: string, limit = 25): Promise<EmitenteFiscal[]> {
  try {
    const res = await pb.send<{ success: boolean; emitentes: EmitenteFiscal[] }>(
      `/backend/v1/fiscal/emitentes?limit=${limit}&q=${encodeURIComponent(q || '')}`,
      { method: 'GET' },
    )
    return res?.emitentes || []
  } catch (err: unknown) {
    throw new Error(fiscalErrorMessage(err, 'Falha ao buscar as empresas emitentes.'))
  }
}

/**
 * GET /backend/v1/fiscal/last-numero — último número de NFS-e usado pelo
 * escritório no ambiente+série (base para a numeração automática sugerida).
 */
export async function getUltimoNumeroNfse(
  ambiente: 'HOMOLOGATION' | 'PRODUCTION',
  serie: string,
): Promise<string> {
  try {
    const res = await pb.send<{ success: boolean; ultima: string }>(
      `/backend/v1/fiscal/last-numero?ambiente=${encodeURIComponent(ambiente)}&serie=${encodeURIComponent(serie)}`,
      { method: 'GET' },
    )
    return String(res?.ultima || '')
  } catch (err: unknown) {
    throw new Error(fiscalErrorMessage(err, 'Falha ao consultar a numeração de NFS-e.'))
  }
}

/** GET /backend/v1/fiscal/status/{id} — consulta/atualiza o status no provedor. */
export async function consultarStatusNfse(documentId: string): Promise<FiscalResult> {
  try {
    return await pb.send<FiscalResult>(
      `/backend/v1/fiscal/status/${encodeURIComponent(documentId)}`,
      { method: 'GET' },
    )
  } catch (err: unknown) {
    throw new Error(
      fiscalErrorMessage(err, 'Falha ao consultar o status da NFS-e. Tente novamente.'),
    )
  }
}

/** DELETE /backend/v1/fiscal/cancel/{id} — cancela a NFS-e (justificativa 15-255). */
export async function cancelarNfse(
  documentId: string,
  justificativa: string,
): Promise<FiscalResult> {
  const j = String(justificativa || '').trim()
  if (j.length < 15 || j.length > 255) {
    throw new Error('A justificativa do cancelamento deve ter entre 15 e 255 caracteres.')
  }
  try {
    return await pb.send<FiscalResult>(
      `/backend/v1/fiscal/cancel/${encodeURIComponent(documentId)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ justificativa: j }),
        headers: { 'Content-Type': 'application/json' },
      },
    )
  } catch (err: unknown) {
    throw new Error(fiscalErrorMessage(err, 'Falha ao cancelar a NFS-e. Tente novamente.'))
  }
}

// ============================================================================
// Formulário de emissão de NFS-e (multi-empresa) — emitente por id, rascunho
// em fiscal_drafts, documento fiscal e emissão via /backend/v1/fiscal/emit.
// ============================================================================

/**
 * GET /backend/v1/fiscal/emitentes/{id} — dados completos de uma empresa
 * emitente do escritório do usuário (inclui os campos fiscais 1:1).
 */
export async function getEmitenteFiscal(id: string): Promise<EmitenteFiscal> {
  try {
    const res = await pb.send<{ success: boolean; emitente: EmitenteFiscal }>(
      `/backend/v1/fiscal/emitentes/${encodeURIComponent(id)}`,
      { method: 'GET' },
    )
    if (!res?.emitente) throw new Error('Empresa emitente não encontrada.')
    return res.emitente
  } catch (err: unknown) {
    throw new Error(fiscalErrorMessage(err, 'Falha ao carregar a empresa emitente.'))
  }
}

export type RascunhoAmbiente = 'HOMOLOGACAO' | 'PRODUCAO'

/** Payload da coleção fiscal_drafts (rascunho do formulário de emissão). */
export interface RascunhoNfseInput {
  escritorio_id: string
  company_id: string
  tomador_id?: string | null
  created_by: string
  titulo: string
  tipo_documento: 'nfse' | 'nfe' | 'nfce'
  ambiente: RascunhoAmbiente
  competencia: string
  serie: string
  numero: string
  valor_total: number
  form_data: Record<string, unknown>
}

/** Grava o rascunho do formulário em fiscal_drafts. Devolve o id criado. */
export async function salvarRascunhoNfse(input: RascunhoNfseInput): Promise<string> {
  if (!input.escritorio_id) {
    throw new Error('Escritório não vinculado — salve o cadastro em Dados do Escritório.')
  }
  if (!input.company_id) {
    throw new Error('Selecione a empresa emitente antes de salvar o rascunho.')
  }
  if (!input.created_by) {
    throw new Error('Sessão expirada — faça login novamente para salvar o rascunho.')
  }
  try {
    const rec = (await withRetry(() =>
      pb.collection('fiscal_drafts').create(input),
    )) as unknown as { id?: string }
    return String(rec?.id || '')
  } catch (err: unknown) {
    throw new Error(fiscalErrorMessage(err, 'Falha ao salvar o rascunho da NFS-e.'))
  }
}

/** Cria o documento fiscal (fiscal_documents) a partir do formulário. */
export async function criarDocumentoFiscalForm(data: Record<string, unknown>): Promise<string> {
  try {
    const rec = (await withRetry(() =>
      pb.collection('fiscal_documents').create(data),
    )) as unknown as { id?: string }
    return String(rec?.id || '')
  } catch (err: unknown) {
    throw new Error(fiscalErrorMessage(err, 'Falha ao registrar o documento fiscal da NFS-e.'))
  }
}

/**
 * POST /backend/v1/fiscal/emit com fiscal_document_id — transmite a NFS-e do
 * documento criado pelo formulário (sem fatura vinculada) no provedor.
 */
export async function emitirNfseFormulario(fiscalDocumentId: string): Promise<FiscalResult> {
  try {
    return await pb.send<FiscalResult>('/backend/v1/fiscal/emit', {
      method: 'POST',
      body: JSON.stringify({ fiscal_document_id: fiscalDocumentId }),
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err: unknown) {
    throw new Error(fiscalErrorMessage(err, 'Falha ao emitir a NFS-e. Tente novamente.'))
  }
}
