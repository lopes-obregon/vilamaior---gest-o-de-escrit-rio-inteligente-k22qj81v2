import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'
import { auditService, type AuditLog } from '@/services/audit'
import { diffOfficeData, formatOfficeChangeDetail } from '@/services/office-audit'
import type { OfficeSettingsFormData } from '@/services/office-settings'

export type EscritorioDocType = 'CNPJ' | 'CPF'
export type EscritorioStatus = 'ativo' | 'inativo'
export type EscritorioPlano = 'essencial' | 'profissional' | 'enterprise'

/** Registro da coleção `escritorios` (fundação multi-escritório). */
export interface Escritorio {
  id: string
  nome: string
  doc_type: EscritorioDocType
  cnpj?: string
  cpf?: string
  email?: string
  telefone?: string
  endereco_logradouro?: string
  endereco_numero?: string
  endereco_complemento?: string
  endereco_bairro?: string
  endereco_cidade?: string
  endereco_uf?: string
  endereco_cep?: string
  registro_crc?: string
  logo_url?: string
  status: EscritorioStatus
  plano: EscritorioPlano
  limite_usuarios: number
  dono_usuario_id: string
  representante_nome?: string
  representante_cargo?: string
  created: string
  updated: string
  expand?: { dono_usuario_id?: { id: string; name: string; email: string } }
}

/** Campos exibidos/editáveis na Configuração do Escritório (payload enxuto). */
export interface EscritorioFormData {
  nome: string
  doc_type: EscritorioDocType
  cnpj?: string
  cpf?: string
  email?: string
  telefone?: string
  endereco_logradouro?: string
  endereco_numero?: string
  endereco_complemento?: string
  endereco_bairro?: string
  endereco_cidade?: string
  endereco_uf?: string
  endereco_cep?: string
  registro_crc?: string
  logo_url?: string
  representante_nome?: string
  representante_cargo?: string
}

/** Papéis que podem editar a Configuração do Escritório (Dono/Gestor). */
const MANAGER_ROLES = ['admin', 'desenvolvedor']

export function canEditOffice(user: { role?: string } | null | undefined): boolean {
  if (!user) return false
  return MANAGER_ROLES.includes(user.role || '')
}

/** Formata o CNPJ (00.000.000/0000-00) ou CPF (000.000.000-00) para exibição. */
export function formatDoc(docType: string | undefined, value?: string): string {
  const v = (value || '').replace(/\D/g, '')
  if (!v) return ''
  if (docType === 'CPF' && v.length === 11)
    return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (docType !== 'CPF' && v.length === 14)
    return v.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return value || ''
}

/** CNPJ/CPF do escritório conforme o doc_type. Null-safe: registro ausente → ''. */
export function getEscritorioTaxId(
  e?: Pick<Escritorio, 'doc_type' | 'cnpj' | 'cpf'> | null,
): string {
  if (!e) return ''
  return e.doc_type === 'CPF' ? e.cpf || '' : e.cnpj || ''
}

/**
 * Adapta o Escritorio (coleção `escritorios`) ao formato `office` esperado
 * por renderContractTemplate (contract-templates.ts).
 */
export function escritorioToTemplateOffice(e?: Escritorio | null): {
  office_name?: string
  tax_id?: string
  address?: string
  city_state?: string
  representative_name?: string
  representative_role?: string
  contract_variables?: Array<{ name: string; default_value?: string }>
} {
  if (!e) return {}
  const endereco = [
    e.endereco_logradouro || '',
    e.endereco_numero ? `nº ${e.endereco_numero}` : '',
    e.endereco_complemento || '',
    e.endereco_bairro || '',
  ]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(', ')
  return {
    office_name: e.nome || '',
    tax_id: getEscritorioTaxId(e),
    address: endereco,
    city_state: [e.endereco_cidade || '', e.endereco_uf || '']
      .map((p) => p.trim())
      .filter(Boolean)
      .join(' - '),
    representative_name: e.representante_nome || '',
    representative_role: e.representante_cargo || '',
    contract_variables: [],
  }
}

/** Busca o escritório do usuário logado (1 requisição por tela, em cache).
 * Sempre prefere o escritório vinculado ao usuário autenticado (auth.escritorio_id):
 * sem esse filtro o `sort: -created` podia devolver um outro registro de escritório
 * (ex.: o duplicado inativo), quebrando regras create por escritorio_id e as minutas. */
export async function getMeuEscritorio(): Promise<Escritorio | null> {
  return dedupeRequest('escritorios:meu', async () =>
    withRetry(async () => {
      try {
        const authModel = pb.authStore.model as { escritorio_id?: string } | null
        const authEscritorioId = authModel?.escritorio_id || ''
        const recs = await pb.collection('escritorios').getList<Escritorio>(1, 1, {
          filter: authEscritorioId ? `id = '${authEscritorioId}'` : '',
          sort: '-created',
          requestKey: null,
        })
        return recs.items[0] || null
      } catch (err) {
        console.warn('[escritorios] Erro ao buscar escritório do usuário:', err)
        return null
      }
    }),
  )
}

export async function getEscritorioById(id: string): Promise<Escritorio | null> {
  return withRetry(async () => {
    try {
      return await pb.collection('escritorios').getOne<Escritorio>(id, { requestKey: null })
    } catch (err) {
      console.warn('[escritorios] Erro ao buscar escritório por id:', err)
      return null
    }
  })
}

/**
 * Salva a Configuração do Escritório.
 * - Valida CNPJ/CPF (dígitos verificadores) e unicidade (outro escritório com o mesmo documento é recusado).
 * - Grava auditoria com usuário, campos alterados e horário (trilha audit_logs).
 */
export async function saveEscritorio(
  data: EscritorioFormData,
  existingId?: string,
): Promise<Escritorio> {
  const docType = data.doc_type
  const rawDoc = (docType === 'CPF' ? data.cpf : data.cnpj) || ''
  const digits = rawDoc.replace(/\D/g, '')

  if (!digits) {
    throw new Error(`Informe o número do ${docType}.`)
  }

  const { isValidTaxId } = await import('@/lib/tax-id')
  if (!isValidTaxId(docType, digits)) {
    throw new Error(`${docType} inválido: verifique os dígitos informados.`)
  }

  // Unicidade: outro escritório já registrado com este documento?
  const others = await pb.collection('escritorios').getList<Escritorio>(1, 2, {
    filter: `(cnpj = '${digits}' || cpf = '${digits}')`,
    requestKey: null,
  })
  const duplicate = others.items.find((o) => o.id !== existingId)
  if (duplicate) {
    throw new Error(
      `Este ${docType} já está cadastrado para o escritório "${duplicate.nome}". Cada escritório precisa ter um documento único.`,
    )
  }

  const payload: Record<string, unknown> = {
    nome: (data.nome || '').trim(),
    doc_type: docType,
    cnpj: docType === 'CNPJ' ? digits : '',
    cpf: docType === 'CPF' ? digits : '',
    email: (data.email || '').trim(),
    telefone: (data.telefone || '').trim(),
    endereco_logradouro: (data.endereco_logradouro || '').trim(),
    endereco_numero: (data.endereco_numero || '').trim(),
    endereco_complemento: (data.endereco_complemento || '').trim(),
    endereco_bairro: (data.endereco_bairro || '').trim(),
    endereco_cidade: (data.endereco_cidade || '').trim(),
    endereco_uf: (data.endereco_uf || '').trim().toUpperCase(),
    endereco_cep: (data.endereco_cep || '').replace(/\D/g, ''),
    registro_crc: (data.registro_crc || '').trim(),
    logo_url: (data.logo_url || '').trim(),
    representante_nome: (data.representante_nome || '').trim(),
    representante_cargo: (data.representante_cargo || '').trim(),
  }

  let record: Escritorio
  if (existingId) {
    const before = await pb.collection('escritorios').getOne<Escritorio>(existingId, {
      requestKey: null,
    })
    record = await pb.collection('escritorios').update<Escritorio>(existingId, payload)
    const changes = diffOfficeData(before as unknown as Record<string, unknown>, payload)
    if (changes.length > 0) {
      auditService
        .logCustomAudit({
          collectionName: 'escritorios',
          recordId: existingId,
          action: 'update',
          origin: 'web',
          changes: Object.fromEntries(changes.map((c) => [c.field, c.to])),
          details: formatOfficeChangeDetail(changes),
        })
        .catch(() => {})
    }
  } else {
    record = await pb.collection('escritorios').create<Escritorio>(payload)
    auditService
      .logCustomAudit({
        collectionName: 'escritorios',
        recordId: record.id,
        action: 'create',
        origin: 'web',
        changes: {},
        details: 'Escritório criado via Configuração do Escritório',
      })
      .catch(() => {})
  }
  return record
}

export type { AuditLog, OfficeSettingsFormData }
