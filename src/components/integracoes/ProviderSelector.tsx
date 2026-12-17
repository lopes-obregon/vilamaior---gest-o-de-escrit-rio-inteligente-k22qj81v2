import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Building,
  CheckCircle2,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Ban,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from 'sonner'
import pb from '@/lib/pocketbase/client'
import {
  PAYMENT_PROVIDERS,
  getPaymentProviderById,
  isProviderSupported,
  type PaymentProviderId,
} from '@/services/payment-providers'
import { asaasService } from '@/services/asaas'
import { interService } from '@/services/inter'
import { getMeuEscritorio } from '@/services/escritorios'

/** Campo do backend (office_settings.default_payment_provider) que guarda a escolha. */
export const PAYMENT_PROVIDER_FIELD = 'default_payment_provider'

interface ProviderReadiness {
  [providerId: string]: boolean
  asaas: boolean
  inter: boolean
}

interface ProviderSelectorProps {
  /** Valor atual persistido no banco (office_settings.default_payment_provider). */
  currentProvider: PaymentProviderId | null
  /** Notifica o pai após uma gravação bem-sucedida (o pai recarrega a config). */
  onProviderChanged?: (provider: PaymentProviderId) => void
}

/**
 * Seletor do Provedor de Pagamento Padrão do Escritório.
 *
 * Os botões são renderizados a partir do registro central PAYMENT_PROVIDERS
 * (src/services/payment-providers.ts) — adicionar um provedor novo exige APENAS
 * incluir um item nesse registro, sem alterar esta UI.
 */
export function ProviderSelector({ currentProvider, onProviderChanged }: ProviderSelectorProps) {
  const [readiness, setReadiness] = useState<ProviderReadiness>({ asaas: false, inter: false })
  const [readinessLoaded, setReadinessLoaded] = useState(false)
  const [savingProvider, setSavingProvider] = useState<PaymentProviderId | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<string | null>(null)

  const loadReadiness = async () => {
    try {
      const [asaasCfg, interCfg] = await Promise.allSettled([
        asaasService.getConfig(),
        interService.getConfig(),
      ])
      const asaasOk =
        asaasCfg.status === 'fulfilled' &&
        Boolean(
          (asaasCfg.value?.has_api_key || asaasCfg.value?.configured) && asaasCfg.value?.base_url,
        )
      const interOk =
        interCfg.status === 'fulfilled' &&
        Boolean(
          interCfg.value?.configured ||
          (interCfg.value?.client_id &&
            interCfg.value?.has_client_secret &&
            interCfg.value?.has_cert &&
            interCfg.value?.has_key),
        )
      setReadiness({ asaas: asaasOk, inter: interOk })
    } finally {
      setReadinessLoaded(true)
    }
  }

  useEffect(() => {
    loadReadiness()
  }, [])

  const currentMeta = currentProvider ? getPaymentProviderById(currentProvider) : null
  const currentReady = currentProvider ? Boolean(readiness[currentProvider]) : false

  /**
   * Grava a escolha direto em office_settings.default_payment_provider
   * (campo de sistema — não passa pelo form do Inter, que sobrescreveria
   * default_payment_provider com o estado antigo).
   */
  const persistProvider = async (providerId: PaymentProviderId) => {
    setSavingProvider(providerId)
    try {
      const escritorio = await getMeuEscritorio()
      if (!escritorio?.id) {
        toast.error('Escritório não encontrado — não foi possível gravar o provedor padrão.')
        return
      }
      // Gravação direta e cirúrgica em office_settings.default_payment_provider
      // (não passa pelo form do Inter, que sobrescreveria o campo com o estado
      // antigo; nem pelo saveEscritorio, que valida CNPJ do form do escritório).
      const settings = await pb
        .collection('office_settings')
        .getList<{ id: string }>(1, 1, { sort: '-created', requestKey: null })
      const settingsId = settings.items[0]?.id
      if (!settingsId) {
        toast.error(
          'Configurações do escritório não encontradas — não foi possível gravar o provedor padrão.',
        )
        return
      }
      await pb
        .collection('office_settings')
        .update(settingsId, { [PAYMENT_PROVIDER_FIELD]: providerId })
      toast.success(
        `Provedor padrão de novas cobranças definido para: ${getPaymentProviderById(providerId)?.label || providerId}`,
      )
      onProviderChanged?.(providerId)
    } catch (err: any) {
      // Em caso de erro o estado visual NÃO muda — o provedor atual permanece.
      toast.error(err?.message || 'Erro ao gravar o provedor padrão de pagamento.')
    } finally {
      setSavingProvider(null)
      setConfirmTarget(null)
    }
  }

  const handleProviderClick = (providerId: PaymentProviderId) => {
    if (providerId === currentProvider) return
    const meta = getPaymentProviderById(providerId)
    if (!meta) return
    // Provedor sem suporte (ex.: Banco Inter): nunca pode ser escolhido.
    if (!isProviderSupported(providerId)) return
    // Provedor não "pronto": exige confirmação explícita com a causa.
    if (!readiness[providerId]) {
      setConfirmTarget(providerId)
      return
    }
    persistProvider(providerId)
  }

  const confirmMeta = confirmTarget ? getPaymentProviderById(confirmTarget) : null
  const confirmReady = confirmTarget ? Boolean(readiness[confirmTarget]) : false

  const savingCurrent = savingProvider === currentProvider

  return (
    <Card className="border-slate-200 shadow-xs bg-white" data-testid="provider-default-selector">
      <CardHeader className="pb-3 border-b border-slate-100">
        <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
          <Building className="w-4 h-4 text-orange-700" />
          Provedor de Pagamento Padrão do Escritório
        </CardTitle>
        <CardDescription className="text-xs text-slate-500">
          Define qual emissor é usado ao gerar novas cobranças e faturas. A escolha é gravada nas
          configurações do escritório.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-4 space-y-3">
        {/* Alerta visível quando o provedor padrão ATUAL está inoperante */}
        {readinessLoaded && currentProvider && !currentReady && (
          <div
            className="p-3 rounded-lg border border-amber-200 bg-amber-50 flex items-start gap-2"
            data-testid="provider-default-unready-alert"
          >
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 space-y-1">
              <p className="font-bold">Provedor padrão inoperante</p>
              <p className="leading-relaxed">
                <strong>{currentMeta?.label || currentProvider}</strong> está definido como padrão,
                mas não está pronto para emitir cobranças (
                {currentMeta?.readyReason || 'credenciais ou teste de conexão pendentes'}).
                Recomendamos trocar para um provedor pronto abaixo.
              </p>
            </div>
          </div>
        )}

        {!readinessLoaded && (
          <div className="flex items-center gap-2 text-xs text-slate-400 p-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Verificando status dos provedores...
          </div>
        )}

        {/* Botões renderizados a partir do registro central — NUNCA fixos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" data-testid="provider-options">
          {PAYMENT_PROVIDERS.map((provider) => {
            const isCurrent = provider.id === currentProvider
            const ready = Boolean(readiness[provider.id])
            const isSaving = savingProvider === provider.id
            const unsupported = !isProviderSupported(provider.id)
            return (
              <button
                key={provider.id}
                type="button"
                data-testid={`provider-option-${provider.id}`}
                onClick={() => handleProviderClick(provider.id)}
                disabled={isSaving || (unsupported && !isCurrent)}
                aria-disabled={unsupported && !isCurrent}
                className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between gap-1.5 ${
                  isCurrent
                    ? 'border-blue-700 bg-blue-50/70 ring-2 ring-blue-600/20'
                    : unsupported
                      ? 'border-slate-200 bg-slate-100/80 cursor-not-allowed opacity-70'
                      : ready
                        ? 'border-slate-200 bg-white hover:bg-slate-50'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between w-full gap-2">
                  <span className="font-bold text-xs text-slate-900">{provider.label}</span>
                  <span className="flex items-center gap-1">
                    {isCurrent && (
                      <Badge className="bg-blue-700 text-white text-[9px]">Padrão em uso</Badge>
                    )}
                    {unsupported ? (
                      <Badge
                        variant="outline"
                        className="text-[9px] bg-red-50 text-red-700 border-red-300"
                      >
                        <Ban className="w-2.5 h-2.5 mr-0.5" />
                        Não suportado
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className={`text-[9px] ${
                          ready
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-300'
                        }`}
                      >
                        {ready ? 'Pronto' : 'Não pronto'}
                      </Badge>
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">
                  {provider.description}
                  {unsupported ? (
                    <span className="block text-red-700 mt-0.5 font-medium">
                      ⛔ {provider.readyReason || 'Provedor não suportado nesta instalação.'}
                    </span>
                  ) : !ready && provider.readyReason ? (
                    <span className="block text-amber-700 mt-0.5">⚠ {provider.readyReason}</span>
                  ) : null}
                </p>
              </button>
            )
          })}
        </div>

        <div className="flex items-center justify-between pt-1">
          <p className="text-[10px] text-slate-400 flex items-center gap-1">
            <Info className="w-3 h-3" />
            "Pronto" exige credenciais salvas e último teste de conexão válido.
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-[10px] text-slate-500 h-6 px-2"
            onClick={loadReadiness}
            disabled={!readinessLoaded}
          >
            <RefreshCw className="w-3 h-3 mr-1" />
            Reavaliar
          </Button>
        </div>

        {/* Confirmação para provedor NÃO pronto */}
        <Dialog
          open={Boolean(confirmTarget)}
          onOpenChange={(open) => {
            if (!open) setConfirmTarget(null)
          }}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Definir provedor não pronto como padrão?
              </DialogTitle>
              <DialogDescription className="text-xs space-y-2 pt-1">
                <p>
                  <strong>{confirmMeta?.label || confirmTarget}</strong> não está pronto para emitir
                  cobranças (
                  {confirmReady ? '' : confirmMeta?.readyReason || 'verificação pendente'}
                  ).
                </p>
                <p>
                  Se confirmar, novas cobranças usarão este provedor e podem falhar até que as
                  credenciais/testes fiquem OK. Recomendamos escolher um provedor "Pronto".
                </p>
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmTarget(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-amber-600 hover:bg-amber-700 text-white"
                disabled={savingProvider !== null}
                onClick={() => confirmTarget && persistProvider(confirmTarget as PaymentProviderId)}
              >
                {savingProvider === confirmTarget ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> Gravando...
                  </>
                ) : (
                  'Confirmar mesmo assim'
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Feedback de gravação em andamento */}
        {savingProvider && savingProvider !== currentProvider && !savingCurrent && (
          <div className="flex items-center gap-2 text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg p-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Gravando provedor padrão: {getPaymentProviderById(savingProvider)?.label}...
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default ProviderSelector
