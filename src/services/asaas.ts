import pb from '@/lib/pocketbase/client'

export interface AsaasConfig {
  base_url: string
  masked_api_key: string
  has_api_key: boolean
  environment: 'sandbox' | 'production' | string
  configured: boolean
  last_sync: string
  last_sync_result?: AsaasSyncSummary | null
}

export interface AsaasSyncDetail {
  client_id: string
  name: string
  status: 'created' | 'updated' | 'ignored' | 'error'
  asaas_id?: string
  cpfCnpj?: string
  reason?: string
  error?: string
  note?: string
}

export interface AsaasSyncSummary {
  total: number
  created: number
  updated: number
  ignored: number
  errors: number
  timestamp: string
  details?: AsaasSyncDetail[]
}

export interface AsaasTestResult {
  success: boolean
  message: string
  status_code?: number
  total_customers_in_asaas?: number | null
}

export const asaasService = {
  getConfig: async (): Promise<AsaasConfig> => {
    return pb.send('/backend/v1/asaas/config', {
      method: 'GET',
    })
  },

  saveConfig: async (data: {
    base_url?: string
    api_key?: string
    environment?: string
    clear_api_key?: boolean
  }): Promise<{
    success: boolean
    message: string
    base_url: string
    masked_api_key: string
    has_api_key: boolean
    environment: string
    configured: boolean
  }> => {
    return pb.send('/backend/v1/asaas/config', {
      method: 'POST',
      body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json' },
    })
  },

  testConnection: async (data?: {
    base_url?: string
    api_key?: string
  }): Promise<AsaasTestResult> => {
    return pb.send('/backend/v1/asaas/test-connection', {
      method: 'POST',
      body: JSON.stringify(data || {}),
      headers: { 'Content-Type': 'application/json' },
    })
  },

  syncCustomers: async (): Promise<{
    success: boolean
    message: string
    result?: AsaasSyncSummary
  }> => {
    try {
      return await pb.send('/backend/v1/asaas/sync-customers', {
        method: 'POST',
      })
    } catch (err: any) {
      // Tentar extrair mensagem de erro amigável retornada pelo servidor
      const responseData = err?.data || err?.response?.data || {}
      const msg =
        responseData?.message ||
        err?.message ||
        'Não foi possível concluir a sincronização com o Asaas.'
      throw new Error(msg)
    }
  },
}
