import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  FileCode,
  Plus,
  Pencil,
  Trash2,
  Copy,
  Check,
  Search,
  Sparkles,
  BookOpen,
  DollarSign,
  Calendar,
  Layers,
  RefreshCw,
  Eye,
  Info,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
  getAllContractTemplates,
  createContractTemplate,
  updateContractTemplate,
  deleteContractTemplate,
  CONTRACT_TEMPLATE_VARIABLES,
  type ContractTemplateItem,
} from '@/services/contract-templates'
import { useAuth } from '@/hooks/use-auth'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { markdownToContractHtml } from '@/lib/contract-document'

export function ContractTemplatesManager() {
  const { canWrite, isAdmin } = useAuth()
  const [templates, setTemplates] = useState<ContractTemplateItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  // Modal create/edit state
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<ContractTemplateItem | null>(null)
  const [formTitle, setFormTitle] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const [formPeriodicity, setFormPeriodicity] = useState<'mensal' | 'trimestral' | 'anual'>(
    'mensal',
  )
  const [formDefaultValue, setFormDefaultValue] = useState<number>(0)
  const [formContent, setFormContent] = useState('')
  const [saving, setSaving] = useState(false)

  // Preview modal
  const [previewTemplate, setPreviewTemplate] = useState<ContractTemplateItem | null>(null)

  // Delete modal
  const [templateToDelete, setTemplateToDelete] = useState<ContractTemplateItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Feedback when copying variable
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const loadTemplates = useCallback(async () => {
    try {
      setLoading(true)
      const list = await getAllContractTemplates(false)
      setTemplates(list)
    } catch (err) {
      toast.error('Erro ao carregar modelos: ' + getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadTemplates()
  }, [loadTemplates])

  const filteredTemplates = useMemo(() => {
    const term = search.toLowerCase()
    return templates.filter((t) => {
      const matchTitle = (t.title || 'Modelo sem título').toLowerCase().includes(term)
      const matchDesc = (t.description || '').toLowerCase().includes(term)
      const matchContent = (t.extracted_content || '').toLowerCase().includes(term)
      return matchTitle || matchDesc || matchContent
    })
  }, [templates, search])

  const handleOpenCreate = () => {
    setEditingTemplate(null)
    setFormTitle('')
    setFormDescription('')
    setFormPeriodicity('mensal')
    setFormDefaultValue(0)
    setFormContent(
      `# CONTRATO DE PRESTAÇÃO DE SERVIÇOS CONTÁBEIS\n\n## 1. DAS PARTES\n**CONTRATANTE:** {{cliente_nome}}, CPF/CNPJ: {{cliente_cpf_cnpj}}, e-mail: {{cliente_email}}, telefone: {{cliente_telefone}}.\n**CONTRATADA:** {{escritorio_nome}}, CNPJ: {{escritorio_cnpj}}, sob responsabilidade técnica de {{escritorio_responsavel}}.\n\n## 2. DO OBJETO\nPrestação continuada de assessoria contábil, fiscal e cumprimento de rotinas operacionais.\n\n## 3. DOS HONORÁRIOS\nO valor pactuado é de **{{valor_mensal}}** com vencimento a cada dia {{dia_vencimento}} em periodicidade {{periodicidade}}.\n\n## 4. DA VIGÊNCIA\nInício em {{data_inicio}}, com vigência até {{data_fim}}.`,
    )
    setIsFormOpen(true)
  }

  const handleOpenEdit = (t: ContractTemplateItem) => {
    setEditingTemplate(t)
    setFormTitle(t.title || 'Modelo de Contrato')
    setFormDescription(t.description || '')
    setFormPeriodicity(t.periodicity || 'mensal')
    setFormDefaultValue(t.default_value || 0)
    setFormContent(t.extracted_content || '')
    setIsFormOpen(true)
  }

  const handleDuplicate = async (t: ContractTemplateItem) => {
    try {
      setSaving(true)
      await createContractTemplate({
        title: `${t.title || 'Modelo'} (Cópia)`,
        description: t.description,
        periodicity: t.periodicity || 'mensal',
        default_value: t.default_value || 0,
        extracted_content: t.extracted_content,
        is_active: true,
      })
      toast.success('Modelo duplicado com sucesso!')
      loadTemplates()
    } catch (err) {
      toast.error('Erro ao duplicar modelo: ' + getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const handleInsertVariable = (variableKey: string) => {
    setFormContent(
      (prev) => prev + (prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' ') + variableKey,
    )
    setCopiedKey(variableKey)
    setTimeout(() => setCopiedKey(null), 1800)
    toast.success(`Variável ${variableKey} inserida no texto`)
  }

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formTitle.trim()) {
      toast.error('Informe o nome do modelo de contrato')
      return
    }

    try {
      setSaving(true)
      const payload = {
        title: formTitle.trim(),
        description: formDescription.trim(),
        periodicity: formPeriodicity,
        default_value: Number(formDefaultValue) || 0,
        extracted_content: formContent,
        is_active: true,
      }

      if (editingTemplate) {
        await updateContractTemplate(editingTemplate.id, payload)
        toast.success('Modelo de contrato atualizado com sucesso!')
      } else {
        await createContractTemplate(payload)
        toast.success('Modelo de contrato criado com sucesso!')
      }

      setIsFormOpen(false)
      loadTemplates()
    } catch (err) {
      toast.error('Erro ao salvar modelo: ' + getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!templateToDelete) return
    try {
      setDeleting(true)
      await deleteContractTemplate(templateToDelete.id)
      toast.success('Modelo excluído com sucesso')
      setTemplateToDelete(null)
      loadTemplates()
    } catch (err) {
      toast.error('Erro ao excluir modelo: ' + getErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <FileCode className="w-5 h-5 text-blue-700" />
            Modelos de Contrato Institucionais
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Crie e edite minutas padrões com variáveis dinâmicas de substituição para vincular aos
            clientes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadTemplates}
            disabled={loading}
            className="text-xs text-slate-600"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
          {canWrite && (
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="bg-blue-900 hover:bg-blue-800 text-white font-medium text-xs shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Novo Modelo de Contrato
            </Button>
          )}
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <Input
          placeholder="Buscar modelos por nome, cláusula ou descrição..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9 text-xs bg-white border-slate-200"
        />
      </div>

      {/* Templates Grid */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400 bg-white rounded-xl border border-slate-200 shadow-sm">
          <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mb-2" />
          <p className="text-xs">Carregando modelos de contrato...</p>
        </div>
      ) : filteredTemplates.length === 0 ? (
        <Card className="border-slate-200 border-dashed bg-white py-12 text-center shadow-sm">
          <CardContent className="space-y-4">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">Nenhum modelo encontrado</h3>
              <p className="text-xs text-slate-500 mt-1">
                Cadastre modelos reutilizáveis com variáveis como {'{{cliente_nome}}'} e{' '}
                {'{{valor_mensal}}'}.
              </p>
            </div>
            {canWrite && (
              <Button
                onClick={handleOpenCreate}
                className="bg-blue-900 hover:bg-blue-800 text-white text-xs"
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                Criar Modelo Agora
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTemplates.map((tpl) => (
            <Card
              key={tpl.id}
              className="border-slate-200 bg-white hover:border-blue-300 hover:shadow-md transition-all flex flex-col justify-between"
            >
              <CardHeader className="p-5 pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge
                        variant="outline"
                        className="bg-blue-50 text-blue-700 border-blue-200 text-[10px]"
                      >
                        Modelo
                      </Badge>
                      <Badge
                        variant="outline"
                        className="capitalize text-[10px] bg-slate-50 text-slate-700"
                      >
                        {tpl.periodicity || 'mensal'}
                      </Badge>
                    </div>
                    <CardTitle className="text-base font-bold text-slate-900 line-clamp-1 mt-1">
                      {tpl.title || 'Modelo de Contrato'}
                    </CardTitle>
                  </div>
                </div>
                <CardDescription className="text-xs text-slate-600 line-clamp-2 mt-1">
                  {tpl.description || 'Sem descrição cadastrada'}
                </CardDescription>
              </CardHeader>

              <CardContent className="p-5 pt-2 pb-4 space-y-3 flex-1">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Valor Padrão Sugerido</span>
                    <span className="font-bold text-slate-900 text-sm">
                      {formatCurrency(tpl.default_value || 0)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500 block text-[11px]">Tamanho do Texto</span>
                    <span className="font-semibold text-slate-700">
                      {(tpl.extracted_content || '').length} caracteres
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-500 line-clamp-3 italic bg-slate-50/50 p-2.5 rounded border border-slate-100 font-mono text-[11px]">
                  {tpl.extracted_content
                    ? tpl.extracted_content.slice(0, 160) + '...'
                    : 'Nenhuma cláusula redigida ainda.'}
                </p>
              </CardContent>

              <CardFooter className="p-4 pt-3 border-t border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPreviewTemplate(tpl)}
                    className="h-8 px-2 text-slate-600 hover:text-blue-700 hover:bg-blue-50"
                    title="Visualizar Modelo"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </Button>
                  {canWrite && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDuplicate(tpl)}
                      className="h-8 px-2 text-slate-600 hover:text-blue-700 hover:bg-blue-50"
                      title="Duplicar Modelo"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                  )}
                  {isAdmin && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setTemplateToDelete(tpl)}
                      className="h-8 px-2 text-slate-400 hover:text-red-600 hover:bg-red-50"
                      title="Excluir Modelo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>

                {canWrite && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleOpenEdit(tpl)}
                    className="text-xs h-8 font-semibold text-blue-900 border-blue-200 hover:bg-blue-50"
                  >
                    <Pencil className="w-3.5 h-3.5 mr-1" />
                    Editar
                  </Button>
                )}
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Dialog: Criar / Editar Modelo */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-900 font-bold">
              <FileCode className="w-5 h-5 text-blue-700" />
              {editingTemplate ? 'Editar Modelo de Contrato' : 'Novo Modelo de Contrato'}
            </DialogTitle>
            <DialogDescription>
              Configure o texto do contrato com variáveis automáticas de preenchimento. Ao vincular
              a um cliente, o sistema preencherá as variáveis com os dados reais.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveForm} className="space-y-4 py-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="tpl-title" className="text-xs font-semibold text-slate-700">
                  Nome do Modelo *
                </Label>
                <Input
                  id="tpl-title"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Ex: Contrato Padrão Simples Nacional"
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="tpl-period" className="text-xs font-semibold text-slate-700">
                    Periodicidade Sugerida
                  </Label>
                  <Select
                    value={formPeriodicity}
                    onValueChange={(v: 'mensal' | 'trimestral' | 'anual') => setFormPeriodicity(v)}
                  >
                    <SelectTrigger id="tpl-period" className="text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mensal">Mensal</SelectItem>
                      <SelectItem value="trimestral">Trimestral</SelectItem>
                      <SelectItem value="anual">Anual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="tpl-value" className="text-xs font-semibold text-slate-700">
                    Valor Padrão (R$)
                  </Label>
                  <Input
                    id="tpl-value"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formDefaultValue || ''}
                    onChange={(e) => setFormDefaultValue(Number(e.target.value))}
                    placeholder="0,00"
                    className="text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tpl-desc" className="text-xs font-semibold text-slate-700">
                Descrição / Finalidade do Modelo
              </Label>
              <Input
                id="tpl-desc"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Ex: Modelo recomendado para comércio varejista e MEI com emissão de até 20 notas/mês"
                className="text-xs"
              />
            </div>

            {/* Quick Variables insertion box */}
            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                  Variáveis Disponíveis para Substituição (Clique para Inserir)
                </span>
                <span className="text-[10px] text-blue-700 font-medium">
                  {CONTRACT_TEMPLATE_VARIABLES.length} variáveis prontas
                </span>
              </div>
              <p className="text-[11px] text-slate-600">
                Estas marcações serão substituídas pelos dados reais cadastrados no cliente ao gerar
                o contrato:
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-1">
                {CONTRACT_TEMPLATE_VARIABLES.map((v) => (
                  <Button
                    key={v.key}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleInsertVariable(v.key)}
                    className="h-6 text-[10px] font-mono px-2 bg-white text-blue-900 border-blue-200 hover:bg-blue-100 hover:text-blue-950 gap-1"
                    title={v.description}
                  >
                    {copiedKey === v.key ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Plus className="w-2.5 h-2.5" />
                    )}
                    {v.key}
                  </Button>
                ))}
              </div>
            </div>

            {/* Editor Textarea */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="tpl-content" className="text-xs font-semibold text-slate-700">
                  Texto / Minuta do Contrato (Markdown / Texto com Variáveis) *
                </Label>
                <span className="text-[10px] text-slate-400 font-mono">
                  {formContent.length} caracteres
                </span>
              </div>
              <Textarea
                id="tpl-content"
                required
                rows={14}
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                placeholder="Digite as cláusulas do contrato ou cole o modelo aqui..."
                className="font-mono text-xs leading-relaxed bg-white"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsFormOpen(false)}
                disabled={saving}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-blue-900 hover:bg-blue-800 text-white text-xs font-medium"
              >
                {saving ? 'Salvando...' : editingTemplate ? 'Salvar Alterações' : 'Criar Modelo'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Visualização Prévia do Modelo */}
      <Dialog open={!!previewTemplate} onOpenChange={(open) => !open && setPreviewTemplate(null)}>
        <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-700" />
              {previewTemplate?.title || 'Visualização do Modelo'}
            </DialogTitle>
            <DialogDescription>
              {previewTemplate?.description || 'Visualização com marcações de variáveis.'}
            </DialogDescription>
          </DialogHeader>

          {previewTemplate && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <Badge variant="outline">
                  Periodicidade: {previewTemplate.periodicity || 'mensal'}
                </Badge>
                <Badge variant="outline">
                  Valor Padrão: {formatCurrency(previewTemplate.default_value || 0)}
                </Badge>
              </div>

              <div
                className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs leading-relaxed max-h-[50vh] overflow-y-auto font-sans"
                dangerouslySetInnerHTML={{
                  __html: markdownToContractHtml(previewTemplate.extracted_content || ''),
                }}
              />
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewTemplate(null)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Confirm Delete */}
      <Dialog open={!!templateToDelete} onOpenChange={(open) => !open && setTemplateToDelete(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-red-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5" />
              Excluir Modelo de Contrato
            </DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir o modelo <strong>"{templateToDelete?.title}"</strong>?
              Esta ação não afetará os contratos já gerados para clientes.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-4">
            <Button variant="outline" onClick={() => setTemplateToDelete(null)} disabled={deleting}>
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
