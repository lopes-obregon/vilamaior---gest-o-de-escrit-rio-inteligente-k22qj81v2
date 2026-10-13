import pb from '@/lib/pocketbase/client'

export interface IntegrationServiceConfig {
  id?: string
  service: 'esocial' | 'sefaz' | 'antt' | 'dominio' | 'sieg' | 'veri' | 'whatsapp'
  name: string
  description: string
  enabled: boolean
  base_url: string
  api_key: string
  api_secret: string
  certificate_filename?: string
  last_sync?: string
  status: 'desconectado' | 'conectado' | 'erro'
}

export interface WhatsAppConfigData {
  id?: string
  provider: 'none' | 'meta_cloud' | 'gateway'
  phone_number_id?: string
  api_token?: string
  webhook_secret?: string
  sender_number?: string
  api_url?: string
  instance_name?: string
  default_greeting?: string
  escalation_keywords?: string
  auto_reply_enabled?: boolean
  auto_reply_recurrent_contacts?: boolean
  is_active: boolean
}

export interface WhatsAppMessageItem {
  id: string
  client_id?: string
  phone?: string
  contact_name?: string
  direction: 'inbound' | 'outbound'
  content: string
  classification?: 'cliente_atual' | 'lead_qualificado' | 'lead_inativo' | 'desconhecido'
  priority?: 'alta' | 'media' | 'baixa'
  status:
    | 'recebida'
    | 'triada'
    | 'encaminhada'
    | 'respondida'
    | 'erro'
    | 'pending'
    | 'sent'
    | 'failed'
  agent_conversation_id?: string
  meta?: any
  created: string
  expand?: {
    client_id?: {
      name: string
      tax_id?: string
      phone?: string
    }
  }
}

export interface FiscalDocument {
  id: string
  client_id: string
  type: 'NF-e' | 'NFS-e'
  number: string
  value: number
  issue_date: string
  status: 'pendente_envio' | 'processando' | 'autorizada' | 'cancelada' | 'rejeitada'
  xml_url?: string
  integration_id?: string
  created: string
  expand?: {
    client_id?: {
      name: string
      tax_id?: string
    }
  }
}

export const TARGET_SERVICES: Array<{
  service: 'esocial' | 'sefaz' | 'antt' | 'dominio' | 'sieg' | 'veri'
  name: string
  tag: string
  description: string
  suggestedUrl: string
}> = [
  {
    service: 'esocial',
    name: 'e-Social',
    tag: 'Trabalhista & Previdenciário',
    description:
      'Importação automática de eventos trabalhistas, folha de pagamento, admissões e afastamentos.',
    suggestedUrl: 'https://webservices.producaorestrita.esocial.gov.br',
  },
  {
    service: 'sefaz',
    name: 'SEFAZ',
    tag: 'Notas Fiscais & ICMS',
    description:
      'Consulta e download de NF-e, MDF-e, CT-e e apuração de débitos/créditos fiscais estaduais.',
    suggestedUrl: 'https://nfe.fazenda.sp.gov.br/ws',
  },
  {
    service: 'antt',
    name: 'ANTT',
    tag: 'Transportes & Certificados',
    description:
      'Validação de RNTRC, certificados de transportadoras, consultas de fretes e regularidade.',
    suggestedUrl: 'https://sistemasweb.antt.gov.br/rntrc',
  },
  {
    service: 'dominio',
    name: 'DOMINIO SISTEMA',
    tag: 'Contabilidade & Escrita Fiscal',
    description:
      'Sincronização bidirecional de lançamentos contábeis, planos de contas e guias de impostos.',
    suggestedUrl: 'https://api.dominiosistemas.com.br/v1',
  },
  {
    service: 'sieg',
    name: 'SIEG HUB',
    tag: 'Captura de XMLs',
    description:
      'Captura e armazenamento automático de XMLs de NF-e, NFS-e, CT-e e CF-e em tempo real.',
    suggestedUrl: 'https://api.sieg.com/hub/v2',
  },
  {
    service: 'veri',
    name: 'VERI',
    tag: 'Validação & Documentos',
    description:
      'Conferência inteligente de documentos, cruzamento de dados fiscais e auditoria digital de obrigações.',
    suggestedUrl: 'https://api.veri.com.br/v1',
  },
]

export async function getIntegrations(): Promise<IntegrationServiceConfig[]> {
  try {
    const records = await pb.collection('integrations').getFullList<any>()
    return records.map((r) => ({
      id: r.id,
      service: r.service,
      name: r.service,
      description: '',
      enabled: !!r.enabled,
      base_url: r.base_url || '',
      api_key: r.api_key || '',
      api_secret: r.api_secret || '',
      certificate_filename: r.certificate_filename || '',
      last_sync: r.last_sync || '',
      status: r.status || 'desconectado',
    }))
  } catch (err) {
    console.error('Erro ao buscar integrações:', err)
    return []
  }
}

export async function saveIntegration(data: Partial<IntegrationServiceConfig>): Promise<any> {
  const payload = {
    service: data.service,
    enabled: data.enabled ?? false,
    base_url: data.base_url || '',
    api_key: data.api_key || '',
    api_secret: data.api_secret || '',
    certificate_filename: data.certificate_filename || '',
    status: data.status || 'desconectado',
    last_sync: data.last_sync || '',
  }

  if (data.id) {
    return pb.collection('integrations').update(data.id, payload)
  }

  // Verificar se já existe registro com este service
  try {
    const existing = await pb
      .collection('integrations')
      .getFirstListItem(`service = '${data.service}'`)
    if (existing) {
      return pb.collection('integrations').update(existing.id, payload)
    }
  } catch {
    /* intentionally ignored */
  }

  return pb.collection('integrations').create(payload)
}

export async function testIntegrationConnection(
  baseUrl: string,
  apiKey?: string,
): Promise<{
  success: boolean
  message: string
}> {
  try {
    const res = await pb.send('/backend/v1/integrations/test-connection', {
      method: 'POST',
      body: {
        base_url: baseUrl,
        api_key: apiKey,
      },
    })
    return res
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Falha ao testar conexão com o servidor.',
    }
  }
}

export async function getFiscalDocuments(): Promise<FiscalDocument[]> {
  try {
    const records = await pb.collection('fiscal_documents').getList<any>(1, 100, {
      sort: '-created',
      expand: 'client_id',
    })
    return records.items as unknown as FiscalDocument[]
  } catch (err) {
    console.error('Erro ao buscar documentos fiscais:', err)
    return []
  }
}

export async function createFiscalDocument(data: {
  client_id: string
  type: 'NF-e' | 'NFS-e'
  number?: string
  value: number
  issue_date?: string
}): Promise<FiscalDocument> {
  const record = await pb.collection('fiscal_documents').create<FiscalDocument>({
    ...data,
    status: 'pendente_envio',
    issue_date: data.issue_date || new Date().toISOString().slice(0, 10),
  })
  return record
}
