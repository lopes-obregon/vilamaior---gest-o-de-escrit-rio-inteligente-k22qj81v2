import { useState, useEffect } from 'react'
import {
  Building2,
  Save,
  FileCheck,
  Mail,
  Phone,
  MapPin,
  UserCheck,
  CheckCircle2,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import {
  getOfficeSettings,
  saveOfficeSettings,
  type OfficeSettings,
  type DocumentType,
  DEFAULT_OFFICE_SETTINGS,
} from '@/services/office-settings'
import { getErrorMessage } from '@/lib/pocketbase/errors'

interface OfficeSettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved?: (settings: OfficeSettings) => void
}

export function OfficeSettingsDialog({ open, onOpenChange, onSaved }: OfficeSettingsDialogProps) {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [settingsId, setSettingsId] = useState<string | undefined>(undefined)

  const [officeName, setOfficeName] = useState(DEFAULT_OFFICE_SETTINGS.office_name)
  const [docType, setDocType] = useState<DocumentType>(DEFAULT_OFFICE_SETTINGS.doc_type)
  const [taxId, setTaxId] = useState(DEFAULT_OFFICE_SETTINGS.tax_id)
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [cityState, setCityState] = useState('')
  const [representativeName, setRepresentativeName] = useState('')
  const [representativeRole, setRepresentativeRole] = useState(
    DEFAULT_OFFICE_SETTINGS.representative_role || 'Contador Responsável',
  )

  useEffect(() => {
    if (!open) return
    let mounted = true
    setLoading(true)

    getOfficeSettings()
      .then((data) => {
        if (!mounted) return
        if (data) {
          setSettingsId(data.id)
          setOfficeName(data.office_name || DEFAULT_OFFICE_SETTINGS.office_name)
          setDocType((data.doc_type as DocumentType) || 'CNPJ')
          setTaxId(data.tax_id || '')
          setEmail(data.email || '')
          setPhone(data.phone || '')
          setAddress(data.address || '')
          setCityState(data.city_state || '')
          setRepresentativeName(data.representative_name || '')
          setRepresentativeRole(data.representative_role || 'Contador Responsável')
        }
      })
      .catch((err) => {
        console.error(err)
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })

    return () => {
      mounted = false
    }
  }, [open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setSaving(true)
      const saved = await saveOfficeSettings(
        {
          office_name: officeName.trim() || DEFAULT_OFFICE_SETTINGS.office_name,
          doc_type: docType,
          tax_id: taxId.trim(),
          email: email.trim(),
          phone: phone.trim(),
          address: address.trim(),
          city_state: cityState.trim(),
          representative_name: representativeName.trim(),
          representative_role: representativeRole.trim(),
        },
        settingsId,
      )

      toast.success('Dados do escritório salvos com sucesso!')
      onSaved?.(saved)
      onOpenChange(false)
    } catch (err) {
      toast.error('Erro ao salvar dados do escritório: ' + getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between pr-4">
            <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-700" />
              Configuração do Escritório (Contratada)
            </DialogTitle>
            <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-xs">
              Contratos & Impressão
            </Badge>
          </div>
          <DialogDescription className="text-xs text-slate-500">
            Configure o nome oficial, documento (CNPJ ou CPF) e dados que representam o seu
            escritório nos contratos gerados e impressos.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin text-blue-600 mb-2" />
            <p className="text-xs">Carregando dados do escritório...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            {/* Box Preview da Identificação */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Pré-visualização da Identificação nos Contratos:
              </span>
              <p className="text-xs font-bold text-slate-900">
                {officeName || 'Escritório Contábil & Financeiro'}
              </p>
              <p className="text-[11px] text-slate-600">
                CONTRATADA{taxId ? ` • ${docType}: ${taxId}` : ' (Documento a definir)'}
              </p>
            </div>

            <div className="space-y-3">
              {/* Nome do Escritório */}
              <div className="space-y-1.5">
                <Label htmlFor="off-name" className="text-xs font-semibold text-slate-700">
                  Nome / Razão Social do Escritório *
                </Label>
                <Input
                  id="off-name"
                  required
                  value={officeName}
                  onChange={(e) => setOfficeName(e.target.value)}
                  placeholder="Ex: Vilamaior Contabilidade e Assessoria Ltda"
                  className="text-xs font-medium"
                />
              </div>

              {/* Tipo de Documento e Número */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5 sm:col-span-1">
                  <Label htmlFor="off-doctype" className="text-xs font-semibold text-slate-700">
                    Tipo de Documento
                  </Label>
                  <Select value={docType} onValueChange={(val: DocumentType) => setDocType(val)}>
                    <SelectTrigger id="off-doctype" className="text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CNPJ">CNPJ (Pessoa Jurídica)</SelectItem>
                      <SelectItem value="CPF">CPF (Pessoa Física / Autônomo)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="off-taxid" className="text-xs font-semibold text-slate-700">
                    Número do {docType} *
                  </Label>
                  <Input
                    id="off-taxid"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    placeholder={docType === 'CNPJ' ? '00.000.000/0001-00' : '000.000.000-00'}
                    className="text-xs font-medium"
                  />
                </div>
              </div>

              {/* E-mail e Telefone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="off-email" className="text-xs font-semibold text-slate-700">
                    E-mail de Contato
                  </Label>
                  <Input
                    id="off-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contato@escritorio.com.br"
                    className="text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="off-phone" className="text-xs font-semibold text-slate-700">
                    Telefone / WhatsApp
                  </Label>
                  <Input
                    id="off-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(00) 00000-0000"
                    className="text-xs"
                  />
                </div>
              </div>

              {/* Endereço e Cidade/UF */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="off-addr" className="text-xs font-semibold text-slate-700">
                    Endereço Completo
                  </Label>
                  <Input
                    id="off-addr"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Rua, Número, Bairro"
                    className="text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="off-city" className="text-xs font-semibold text-slate-700">
                    Cidade / UF
                  </Label>
                  <Input
                    id="off-city"
                    value={cityState}
                    onChange={(e) => setCityState(e.target.value)}
                    placeholder="Ex: Campo Grande - MS"
                    className="text-xs"
                  />
                </div>
              </div>

              {/* Representante Responsável (opcional) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                <div className="space-y-1.5">
                  <Label htmlFor="off-rep-name" className="text-xs font-semibold text-slate-700">
                    Nome do Responsável / Titular
                  </Label>
                  <Input
                    id="off-rep-name"
                    value={representativeName}
                    onChange={(e) => setRepresentativeName(e.target.value)}
                    placeholder="Ex: Nome do Contador"
                    className="text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="off-rep-role" className="text-xs font-semibold text-slate-700">
                    Cargo / Função
                  </Label>
                  <Input
                    id="off-rep-role"
                    value={representativeRole}
                    onChange={(e) => setRepresentativeRole(e.target.value)}
                    placeholder="Ex: Contador Responsável"
                    className="text-xs"
                  />
                </div>
              </div>
            </div>

            <DialogFooter className="pt-4 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={saving}
                size="sm"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                size="sm"
                className="bg-blue-700 hover:bg-blue-800 text-white font-medium"
              >
                <Save className={`w-3.5 h-3.5 mr-1.5 ${saving ? 'animate-spin' : ''}`} />
                {saving ? 'Salvando...' : 'Salvar Dados do Escritório'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
