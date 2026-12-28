import { useCallback, useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { KeyRound, Save } from 'lucide-react'
import {
  getFiscalSettings,
  saveFiscalSettings,
  type FiscalAmbiente,
  type FiscalProvider,
  type FiscalSettings,
} from '@/services/fiscal'

const UFS = [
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

interface FormState {
  provider: FiscalProvider
  issuer_uf: string
  municipio_ibge: string
  ambiente: FiscalAmbiente
  api_key: string
  enabled: boolean
  cnae_code: string
  item_lista_servico: string
  codigo_tributario_municipio: string
  aliquota: string
  iss_retido: boolean
  descricao_padrao: string
}

const initialForm: FormState = {
  provider: 'none',
  issuer_uf: '',
  municipio_ibge: '',
  ambiente: 'HOMOLOGATION',
  api_key: '',
  enabled: true,
  cnae_code: '',
  item_lista_servico: '',
  codigo_tributario_municipio: '',
  aliquota: '',
  iss_retido: false,
  descricao_padrao: '',
}

function toForm(s: FiscalSettings): FormState {
  return {
    provider: s.provider || 'none',
    issuer_uf: s.issuer_uf || '',
    municipio_ibge: s.municipio_ibge || '',
    ambiente: s.ambiente || 'HOMOLOGATION',
    api_key: '', // nunca pré-preencher: o valor salvo não é reexibido
    enabled: s.enabled,
    cnae_code: s.cnae_code || '',
    item_lista_servico: s.item_lista_servico || '',
    codigo_tributario_municipio: s.codigo_tributario_municipio || '',
    aliquota: s.aliquota ? String(s.aliquota) : '',
    iss_retido: s.iss_retido,
    descricao_padrao: s.descricao_padrao || '',
  }
}

export function FiscalSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const [settingsId, setSettingsId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(initialForm)
  const [apiKeyConfigured, setApiKeyConfigured] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [savedOk, setSavedOk] = useState(false)

  const load = useCallback(async () => {
    if (!open) return
    setLoading(true)
    setError('')
    setSavedOk(false)
    try {
      const s = await getFiscalSettings()
      if (s) {
        setSettingsId(s.id)
        setForm(toForm(s))
        setApiKeyConfigured(Boolean(s.api_key_configured))
      } else {
        setSettingsId(null)
        setForm(initialForm)
        setApiKeyConfigured(false)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao carregar as Configurações Fiscais.')
    } finally {
      setLoading(false)
    }
  }, [open])

  useEffect(() => {
    load()
  }, [load])

  const setField = <K extends keyof FormState>(field: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [field]: value }))
    setSavedOk(false)
    setError('')
  }

  const handleSave = async () => {
    setError('')
    setSavedOk(false)
    const primeiraConfiguracao = !settingsId
    if (primeiraConfiguracao && !form.api_key.trim()) {
      setError('Informe a chave de API (api_key) do provedor no primeiro salvamento.')
      return
    }
    setSaving(true)
    try {
      const saved = await saveFiscalSettings({
        provider: form.provider,
        issuer_uf: form.issuer_uf,
        municipio_ibge: form.municipio_ibge,
        ambiente: form.ambiente,
        api_key: form.api_key.trim() || undefined,
        enabled: form.enabled,
        cnae_code: form.cnae_code,
        item_lista_servico: form.item_lista_servico,
        codigo_tributario_municipio: form.codigo_tributario_municipio,
        aliquota: form.aliquota ? Number(form.aliquota.replace(',', '.')) : 0,
        iss_retido: form.iss_retido,
        descricao_padrao: form.descricao_padrao,
      })
      setSettingsId(saved.id || settingsId)
      setApiKeyConfigured(Boolean(saved.api_key_configured))
      setForm((f) => ({ ...f, api_key: '' }))
      setSavedOk(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao salvar as Configurações Fiscais.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Configurações Fiscais (NFS-e)</DialogTitle>
          <DialogDescription>
            Provedor de emissão de NFS-e, município e ambiente. A chave de API é armazenada de forma
            protegida e nunca é reexibida — apenas se está configurada.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-3 py-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-2/3" />
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="fiscal-provider">Provedor de NFS-e</Label>
              <Select
                value={form.provider}
                onValueChange={(v) => setField('provider', v as FiscalProvider)}
              >
                <SelectTrigger id="fiscal-provider">
                  <SelectValue placeholder="Selecione o provedor" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="focus_nfe">Focus NFe</SelectItem>
                  <SelectItem value="none">Nenhum</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="fiscal-uf">UF emissora</Label>
                <Select value={form.issuer_uf} onValueChange={(v) => setField('issuer_uf', v)}>
                  <SelectTrigger id="fiscal-uf">
                    <SelectValue placeholder="Selecione a UF" />
                  </SelectTrigger>
                  <SelectContent>
                    {UFS.map((uf) => (
                      <SelectItem key={uf} value={uf}>
                        {uf}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="fiscal-ibge">Código IBGE do município</Label>
                <Input
                  id="fiscal-ibge"
                  inputMode="numeric"
                  maxLength={7}
                  placeholder="Ex.: 5002704 (Campo Grande/MS)"
                  value={form.municipio_ibge}
                  onChange={(e) => setField('municipio_ibge', e.target.value.replace(/\D/g, ''))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="fiscal-ambiente">Ambiente</Label>
                <Select
                  value={form.ambiente}
                  onValueChange={(v) => setField('ambiente', v as FiscalAmbiente)}
                >
                  <SelectTrigger id="fiscal-ambiente">
                    <SelectValue placeholder="Selecione o ambiente" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HOMOLOGATION">Homologação (testes)</SelectItem>
                    <SelectItem value="PRODUCTION">Produção</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Padrão: Homologação. Mude para Produção somente quando o município estiver
                  liberado no provedor.
                </p>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="fiscal-api-key" className="flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  Chave de API do provedor
                </Label>
                <Input
                  id="fiscal-api-key"
                  type="password"
                  autoComplete="off"
                  placeholder={
                    apiKeyConfigured ? '•••••••• (configurada)' : 'Cole a chave de API do provedor'
                  }
                  value={form.api_key}
                  onChange={(e) => setField('api_key', e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {apiKeyConfigured
                    ? 'Chave configurada. Deixe vazio para manter a atual; digite uma nova para substituir.'
                    : 'Chave não configurada. Necessária para emitir NFS-e.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="space-y-0.5">
                <Label htmlFor="fiscal-sync" className="font-normal">
                  Sincronização automática de status
                </Label>
                <p className="text-xs text-muted-foreground">
                  Consulta o provedor a cada 15 minutos atualizando notas em processamento.
                </p>
              </div>
              <Switch
                id="fiscal-sync"
                checked={form.enabled}
                onCheckedChange={(v) => setField('enabled', v)}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="fiscal-descricao">Descrição padrão dos serviços</Label>
              <Input
                id="fiscal-descricao"
                placeholder="Ex.: Serviços de contabilidade e assessoria"
                value={form.descricao_padrao}
                onChange={(e) => setField('descricao_padrao', e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="grid gap-2">
                <Label htmlFor="fiscal-cnae">CNAE</Label>
                <Input
                  id="fiscal-cnae"
                  inputMode="numeric"
                  value={form.cnae_code}
                  onChange={(e) => setField('cnae_code', e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="fiscal-ils">Item Lista Serviço</Label>
                <Input
                  id="fiscal-ils"
                  inputMode="numeric"
                  value={form.item_lista_servico}
                  onChange={(e) => setField('item_lista_servico', e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="fiscal-aliquota">Alíquota ISS (%)</Label>
                <Input
                  id="fiscal-aliquota"
                  inputMode="decimal"
                  value={form.aliquota}
                  onChange={(e) => setField('aliquota', e.target.value)}
                />
              </div>
            </div>

            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            {savedOk && !error && (
              <div className="flex items-center gap-2" role="status">
                <Badge variant="outline" className="border-green-600 text-green-700">
                  Salvo
                </Badge>
                <span className="text-sm text-muted-foreground">
                  Configurações fiscais salvas com sucesso.
                </span>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          <Button onClick={handleSave} disabled={loading || saving}>
            <Save className="mr-2 h-4 w-4" aria-hidden="true" />
            {saving ? 'Salvando…' : 'Salvar configurações'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
