import pb from '@/lib/pocketbase/client'

export interface InterConfig {
  base_url: string
  client_id: string
  masked_client_secret: string
  has_client_secret: boolean
  has_cert: boolean
  has_key: boolean
  pix_key: string
  account_number: string
  environment: 'sandbox' | 'production' | string
  configured: boolean
  last_sync: string
  default_payment_provider: 'asaas' | 'inter' | string
  is_asaas_configured: boolean
  is_inter_configured: boolean
}

export interface InterTestResult {
  success: boolean
  message: string
  status_code?: number
  token_type?: string
  expires_in?: number
  scope?: string
}

export interface InterChargeResponse {
  success: boolean
  message: string
  payment: {
    provider: 'inter'
    nosso_numero: string
    codigo_solicitacao?: string
    status: string
    valor: number
    due_date: string
    linha_digitavel?: string
    codigo_barras?: string
    pix_copia_cola?: string
    link_pdf_boleto?: string
    late_fee_value?: number | null
    created_at: string
  }
}

export interface InterStatusResponse {
  success: boolean
  message: string
  payment: {
    provider: 'inter'
    nosso_numero: string
    status: string
    valor_nominal?: number
    valor_total_recebido?: number
    data_vencimento?: string
    linha_digitavel?: string
    codigo_barras?: string
    pix_copia_cola?: string
    auto_paid_locally?: boolean
    invoice_updated?: boolean
  }
}

export const interService = {
  getConfig: async (): Promise<InterConfig> => {
    return pb.send('/backend/v1/inter/config', {
      method: 'GET',
    })
  },

  saveConfig: async (data: {
    base_url?: string
    client_id?: string
    client_secret?: string
    cert_pem?: string
    key_pem?: string
    pix_key?: string
    account_number?: string
    environment?: string
    /** R1: caminho do endpoint separado da URL base (ex.: /banking/v2/webhooks/{tipoWebhook}). */
    endpoint_path?: string
    /** R1: método HTTP do endpoint (o token OAuth é POST; cadastro de webhook é PUT no Inter). */
    endpoint_method?: string
    /** R2: senha do arquivo .pfx/.p12, quando anexado nesse formato. */
    pfx_password?: string
    default_payment_provider?: 'asaas' | 'inter' | (string & {})
    clear_client_secret?: boolean
    clear_cert?: boolean
    clear_key?: boolean
  }): Promise<{
    success: boolean
    message: string
    base_url: string
    client_id: string
    masked_client_secret: string
    has_client_secret: boolean
    has_cert: boolean
    has_key: boolean
    pix_key: string
    account_number: string
    environment: string
    configured: boolean
    default_payment_provider: string
  }> => {
    return pb.send('/backend/v1/inter/config', {
      method: 'POST',
      body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json' },
    })
  },

  testConnection: async (data?: {
    base_url?: string
    client_id?: string
    client_secret?: string
    cert_pem?: string
    key_pem?: string
  }): Promise<InterTestResult> => {
    return pb.send('/backend/v1/inter/test-connection', {
      method: 'POST',
      body: JSON.stringify(data || {}),
      headers: { 'Content-Type': 'application/json' },
    })
  },

  createCharge: async (data: {
    invoice_id: string
    fine_value?: number | null
    fine_type?: 'PERCENTAGE' | 'FIXED'
    interest_value?: number | null
    description?: string
  }): Promise<InterChargeResponse> => {
    try {
      return await pb.send('/backend/v1/inter/create-charge', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' },
      })
    } catch (err: any) {
      const responseData = err?.data || err?.response?.data || {}
      const msg = responseData?.message || err?.message || 'Falha ao gerar cobrança no Banco Inter.'
      throw new Error(msg)
    }
  },

  checkChargeStatus: async (data: {
    invoice_id?: string
    nosso_numero?: string
  }): Promise<InterStatusResponse> => {
    try {
      return await pb.send('/backend/v1/inter/charge-status', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' },
      })
    } catch (err: any) {
      const responseData = err?.data || err?.response?.data || {}
      const msg =
        responseData?.message || err?.message || 'Falha ao consultar status no Banco Inter.'
      throw new Error(msg)
    }
  },
}
