/**
 * Parâmetros Legais (Pilar 3 do plano escritorio-3x-v2).
 *
 * CRUD na coleção `legal_parameters` (migration 0106 — NÃO recriada aqui):
 * name, param_type, param_value, param_unit, valid_from/valid_to (YYYY-MM),
 * notes, created_by, is_active.
 *
 * Regra de negócio: só ESTIMAR valores legais (DAS, multas, juros) a partir
 * dos parâmetros — NUNCA emitir guia (decisão do usuário; integração DAS é
 * fase futura).
 */
import pb from '@/lib/pocketbase/client'
import { withRetry } from '@/lib/pocketbase/retry'
import { todayInOfficeTZ } from '@/lib/timezone'

export type LegalParamType =
  | 'fator_municipal'
  | 'fator_estadual'
  | 'multa'
  | 'valor_minimo'
  | 'indice'
  | 'aliquota'
  | 'outro'

export const LEGAL_PARAM_TYPE_LABELS: Record<LegalParamType, string> = {
  fator_municipal: 'Fator Municipal',
  fator_estadual: 'Fator Estadual',
  multa: 'Multa',
  valor_minimo: 'Valor Mínimo',
  indice: 'Índice',
  aliquota: 'Alíquota',
  outro: 'Outro',
}

export interface LegalParameter {
  id: string
  name: string
  param_type: LegalParamType
  param_value: number
  param_unit?: string
  valid_from: string // "YYYY-MM"
  valid_to?: string // "YYYY-MM" ou vazio = vigente indefinidamente
  notes?: string
  created_by?: string
  is_active: boolean
  created: string
  updated: string
}

export interface LegalParameterFormData {
  name: string
  param_type: LegalParamType
  param_value: number
  param_unit?: string
  valid_from: string
  valid_to?: string
  notes?: string
  is_active?: boolean
}

const COLLECTION = 'legal_parameters'

export const getLegalParameters = async (): Promise<LegalParameter[]> =>
  withRetry(async () => {
    const list = await pb
      .collection(COLLECTION)
      .getFullList<LegalParameter>({ sort: '-valid_from,name', requestKey: null })
    return list
  })

export const createLegalParameter = async (
  data: LegalParameterFormData,
): Promise<LegalParameter> => {
  const user = pb.authStore.model
  const rec = await pb.collection(COLLECTION).create<LegalParameter>({
    name: data.name,
    param_type: data.param_type,
    param_value: Number(data.param_value),
    param_unit: data.param_unit || '',
    valid_from: data.valid_from,
    valid_to: data.valid_to || '',
    notes: data.notes || '',
    is_active: data.is_active !== false,
    created_by: user?.id,
  })
  return rec
}

export const updateLegalParameter = async (
  id: string,
  data: Partial<LegalParameterFormData>,
): Promise<LegalParameter> =>
  pb.collection(COLLECTION).update<LegalParameter>(id, {
    ...data,
    param_value: data.param_value !== undefined ? Number(data.param_value) : undefined,
  })

export const deleteLegalParameter = (id: string) => pb.collection(COLLECTION).delete(id)

/** "2026-11" a partir de hoje no fuso do escritório. */
export const currentCompetency = (): string => todayInOfficeTZ().slice(0, 7)

export type LegalParamValidity = 'vigente' | 'futura' | 'vencida' | 'inativa'

/**
 * Marcação visual de vigência (usando hoje no fuso America/Campo_Grande):
 * - inativa: is_active = false
 * - vigente: valid_from <= competência atual <= (valid_to ou infinito)
 * - futura: valid_from > competência atual
 * - vencida: valid_to < competência atual
 */
export function getLegalParamValidity(p: LegalParameter): LegalParamValidity {
  if (!p.is_active) return 'inativa'
  const cur = currentCompetency()
  if (p.valid_from && p.valid_from > cur) return 'futura'
  if (p.valid_to && p.valid_to < cur) return 'vencida'
  return 'vigente'
}

export const LEGAL_PARAM_VALIDITY_LABELS: Record<LegalParamValidity, string> = {
  vigente: 'Vigente',
  futura: 'Futura',
  vencida: 'Vencida',
  inativa: 'Inativa',
}
