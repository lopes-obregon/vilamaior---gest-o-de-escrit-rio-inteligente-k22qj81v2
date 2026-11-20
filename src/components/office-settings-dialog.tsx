import { useCallback, useEffect, useMemo, useState } from 'react'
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
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Building2, Eye, Pencil, RefreshCw } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { isValidTaxId } from '@/lib/tax-id'
import {
  canEditOffice,
  formatDoc,
  getEscritorioTaxId,
  getMeuEscritorio,
  saveEscritorio,
  type Escritorio,
  type EscritorioDocType,
  type EscritorioFormData,
} from '@/services/escritorios'
import { cn } from '@/lib/utils'

const UF_LIST = [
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

const initialForm: EscritorioFormData = {
  nome: '',
  doc_type: 'CNPJ',
  cnpj: '',
  cpf: '',
  email: '',
  telefone: '',
  endereco_logradouro: '',
  endereco_numero: '',
  endereco_complemento: '',
  endereco_bairro: '',
  endereco_cidade: '',
  endereco_uf: '',
  endereco_cep: '',
  registro_crc: '',
  logo_url: '',
  representante_nome: '',
  representante_cargo: '',
}

function toForm(e: Escritorio): EscritorioFormData {
  return {
    nome: e.nome || '',
    doc_type: (e.doc_type || 'CNPJ') as EscritorioDocType,
    cnpj: e.cnpj || '',
    cpf: e.cpf || '',
    email: e.email || '',
    telefone: e.telefone || '',
    endereco_logradouro: e.endereco_logradouro || '',
    endereco_numero: e.endereco_numero || '',
    endereco_complemento: e.endereco_complemento || '',
    endereco_bairro: e.endereco_bairro || '',
    endereco_cidade: e.endereco_cidade || '',
    endereco_uf: e.endereco_uf || '',
    endereco_cep: e.endereco_cep || '',
    registro_crc: e.registro_crc || '',
    logo_url: e.logo_url || '',
    representante_nome: e.representante_nome || '',
    representante_cargo: e.representante_cargo || '',
  }
}

const fieldOf = (fd: EscritorioFormData, docType: EscritorioDocType) =>
  docType === 'CPF' ? fd.cpf || '' : fd.cnpj || ''

const setFieldOf = (fd: EscritorioFormData, docType: EscritorioDocType, v: string) =>
  docType === 'CPF' ? { ...fd, cpf: v } : { ...fd, cnpj: v }

export function OfficeSettingsDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onSaved?: (escritorio: Escritorio) => void
}) {
  const { user } = useAuth()
  const [escritorio, setEscritorio] = useState<Escritorio | null>(null)
  const [form, setForm] = useState<EscritorioFormData>(initialForm)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [mode, setMode] = useState<'view' | 'edit'>('view')

  const canEdit = useMemo(() => canEditOffice(user), [user])

  const load = useCallback(async () => {
    if (!open) return
    setLoading(true)
    setError('')
    setSaved(false)
    try {
      const data = await getMeuEscritorio()
      setEscritorio(data)
      if (data) {
        setForm(toForm(data))
        setMode('view')
      } else {
        setForm(initialForm)
        setMode(canEdit ? 'edit' : 'view')
      }
    } finally {
      setLoading(false)
    }
  }, [open, canEdit])

  useEffect(() => {
    load()
  }, [load])

  // Derivado no render — sem useEffect nem estado duplicado
  const docValue = useMemo(() => fieldOf(form, form.doc_type), [form.doc_type, form.cnpj, form.cpf])
  const docFormatted = useMemo(
    () => (docValue ? formatDoc(form.doc_type, docValue) : ''),
    [form.doc_type, docValue],
  )
  const docDigits = useMemo(() => docValue.replace(/\D/g, ''), [docValue])
  const docError =
    docDigits && !isValidTaxId(form.doc_type, docDigits)
      ? `${form.doc_type} inválido: verifique os dígitos informados.`
      : ''

  // CEP: máscara 00000-000 derivada no render
  const cepFormatted = form.endereco_cep
    ? form.endereco_cep
        .replace(/\D/g, '')
        .padEnd(8, '_')
        .slice(0, 8)
        .replace(/(\d{5})(\d{0,3})/, (_, a, b) => (b ? `${a}-${b}` : a))
    : ''

  const setField = (field: keyof EscritorioFormData, value: string) => {
    setForm((f) => ({ ...f, [field]: value }))
    setSaved(false)
    setError('')
  }

  const setDocType = (dt: EscritorioDocType) => {
    setForm((f) => ({ ...f, doc_type: dt }))
  }

  const handleSave = async () => {
    setError('')
    if (!form.nome.trim()) {
      setError('Informe o nome / razão social do escritório.')
      return
    }
    if (docError) {
      setError(docError)
      return
    }
    setSaving(true)
    try {
      const updated = await saveEscritorio(form, escritorio?.id)
      setEscritorio(updated)
      setForm(toForm(updated))
      setSaved(true)
      setMode('view')
      onSaved?.(updated)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao salvar os dados do escritório.')
    } finally {
      setSaving(false)
    }
  }

  const readOnly = !canEdit || mode === 'view'

  return (
    <Dialog open={open} onOpenChange={onOpenChange} onInteractOutside={(e) => e.preventDefault()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" /> Configuração do Escritório
          </DialogTitle>
          <DialogDescription>
            Dados usados em contratos, impressões e documentos gerados pelo sistema.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-4 py-2">
            {/* Skeleton na área de dados apenas — cabeçalho e botões já estão estáticos */}
            <Skeleton className="h-9 w-3/4" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
            <Skeleton className="h-9 w-1/2" />
          </div>
        ) : (
          <>
            {!canEdit && (
              <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                <Eye className="h-4 w-4 mt-0.5 shrink-0" />
                <span>
                  Modo leitura: apenas Dono/Gestor pode editar a Configuração do Escritório.
                </span>
              </div>
            )}
            {canEdit && (
              <div className="flex items-center justify-between">
                <div />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setMode((m) => (m === 'view' ? 'edit' : 'view'))}
                  className="gap-1.5"
                >
                  {mode === 'view' ? (
                    <>
                      <Pencil className="h-3.5 w-3.5" /> Editar
                    </>
                  ) : (
                    'Cancelar'
                  )}
                </Button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="escritorio-nome">Nome / Razão Social</Label>
                <Input
                  id="escritorio-nome"
                  value={form.nome}
                  onChange={(e) => setField('nome', e.target.value)}
                  disabled={readOnly}
                  placeholder="Nome do escritório"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Tipo de Documento</Label>
                <Select value={form.doc_type} onValueChange={setDocType} disabled={readOnly}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CNPJ">CNPJ</SelectItem>
                    <SelectItem value="CPF">CPF</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="escritorio-doc">{form.doc_type}</Label>
                <Input
                  id="escritorio-doc"
                  value={docFormatted || docValue}
                  onChange={(e) => setForm((f) => setFieldOf(f, f.doc_type, e.target.value))}
                  disabled={readOnly}
                  placeholder={form.doc_type === 'CPF' ? '000.000.000-00' : '00.000.000/0000-00'}
                  className={cn(docError && 'border-red-500')}
                />
                {docError && <p className="text-xs text-red-600">{docError}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="escritorio-email">E-mail de Contato</Label>
                <Input
                  id="escritorio-email"
                  type="email"
                  value={form.email || ''}
                  onChange={(e) => setField('email', e.target.value)}
                  disabled={readOnly}
                  placeholder="contato@escritorio.com.br"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="escritorio-telefone">Telefone / WhatsApp</Label>
                <Input
                  id="escritorio-telefone"
                  value={form.telefone || ''}
                  onChange={(e) => setField('telefone', e.target.value)}
                  disabled={readOnly}
                  placeholder="(67) 99999-0000"
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="escritorio-log">Logradouro</Label>
                <Input
                  id="escritorio-log"
                  value={form.endereco_logradouro || ''}
                  onChange={(e) => setField('endereco_logradouro', e.target.value)}
                  disabled={readOnly}
                  placeholder="Rua, avenida..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="escritorio-num">Número</Label>
                <Input
                  id="escritorio-num"
                  value={form.endereco_numero || ''}
                  onChange={(e) => setField('endereco_numero', e.target.value)}
                  disabled={readOnly}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="escritorio-comp">Complemento</Label>
                <Input
                  id="escritorio-comp"
                  value={form.endereco_complemento || ''}
                  onChange={(e) => setField('endereco_complemento', e.target.value)}
                  disabled={readOnly}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="escritorio-bairro">Bairro</Label>
                <Input
                  id="escritorio-bairro"
                  value={form.endereco_bairro || ''}
                  onChange={(e) => setField('endereco_bairro', e.target.value)}
                  disabled={readOnly}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="escritorio-cidade">Cidade</Label>
                <Input
                  id="escritorio-cidade"
                  value={form.endereco_cidade || ''}
                  onChange={(e) => setField('endereco_cidade', e.target.value)}
                  disabled={readOnly}
                />
              </div>
              <div className="space-y-1.5">
                <Label>UF</Label>
                <Select
                  value={form.endereco_uf || undefined}
                  onValueChange={(v) => setField('endereco_uf', v)}
                  disabled={readOnly}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {UF_LIST.map((uf) => (
                      <SelectItem key={uf} value={uf}>
                        {uf}
                      </SelectItem>
                    ))}
                    {form.endereco_uf && !UF_LIST.includes(form.endereco_uf) && (
                      <SelectItem value={form.endereco_uf}>{form.endereco_uf}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="escritorio-cep">CEP</Label>
                <Input
                  id="escritorio-cep"
                  value={cepFormatted}
                  onChange={(e) =>
                    setField('endereco_cep', e.target.value.replace(/\D/g, '').slice(0, 8))
                  }
                  disabled={readOnly}
                  placeholder="00000-000"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="escritorio-crc">Registro CRC</Label>
                <Input
                  id="escritorio-crc"
                  value={form.registro_crc || ''}
                  onChange={(e) => setField('registro_crc', e.target.value)}
                  disabled={readOnly}
                  placeholder="1P.001.000-O"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="escritorio-logo">URL da Logo</Label>
                <Input
                  id="escritorio-logo"
                  value={form.logo_url || ''}
                  onChange={(e) => setField('logo_url', e.target.value)}
                  disabled={readOnly}
                  placeholder="https://... (opcional)"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="escritorio-rep-nome">Nome do Responsável</Label>
                <Input
                  id="escritorio-rep-nome"
                  value={form.representante_nome || ''}
                  onChange={(e) => setField('representante_nome', e.target.value)}
                  disabled={readOnly}
                  placeholder="Nome do contator responsável"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="escritorio-rep-cargo">Cargo do Responsável</Label>
                <Input
                  id="escritorio-rep-cargo"
                  value={form.representante_cargo || ''}
                  onChange={(e) => setField('representante_cargo', e.target.value)}
                  disabled={readOnly}
                  placeholder="Contador Responsável"
                />
              </div>
            </div>

            {error && (
              <p className="text-sm text-red-600" role="alert">
                {error}
              </p>
            )}
            {saved && !error && (
              <p className="text-sm text-green-700" role="status">
                Dados do escritório salvos com sucesso.
              </p>
            )}

            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Fechar
              </Button>
              {canEdit && mode === 'edit' && (
                <Button onClick={handleSave} disabled={saving || !!docError}>
                  {saving ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" /> Salvando...
                    </>
                  ) : (
                    'Salvar'
                  )}
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
