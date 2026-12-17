/**
 * Registro central de provedores de pagamento.
 *
 * ÚNICO lugar onde a lista de provedores vive. A UI do seletor
 * (src/components/integracoes/ProviderSelector.tsx) renderiza os botões a
 * partir desta lista — para adicionar um provedor novo no futuro, basta
 * INCLUIR UM ITEM AQUI. Nenhuma alteração de UI é necessária.
 *
 * Cada provedor:
 *  - id:    valor gravado em office_settings.default_payment_provider
 *  - label: nome exibido na interface
 *  - ready: só fica `true` quando o provedor tem credenciais salvas E o último
 *           teste de conexão passou (avaliado em tempo real pelo ProviderSelector
 *           via asaas/inter config; provedores futuros devem expor o mesmo sinal)
 *  - readyReason: causa exibida quando o provedor não está pronto
 */
export type PaymentProviderId = 'asaas' | 'inter' | (string & {})

export interface PaymentProviderMeta {
  id: PaymentProviderId
  label: string
  ready: boolean
  /** false = o runtime não consegue emitir por este provedor (UI desabilitada). */
  supported?: boolean
  readyReason?: string
  description?: string
}

export const PAYMENT_PROVIDERS: PaymentProviderMeta[] = [
  {
    id: 'asaas',
    label: 'Asaas',
    ready: true,
    supported: true,
    description: 'Boleto, Pix e link de cartão — emite e dá baixa automática (webhook).',
    readyReason: 'Configure URL base e API key em Integrações → Asaas.',
  },
  {
    id: 'inter',
    label: 'Banco Inter',
    ready: false,
    supported: false,
    description: 'Bolepix direto na conta PJ (NÃO suportado nesta instalação).',
    readyReason:
      'Não suportado: exige certificado digital mTLS que o runtime do servidor não consegue anexar às chamadas — a emissão falha mesmo com credenciais corretas. Use o Asaas.',
  },
]

/** Provedores que o runtime NÃO consegue emitir (ex.: Inter/mTLS) — sempre desabilitados na UI. */
export const UNSUPPORTED_PAYMENT_PROVIDERS: PaymentProviderId[] = PAYMENT_PROVIDERS.filter(
  (p) => p.supported === false,
).map((p) => p.id)

export function isProviderSupported(id: string | null | undefined): boolean {
  const meta = getPaymentProviderById(id)
  return Boolean(meta && meta.supported !== false)
}

/** Provedor de fallback quando o valor salvo está vazio ou é desconhecido. */
export const DEFAULT_PAYMENT_PROVIDER_FALLBACK: PaymentProviderId = 'asaas'

export function getPaymentProviderById(id: string | null | undefined): PaymentProviderMeta | null {
  if (!id) return null
  return PAYMENT_PROVIDERS.find((p) => p.id === id) || null
}

/** Resolve o provedor efetivo: valor salvo conhecido E suportado, senão Asaas. */
export function resolveEffectiveProvider(saved: string | null | undefined): PaymentProviderId {
  if (saved && isProviderSupported(saved)) return saved
  return DEFAULT_PAYMENT_PROVIDER_FALLBACK
}
