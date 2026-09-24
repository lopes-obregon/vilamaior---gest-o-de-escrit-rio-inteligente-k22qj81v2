import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Sparkles,
  Plus,
  Pencil,
  Trash2,
  Lock,
  Tag,
  Search,
  RefreshCw,
  Info,
  Check,
  Copy,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from 'sonner'
import {
  getAllContractVariables,
  createCustomContractVariable,
  updateCustomContractVariable,
  deleteCustomContractVariable,
  type ContractVariableItem,
} from '@/services/contract-variables-data'
import { useAuth } from '@/hooks/use-auth'
import { getErrorMessage } from '@/lib/pocketbase/errors'

interface ContractVariablesManagerProps {
  onVariablesChange?: () => void
}

export function ContractVariablesManager({ onVariablesChange }: ContractVariablesManagerProps) {
  const { canWrite, isAdmin } = useAuth()
  const [variables, setVariables] = useState<ContractVariableItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')

  // Modal Create/Edit
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingVar, setEditingVar] = useState<ContractVariableItem | null>(null)
  const [formName, setFormName] = useState('')
  const [formLabel, setFormLabel] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const [formDefaultValue, setFormDefaultValue] = useState('')
  const [formCategory, setFormCategory] = useState('')
  const [saving, setSaving] = useState(false)

  // Modal Delete
  const [varToDelete, setVarToDelete] = useState<ContractVariableItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Feedback de cópia
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const loadVariables = useCallback(async () => {
    try {
      setLoading(true)
      const list = await getAllContractVariables()
      setVariables(list)
    } catch (err) {
      toast.error('Erro ao carregar variáveis de contrato: ' + getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadVariables()
  }, [loadVariables])

  const categories = useMemo(() => {
    const set = new Set<string>()
    variables.forEach((v) => {
      if (v.category) set.add(v.category)
    })
    return ['all', ...Array.from(set)]
  }, [variables])

  const filteredVariables = useMemo(() => {
    const term = search.toLowerCase()
    return variables.filter((v) => {
      const matchSearch =
        v.name.toLowerCase().includes(term) ||
        v.label.toLowerCase().includes(term) ||
        (v.description || '').toLowerCase().includes(term) ||
        (v.default_value || '').toLowerCase().includes(term)
      const matchCat = selectedCategory === 'all' || v.category === selectedCategory
      return matchSearch && matchCat
    })
  }, [variables, search, selectedCategory])

  const handleOpenCreate = () => {
    setEditingVar(null)
    setFormName('')
    setFormLabel('')
    setFormDescription('')
    setFormDefaultValue('')
    setFormCategory('Personalizada')
    setIsModalOpen(true)
  }

  const handleOpenEdit = (v: ContractVariableItem) => {
    setEditingVar(v)
    setFormName(v.name)
    setFormLabel(v.label)
    setFormDescription(v.description || '')
    setFormDefaultValue(v.default_value || '')
    setFormCategory(v.category || 'Personalizada')
    setIsModalOpen(true)
  }

  const handleCopyTag = (name: string) => {
    const tag = `{{${name}}}`
    navigator.clipboard.writeText(tag)
    setCopiedKey(tag)
    setTimeout(() => setCopiedKey(null), 1800)
    toast.success(`Variável ${tag} copiada para a área de transferência!`)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formLabel.trim()) {
      toast.error('Informe o rótulo da variável')
      return
    }

    try {
      setSaving(true)
      if (editingVar) {
        // Atualiza variável personalizada existente
        await updateCustomContractVariable(editingVar.id, {
          label: formLabel,
          description: formDescription,
          default_value: formDefaultValue,
          category: formCategory,
        })
        toast.success(`Variável {{${editingVar.name}}} atualizada com sucesso!`)
      } else {
        // Cria nova variável
        if (!formName.trim()) {
          toast.error('Informe o identificador da variável (ex: testemunha_nome)')
          return
        }
        const created = await createCustomContractVariable({
          name: formName,
          label: formLabel,
          description: formDescription,
          default_value: formDefaultValue,
          category: formCategory || 'Personalizada',
        })
        toast.success(`Variável {{${created.name}}} criada com sucesso!`)
      }

      setIsModalOpen(false)
      await loadVariables()
      onVariablesChange?.()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!varToDelete) return
    try {
      setDeleting(true)
      await deleteCustomContractVariable(varToDelete.id)
      toast.success(`Variável {{${varToDelete.name}}} excluída`)
      setVarToDelete(null)
      await loadVariables()
      onVariablesChange?.()
    } catch (err) {
      toast.error('Erro ao excluir: ' + getErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            Gerenciador de Variáveis de Minuta
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Visualize as variáveis nativas e adicione variáveis dinâmicas personalizadas para usar
            nos contratos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadVariables}
            disabled={loading}
            className="text-xs text-slate-600 h-8"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
          {canWrite && (
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="bg-blue-900 hover:bg-blue-800 text-white font-medium text-xs h-8 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Nova Variável
            </Button>
          )}
        </div>
      </div>

      {/* Filter and Category Pills */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Buscar por tag, rótulo ou valor padrão..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 text-xs bg-white border-slate-200 h-8"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {categories.map((cat) => (
            <Button
              key={cat}
              variant={selectedCategory === cat ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSelectedCategory(cat)}
              className={`text-[11px] h-7 px-2.5 capitalize ${
                selectedCategory === cat
                  ? 'bg-blue-900 text-white hover:bg-blue-800'
                  : 'text-slate-600 bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat === 'all' ? 'Todas' : cat}
            </Button>
          ))}
        </div>
      </div>

      {/* Variables Table / Cards */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-12 text-slate-400 bg-white rounded-xl border border-slate-200 shadow-xs">
          <RefreshCw className="w-6 h-6 animate-spin text-blue-600 mb-2" />
          <p className="text-xs">Carregando catálogo de variáveis...</p>
        </div>
      ) : filteredVariables.length === 0 ? (
        <Card className="border-slate-200 border-dashed bg-white py-8 text-center shadow-xs">
          <CardContent className="space-y-3">
            <Tag className="w-8 h-8 text-slate-300 mx-auto" />
            <div>
              <p className="text-sm font-semibold text-slate-700">Nenhuma variável encontrada</p>
              <p className="text-xs text-slate-400 mt-0.5">Tente ajustar o filtro de busca.</p>
            </div>
            {canWrite && (
              <Button
                onClick={handleOpenCreate}
                size="sm"
                className="bg-blue-900 hover:bg-blue-800 text-white text-xs"
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                Criar Variável Personalizada
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredVariables.map((item) => {
            const tagStr = `{{${item.name}}}`
            const isSys = item.is_system

            return (
              <Card
                key={item.id}
                className="border-slate-200 bg-white hover:border-blue-300 hover:shadow-xs transition-all flex flex-col justify-between"
              >
                <CardHeader className="p-3.5 pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyTag(item.name)}
                          className="font-mono text-xs font-bold text-blue-900 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 hover:bg-blue-100 flex items-center gap-1 text-left transition-colors"
                          title="Clique para copiar a tag"
                        >
                          {copiedKey === tagStr ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-2.5 h-2.5 text-blue-700" />
                          )}
                          {tagStr}
                        </button>
                        {isSys ? (
                          <Badge
                            variant="outline"
                            className="text-[9px] px-1.5 py-0 bg-slate-100 text-slate-600 border-slate-200 gap-0.5"
                          >
                            <Lock className="w-2.5 h-2.5 text-slate-400" />
                            Sistema
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="text-[9px] px-1.5 py-0 bg-amber-50 text-amber-800 border-amber-300"
                          >
                            Personalizada
                          </Badge>
                        )}
                      </div>
                      <CardTitle className="text-xs font-semibold text-slate-800 line-clamp-1">
                        {item.label}
                      </CardTitle>
                    </div>
                  </div>
                  {item.description && (
                    <CardDescription className="text-[11px] text-slate-500 line-clamp-2 mt-1">
                      {item.description}
                    </CardDescription>
                  )}
                </CardHeader>

                <CardContent className="p-3.5 pt-1 pb-3 text-xs flex-1 space-y-2">
                  {item.default_value ? (
                    <div className="p-2 rounded bg-slate-50 border border-slate-100 text-[11px]">
                      <span className="text-slate-400 block text-[10px]">Valor Padrão:</span>
                      <span className="font-mono text-slate-800 font-medium">
                        {item.default_value}
                      </span>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400 italic">
                      {isSys
                        ? 'Preenchido dinamicamente pelo sistema'
                        : 'Sem valor padrão pré-definido'}
                    </div>
                  )}
                </CardContent>

                <div className="p-2.5 px-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs rounded-b-xl">
                  <span className="text-[10px] text-slate-500 font-medium">
                    {item.category || 'Geral'}
                  </span>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCopyTag(item.name)}
                      className="h-7 px-2 text-slate-600 hover:text-blue-700 text-xs"
                      title="Copiar tag"
                    >
                      Copiar
                    </Button>
                    {!isSys && canWrite && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenEdit(item)}
                        className="h-7 px-2 text-slate-600 hover:text-blue-700 text-xs"
                        title="Editar variável personalizada"
                      >
                        <Pencil className="w-3 h-3" />
                      </Button>
                    )}
                    {!isSys && isAdmin && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setVarToDelete(item)}
                        className="h-7 px-2 text-slate-400 hover:text-red-600 text-xs"
                        title="Excluir variável personalizada"
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Modal: Criar / Editar Variável */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-900 font-bold">
              <Tag className="w-5 h-5 text-blue-700" />
              {editingVar ? 'Editar Variável Personalizada' : 'Nova Variável Personalizada'}
            </DialogTitle>
            <DialogDescription>
              {editingVar
                ? `Altere as configurações da variável {{${editingVar.name}}}.`
                : 'Defina o identificador e rótulo. Você poderá inseri-la nos modelos de contrato e preenchê-la ao vincular a um cliente.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-3.5 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="var-name" className="text-xs font-semibold text-slate-700">
                Identificador da Variável (Tag) *
              </Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-400 select-none">
                  {'{{'}
                </span>
                <Input
                  id="var-name"
                  required
                  disabled={!!editingVar}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="ex: testemunha_nome"
                  className="font-mono text-xs pl-7 pr-7"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-400 select-none">
                  {'}}'}
                </span>
              </div>
              <p className="text-[10px] text-slate-500">
                Use letras minúsculas e sublinhado (ex: foro_comarca, taxa_extra, testemunha_cpf).
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="var-label" className="text-xs font-semibold text-slate-700">
                Rótulo / Título Amigável *
              </Label>
              <Input
                id="var-label"
                required
                value={formLabel}
                onChange={(e) => setFormLabel(e.target.value)}
                placeholder="Ex: Nome da 1ª Testemunha"
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="var-desc" className="text-xs font-semibold text-slate-700">
                Descrição ou Instrução de Preenchimento
              </Label>
              <Input
                id="var-desc"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Ex: Nome completo conforme documento de identidade"
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="var-default" className="text-xs font-semibold text-slate-700">
                  Valor Padrão Opcional
                </Label>
                <Input
                  id="var-default"
                  value={formDefaultValue}
                  onChange={(e) => setFormDefaultValue(e.target.value)}
                  placeholder="Ex: Campo Grande - MS"
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="var-cat" className="text-xs font-semibold text-slate-700">
                  Categoria
                </Label>
                <Input
                  id="var-cat"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  placeholder="Ex: Testemunhas, Foro, etc."
                  className="text-xs"
                />
              </div>
            </div>

            <DialogFooter className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
                disabled={saving}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold"
              >
                {saving ? 'Salvando...' : editingVar ? 'Salvar Alterações' : 'Criar Variável'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Confirmar Exclusão de Variável Personalizada */}
      <Dialog open={!!varToDelete} onOpenChange={(open) => !open && setVarToDelete(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-red-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5" />
              Excluir Variável Personalizada
            </DialogTitle>
            <DialogDescription>
              Tem certeza que deseja remover a variável{' '}
              <strong className="font-mono text-slate-900">
                {'{{' + varToDelete?.name + '}}'}
              </strong>
              ? Modelos que já contêm este código não terão mais a substituição automática desse
              campo.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-4">
            <Button variant="outline" onClick={() => setVarToDelete(null)} disabled={deleting}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? 'Excluindo...' : 'Sim, Excluir'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
