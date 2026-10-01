import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'

export type DocumentType = 'CNPJ' | 'CPF'

export interface OfficeSettings {
  id: string
  office_name: string
  doc_type: DocumentType
  tax_id: string
  email?: string
  phone?: string
  address?: string
  city_state?: string
  representative_name?: string
  representative_role?: string
  contract_variables?: any[]
  default_payment_provider?: 'asaas' | 'inter' | string
  asaas_base_url?: string
  asaas_api_key?: string
  asaas_environment?: string
  inter_base_url?: string
  inter_client_id?: string
  inter_client_secret?: string
  inter_cert_pem?: string
  inter_key_pem?: string
  inter_pix_key?: string
  inter_environment?: string
  inter_account_number?: string
  created: string
  updated: string
}

export interface OfficeSettingsFormData {
  office_name: string
  doc_type: DocumentType
  tax_id: string
  email?: string
  phone?: string
  address?: string
  city_state?: string
  representative_name?: string
  representative_role?: string
  contract_variables?: any[]
  default_payment_provider?: 'asaas' | 'inter' | string
}

export const DEFAULT_OFFICE_SETTINGS: OfficeSettingsFormData = {
  office_name: 'Escritório Contábil & Financeiro',
  doc_type: 'CNPJ',
  tax_id: '',
  email: '',
  phone: '',
  address: '',
  city_state: '',
  representative_name: '',
  representative_role: 'Contador Responsável',
}

export async function getOfficeSettings(): Promise<OfficeSettings | null> {
  return dedupeRequest('office_settings:single', async () => {
    return withRetry(async () => {
      try {
        const list = await pb.collection('office_settings').getFullList<OfficeSettings>({
          sort: '-created',
          limit: 1,
        })
        if (list.length > 0) {
          return list[0]
        }
        return null
      } catch (err) {
        console.warn('Erro ao obter office_settings:', err)
        return null
      }
    })
  })
}

export async function saveOfficeSettings(
  data: Partial<OfficeSettingsFormData>,
  existingId?: string,
): Promise<OfficeSettings> {
  if (existingId) {
    return pb.collection('office_settings').update<OfficeSettings>(existingId, data)
  }

  // Tenta encontrar o registro existente antes de criar um novo
  const current = await getOfficeSettings()
  if (current) {
    return pb.collection('office_settings').update<OfficeSettings>(current.id, data)
  }

  return pb.collection('office_settings').create<OfficeSettings>({
    ...DEFAULT_OFFICE_SETTINGS,
    ...data,
  })
}
