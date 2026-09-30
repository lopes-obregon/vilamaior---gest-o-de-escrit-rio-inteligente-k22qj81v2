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

export interface SendBillingPayload {
  invoice_id: string
  channel: 'whatsapp' | 'email'
  recipient_phone?: string
  recipient_email?: string
  custom_message?: string
}

export interface SendBillingResponse {
  success: boolean
  status: 'sent' | 'queued' | 'failed'
  channel: string
  destination: string
  error?: string | null
  message: string
}

export interface BulkSendResultItem {
  invoice_id: string
  invoice_number?: string
  client_name?: string
  channel?: string
  destination?: string
  status: 'sent' | 'skipped' | 'failed'
  reason?: string
}

export interface SendBulkPayload {
  invoice_ids: string[]
  channel: 'auto' | 'whatsapp' | 'email'
}

export interface SendBulkResponse {
  success: boolean
  total_requested: number
  total_sent: number
  total_skipped: number
  total_failed: number
  results: BulkSendResultItem[]
  message: string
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

  createPayment: async (data: {
    invoice_id: string
    billing_type?: 'BOLETO' | 'PIX' | 'CREDIT_CARD' | 'UNDEFINED'
    fine_value?: number | null
    fine_type?: 'PERCENTAGE' | 'FIXED'
    interest_value?: number | null
    description?: string
  }): Promise<{
    success: boolean
    message: string
    payment: {
      id: string
      invoice_id: string
      invoice_url: string
      bank_slip_url?: string
      status: string
      billing_type: string
      value: number
      net_value?: number
      due_date: string
      identification_field?: string
      pix_payload?: string
      pix_qr_code?: string
      late_fee_value?: number
      created_at: string
    }
  }> => {
    try {
      return await pb.send('/backend/v1/asaas/create-payment', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' },
      })
    } catch (err: any) {
      const responseData = err?.data || err?.response?.data || {}
      const msg = responseData?.message || err?.message || 'Falha ao gerar cobrança no Asaas.'
      throw new Error(msg)
    }
  },

  checkPaymentStatus: async (data: {
    invoice_id?: string
    payment_id?: string
  }): Promise<{
    success: boolean
    message: string
    payment: {
      id: string
      status: string
      value: number
      net_value?: number
      billing_type?: string
      payment_date?: string
      due_date?: string
      invoice_url?: string
      bank_slip_url?: string
      auto_paid_locally?: boolean
      invoice_updated?: boolean
    }
  }> => {
    try {
      return await pb.send('/backend/v1/asaas/payment-status', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' },
      })
    } catch (err: any) {
      const responseData = err?.data || err?.response?.data || {}
      const msg =
        responseData?.message || err?.message || 'Falha ao consultar status da cobrança no Asaas.'
      throw new Error(msg)
    }
  },

  sendBilling: async (data: SendBillingPayload): Promise<SendBillingResponse> => {
    try {
      return await pb.send('/backend/v1/asaas/send-billing', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' },
      })
    } catch (err: any) {
      const responseData = err?.data || err?.response?.data || {}
      const msg = responseData?.message || err?.message || 'Falha ao enviar cobrança.'
      throw new Error(msg)
    }
  },

  sendBulk: async (data: SendBulkPayload): Promise<SendBulkResponse> => {
    try {
      return await pb.send('/backend/v1/asaas/send-bulk', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' },
      })
    } catch (err: any) {
      const responseData = err?.data || err?.response?.data || {}
      const msg = responseData?.message || err?.message || 'Falha ao enviar cobranças em lote.'
      throw new Error(msg)
    }
  },
}
