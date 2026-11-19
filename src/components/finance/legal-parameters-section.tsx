import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Plus, Pencil, Trash2, RefreshCw, Scale } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { ListLoading, ListError, ListEmpty } from '@/components/list-state'
import {
  getLegalParameters,
  createLegalParameter,
  updateLegalParameter,
  deleteLegalParameter,
  getLegalParamValidity,
  LEGAL_PARAM_TYPE_LABELS,
  LEGAL_PARAM_VALIDITY_LABELS,
  currentCompetency,
  LegalParameter,
  LegalParameterFormData,
  LegalParamType,
  LegalParamValidity,
} from '@/services/legal-parameters'
import { auditService } from '@/services/audit'

const VALIDITY_BADGE: Record<LegalParamValidity, string> = {
  vigente: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  futura: 'bg-blue-100 text-blue-800 border-blue-200',
  vencida: 'bg-red-100 text-red-800 border-red-200',
  inativa: 'bg-slate-100 text-slate-600 border-slate-200',
}

const emptyForm: LegalParameterFormData = {
  name: '',
  param_type: 'aliquota',
  param_value: 0,
  param_unit: '%',
  valid_from: currentCompetency(),
  valid_to: '',
  notes: '',
  is_active: true,
}

interface Props {
  isVisible: boolean
}

export default function LegalParametersSection({ isVisible }: Props) {
  const [items, setItems] = useState<LegalParameter[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<LegalParameter | null>(null)
  const [form, setForm] = useState<LegalParameterFormData>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<LegalParameter | null>(null)
  const [deletingBusy, setDeletingBusy] = useState(false)
  const [showInactive, setShowInactive] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setItems(await getLegalParameters())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar parâmetros legais')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isVisible) load()
  }, [isVisible, load])

  const logAudit = useCallback(
    async (
      action: 'create' | 'update' | 'delete',
      param: LegalParameter | null,
      extra?: string,
    ) => {
      await auditService.logCustomAudit({
        collectionName: 'legal_parameters',
        recordId: param?.id || '',
        action,
        origin: 'web',
        details: extra || (param ? `${param.name} (${param.valid_from})` : ''),
      })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const openCreate = () => {
    setEditing(null)
    setForm({ ...emptyForm, valid_from: currentCompetency() })
    setDialogOpen(true)
  }

  const openEdit = (p: LegalParameter) => {
    setEditing(p)
    setForm({
      name: p.name,
      param_type: p.param_type,
      param_value: p.param_value,
      param_unit: p.param_unit || '',
      valid_from: p.valid_from,
      valid_to: p.valid_to || '',
      notes: p.notes || '',
      is_active: p.is_active,
    })
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error('Informe o nome do parâmetro')
      return
    }
    if (!form.valid_from) {
      toast.error('Informe o início da vigência')
      return
    }
    if (form.valid_to && form.valid_to < form.valid_from) {
      toast.error('Fim da vigência não pode ser anterior ao início')
      return
    }
    setSaving(true)
    try {
      if (editing) {
        const updated = await updateLegalParameter(editing.id, form)
        await logAudit('update', updated)
        toast.success('Parâmetro atualizado')
      } else {
        const created = await createLegalParameter(form)
        await logAudit('create', created)
        toast.success('Parâmetro criado')
      }
      setDialogOpen(false)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar parâmetro')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleting) return
    setDeletingBusy(true)
    try {
      await deleteLegalParameter(deleting.id)
      await logAudit('delete', deleting)
      toast.success('Parâmetro excluído')
      setDeleting(null)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir parâmetro')
    } finally {
      setDeletingBusy(false)
    }
  }

  const visible = showInactive ? items : items.filter((p) => getLegalParamValidity(p) !== 'inativa')

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Scale className="w-5 h-5 text-primary" /> Parâmetros Legais
          </h2>
          <p className="text-sm text-muted-foreground">
            Alíquotas, fatores e índices com vigência por competência (AAAA-MM). Usados para{' '}
            <strong>estimar</strong> valores legais — nunca para emitir guia.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Atualizar
          </Button>
          <Button size="sm" onClick={openCreate}>
            <Plus className="w-4 h-4" /> Novo parâmetro
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-2 text-sm">
        <Switch checked={showInactive} onCheckedChange={setShowInactive} id="show-inactive" />
        <Label htmlFor="show-inactive" className="cursor-pointer">
          Mostrar parâmetros inativos
        </Label>
      </div>

      {loading ? (
        <ListLoading />
      ) : error ? (
        <ListError message={error} onRetry={load} />
      ) : visible.length === 0 ? (
        <ListEmpty message="Nenhum parâmetro legal cadastrado — cadastre alíquotas, fatores municipais/estaduais e índices com vigência." />
      ) : (
        <div className="rounded-md border overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-left">
                <th className="px-3 py-2 font-medium">Nome</th>
                <th className="px-3 py-2 font-medium">Tipo</th>
                <th className="px-3 py-2 font-medium text-right">Valor</th>
                <th className="px-3 py-2 font-medium">Vigência</th>
                <th className="px-3 py-2 font-medium">Situação</th>
                <th className="px-3 py-2 font-medium">Observações</th>
                <th className="px-3 py-2 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const validity = getLegalParamValidity(p)
                return (
                  <tr key={p.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-3 py-2 font-medium">{p.name}</td>
                    <td className="px-3 py-2">
                      {LEGAL_PARAM_TYPE_LABELS[p.param_type] || p.param_type}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {p.param_value.toLocaleString('pt-BR')}
                      {p.param_unit ? ` ${p.param_unit}` : ''}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {p.valid_from} → {p.valid_to || '—'}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant="outline" className={VALIDITY_BADGE[validity]}>
                        {LEGAL_PARAM_VALIDITY_LABELS[validity]}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 max-w-[220px] truncate" title={p.notes || ''}>
                      {p.notes || '—'}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(p)}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleting(p)}
                        className="text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Dialog criar/editar */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar parâmetro' : 'Novo parâmetro legal'}</DialogTitle>
            <DialogDescription>
              Vigência por competência (AAAA-MM). Parâmetros só servem para estimar valores — a
              emissão de guias não é feita aqui.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-1.5">
              <Label>Nome *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex.: Fator municipal Campo Grande"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label>Tipo</Label>
                <Select
                  value={form.param_type}
                  onValueChange={(v) => setForm({ ...form, param_type: v as LegalParamType })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(LEGAL_PARAM_TYPE_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Valor *</Label>
                <Input
                  type="number"
                  step="any"
                  value={form.param_value}
                  onChange={(e) => setForm({ ...form, param_value: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="grid gap-1.5">
                <Label>Unidade</Label>
                <Input
                  value={form.param_unit}
                  onChange={(e) => setForm({ ...form, param_unit: e.target.value })}
                  placeholder="% / R$ / fator"
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Vigente de *</Label>
                <Input
                  type="month"
                  value={form.valid_from}
                  onChange={(e) => setForm({ ...form, valid_from: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Vigente até</Label>
                <Input
                  type="month"
                  value={form.valid_to}
                  onChange={(e) => setForm({ ...form, valid_to: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label>Observações</Label>
              <Textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Origem do valor, lei, decreto..."
              />
            </div>
            <div className="flex items-center gap-2">
              <Switch
                checked={form.is_active}
                onCheckedChange={(v) => setForm({ ...form, is_active: v })}
                id="param-active"
              />
              <Label htmlFor="param-active">Parâmetro ativo</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Criar parâmetro'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog excluir */}
      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir parâmetro</DialogTitle>
            <DialogDescription>
              Excluir "{deleting?.name}" (vigência {deleting?.valid_from} →{' '}
              {deleting?.valid_to || '—'})? Esta ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={deletingBusy}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deletingBusy}>
              {deletingBusy ? 'Excluindo...' : 'Excluir'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
