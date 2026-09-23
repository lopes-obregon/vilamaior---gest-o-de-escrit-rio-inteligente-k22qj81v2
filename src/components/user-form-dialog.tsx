import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { api } from '@/services/api'
import { createTransaction } from '@/services/transactions'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { GroupCombobox } from '@/components/group-combobox'
import {
  cleanDocument,
  formatDocument,
  validateTaxId,
  fetchCnpjBrasilApi,
} from '@/lib/document-validator'
import pb from '@/lib/pocketbase/client'
import { Loader2, Search, CheckCircle, AlertTriangle, FileText } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'

interface UserFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user?: any | null
  currentUserId?: string
  onSaved: () => void
}

export function UserFormDialog({
  open,
  onOpenChange,
  user,
  currentUserId,
  onSaved,
}: UserFormDialogProps) {
  const { canEditFinancial, isAdmin } = useAuth()
  const isEdit = !!user
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    pass: '',
    role: 'client',
    tax_id: '',
    description: '',
    contract_value: '',
    billing_period: 'mensal',
    contract_billing_day: '5',
    contract_status: 'ativo',
    contract_start_date: '',
    is_active: true,
    classification: '',
    grupo_id: '',
  })
  const [autoTask, setAutoTask] = useState(true)
  const [hasGroup, setHasGroup] = useState(false)
  const [autoRevenue, setAutoRevenue] = useState(true)
  const [autoRenew, setAutoRenew] = useState(false)
  const [searchingCnpj, setSearchingCnpj] = useState(false)
  const [docValidation, setDocValidation] = useState<{
    valid?: boolean
    message?: string
    isDuplicate?: boolean
  }>({})

  useEffect(() => {
    if (user) {
      const isPlaceholder = user.email && /^client_[0-9a-f-]+@placeholder\.com$/.test(user.email)
      setForm({
        name: user.name || '',
        email: isPlaceholder ? '' : user.email || '',
        phone: user.phone || '',
        pass: '',
        role: user.role || 'client',
        tax_id: user.tax_id || '',
        description: user.description || '',
        contract_value: user.contract_value || '',
        billing_period: user.billing_period || 'mensal',
        contract_billing_day: String(user.contract_billing_day || '5'),
        contract_status: user.contract_status || 'ativo',
        contract_start_date: user.contract_start_date
          ? String(user.contract_start_date).slice(0, 10)
          : '',
        is_active: user.is_active !== false,
        classification: user.classification || '',
        grupo_id: user.grupo_id || '',
      })
      setHasGroup(!!user.grupo_id)
      setAutoRenew(!!user.auto_renew)
    } else {
      setForm({
        name: '',
        email: '',
        phone: '',
        pass: '',
        role: 'client',
        tax_id: '',
        description: '',
        contract_value: '',
        billing_period: 'mensal',
        contract_billing_day: '5',
        contract_status: 'ativo',
        contract_start_date: '',
        is_active: true,
        classification: '',
        grupo_id: '',
      })
      setHasGroup(false)
      setAutoRenew(false)
    }
    setAutoTask(true)
    setAutoRevenue(true)
    setDocValidation({})
  }, [user, open])

  const handleDocumentChange = async (val: string) => {
    const formatted = formatDocument(val)
    setForm((prev) => ({ ...prev, tax_id: formatted }))

    const clean = cleanDocument(val)
    if (!clean) {
      setDocValidation({})
      return
    }

    if (clean.length === 11 || clean.length === 14) {
      const validation = validateTaxId(clean)
      if (!validation.valid) {
        setDocValidation({ valid: false, message: validation.message })
        return
      }

      // Check duplicates in PocketBase
      try {
        const filter =
          isEdit && user?.id ? `tax_id = '${clean}' && id != '${user.id}'` : `tax_id = '${clean}'`
        const existing = await pb.collection('users').getList(1, 1, { filter })
        if (existing.totalItems > 0) {
          setDocValidation({
            valid: false,
            isDuplicate: true,
            message: `Documento já cadastrado para o cliente: ${existing.items[0].name || existing.items[0].email}`,
          })
          return
        }
      } catch (err) {
        console.error('Erro ao verificar duplicidade de tax_id:', err)
      }

      setDocValidation({ valid: true })

      // Auto-fetch if 14 digits (CNPJ) and creating or name is empty
      if (clean.length === 14 && (!form.name || !isEdit)) {
        consultarCnpj(clean)
      }
    } else {
      setDocValidation({})
    }
  }

  const consultarCnpj = async (cnpjToSearch?: string) => {
    const raw = cnpjToSearch || form.tax_id
    const clean = cleanDocument(raw)
    if (clean.length !== 14) {
      toast.error('Digite um CNPJ completo (14 dígitos) para consultar.')
      return
    }

    setSearchingCnpj(true)
    try {
      const data = await fetchCnpjBrasilApi(clean)
      toast.success('Dados da empresa encontrados na Receita Federal!')
      setForm((prev) => {
        let suggestedClassification = prev.classification
        if (data.opcao_pelo_mei) suggestedClassification = 'MEI'
        else if (data.opcao_pelo_simples) suggestedClassification = 'Simples Nacional'

        let fullDesc = prev.description
        const address = [data.logradouro, data.numero, data.bairro, data.municipio, data.uf]
          .filter(Boolean)
          .join(', ')

        if (address && !fullDesc.includes(address)) {
          fullDesc = fullDesc ? `${fullDesc}\nEndereço: ${address}` : `Endereço: ${address}`
        }

        return {
          ...prev,
          name: data.razao_social || data.nome_fantasia || prev.name,
          phone: data.ddd_telefone_1 ? `+55 ${data.ddd_telefone_1}` : prev.phone,
          email: data.email ? data.email.toLowerCase() : prev.email,
          classification: suggestedClassification || prev.classification,
          description: fullDesc,
        }
      })
    } catch (err: any) {
      toast.warning(
        err?.message || 'Consulta automática falhou. Prossiga com o preenchimento manual.',
      )
    } finally {
      setSearchingCnpj(false)
    }
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const cleanDoc = cleanDocument(form.tax_id)
      if (cleanDoc) {
        const val = validateTaxId(cleanDoc)
        if (!val.valid) {
          toast.error(val.message || 'Documento inválido.')
          return
        }

        // Verify duplicate before submit
        const filter =
          isEdit && user?.id
            ? `tax_id = '${cleanDoc}' && id != '${user.id}'`
            : `tax_id = '${cleanDoc}'`
        const existing = await pb.collection('users').getList(1, 1, { filter })
        if (existing.totalItems > 0) {
          toast.error(`Documento duplicado: já cadastrado para "${existing.items[0].name}"`)
          return
        }
      }

      const data: Record<string, unknown> = {
        name: form.name,
        phone: form.phone,
        role: form.role,
        tax_id: cleanDoc,
        description: form.description,
        contract_value: form.contract_value ? Number(form.contract_value) : 0,
        billing_period: form.billing_period,
        contract_billing_day: Number(form.contract_billing_day) || 5,
        contract_status: form.contract_status,
        contract_start_date: form.contract_start_date || null,
        auto_renew: autoRenew,
        is_active: form.is_active,
        classification: form.classification || '',
        grupo_id: hasGroup ? form.grupo_id : '',
      }
      if (isEdit) {
        if (form.email) {
          data.email = form.email
        }
      } else {
        data.email = form.email || `client_${crypto.randomUUID()}@placeholder.com`
      }
      if (form.phone) data.username = form.phone.replace(/\D/g, '')
      if (form.pass) {
        data.password = form.pass
        data.passwordConfirm = form.pass
      } else if (!isEdit) {
        const randomPass = crypto.randomUUID()
        data.password = randomPass
        data.passwordConfirm = randomPass
      }

      let savedUser: any
      if (isEdit) {
        savedUser = await api.updateUser(user.id, data)
        toast.success('Usuário atualizado')
      } else {
        savedUser = await api.createUser(data)
        toast.success('Usuário criado')

        if (form.role === 'client' && form.contract_value) {
          if (autoTask) {
            try {
              await api.createTask({
                title: `Faturamento — ${form.name}`,
                assignee_id: currentUserId,
                status: 'pendente',
                recurrence: 'mensal',
                due_date: new Date(
                  new Date().getFullYear(),
                  new Date().getMonth(),
                  Number(form.contract_billing_day) || 5,
                )
                  .toISOString()
                  .slice(0, 10),
              })
            } catch {
              /* intentionally ignored */
            }
          }
          if (autoRevenue) {
            try {
              await createTransaction({
                description: `Honorários — ${form.name}`,
                amount: Number(form.contract_value),
                type: 'entrada',
                date: new Date().toISOString().slice(0, 10),
                category: 'Contrato',
                category_group: 'contract_revenue',
                created_by: currentUserId || '',
              })
            } catch {
              /* intentionally ignored */
            }
          }
        }
      }
      onOpenChange(false)
      onSaved()
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Editar Cadastro' : 'Novo Cadastro'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div>
            <Label>Nome</Label>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Email</Label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <Label>Telefone</Label>
              <Input
                value={form.phone}
                placeholder="+55 11 99999-9999"
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>
              Senha{' '}
              {isEdit
                ? '(deixe em branco para manter)'
                : '(opcional — gerada automaticamente se vazio)'}
            </Label>
            <Input
              type="password"
              value={form.pass}
              onChange={(e) => setForm({ ...form, pass: e.target.value })}
            />
          </div>
          <div>
            <Label>Papel / Nível de Acesso</Label>
            <Select
              value={form.role}
              onValueChange={(v) => setForm({ ...form, role: v })}
              disabled={!isAdmin && isEdit && user?.role === 'admin'}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="client">Cliente (Acesso apenas aos próprios dados)</SelectItem>
                <SelectItem value="assistente">
                  Assistente (Não edita valores/dados fiscais)
                </SelectItem>
                <SelectItem value="contador">Contador (Acesso operacional completo)</SelectItem>
                <SelectItem value="employee">Funcionário Geral</SelectItem>
                <SelectItem value="staff">Consultor (Staff)</SelectItem>
                <SelectItem value="viewer">Recepcionista (Somente Leitura)</SelectItem>
                {isAdmin && (
                  <SelectItem value="admin">Gestor (Acesso Total / Administrador)</SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>

          {form.role !== 'client' && (
            <div>
              <Label>CPF / CNPJ do Usuário</Label>
              <Input
                value={form.tax_id}
                placeholder="000.000.000-00 ou 00.000.000/0001-00"
                onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
                disabled={!canEditFinancial}
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Usado para identificação nos contratos quando você optar por assinar como usuário.
                {!canEditFinancial && ' (Restrito a Gestor e Contador)'}
              </p>
            </div>
          )}

          {form.role === 'client' && (
            <>
              <div>
                <div className="flex items-center justify-between">
                  <Label>CPF/CNPJ do Cliente</Label>
                  {cleanDocument(form.tax_id).length === 14 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => consultarCnpj()}
                      disabled={searchingCnpj}
                      className="text-xs text-blue-700 hover:text-blue-900 h-6 px-1.5"
                    >
                      {searchingCnpj ? (
                        <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                      ) : (
                        <Search className="w-3 h-3 mr-1" />
                      )}
                      Consultar Receita / BrasilAPI
                    </Button>
                  )}
                </div>
                <div className="relative mt-1">
                  <Input
                    value={form.tax_id}
                    placeholder="000.000.000-00 ou 00.000.000/0001-00"
                    disabled={!canEditFinancial}
                    onChange={(e) => handleDocumentChange(e.target.value)}
                    className={
                      docValidation.valid === false
                        ? 'border-red-500 focus-visible:ring-red-500'
                        : docValidation.valid === true
                          ? 'border-emerald-500 focus-visible:ring-emerald-500'
                          : ''
                    }
                    title={
                      !canEditFinancial
                        ? 'Assistentes não têm permissão para alterar dados fiscais (CPF/CNPJ)'
                        : ''
                    }
                  />
                  {!canEditFinancial && (
                    <p className="text-[10px] text-amber-600 mt-0.5">
                      Dados fiscais bloqueados para edição pelo papel Assistente.
                    </p>
                  )}
                  {docValidation.valid === true && (
                    <CheckCircle className="w-4 h-4 text-emerald-600 absolute right-3 top-1/2 -translate-y-1/2" />
                  )}
                  {docValidation.valid === false && (
                    <AlertTriangle className="w-4 h-4 text-red-500 absolute right-3 top-1/2 -translate-y-1/2" />
                  )}
                </div>
                {docValidation.message && (
                  <p
                    className={`text-xs mt-1 ${
                      docValidation.valid === false ? 'text-red-600 font-medium' : 'text-slate-500'
                    }`}
                  >
                    {docValidation.message}
                  </p>
                )}
                {searchingCnpj && (
                  <p className="text-xs text-blue-600 mt-1 flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" /> Consultando dados na BrasilAPI...
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Valor do Contrato (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    disabled={!canEditFinancial}
                    value={form.contract_value}
                    onChange={(e) => setForm({ ...form, contract_value: e.target.value })}
                    title={
                      !canEditFinancial
                        ? 'Assistentes não têm permissão para alterar valor de contrato'
                        : ''
                    }
                  />
                  {!canEditFinancial && (
                    <p className="text-[10px] text-amber-600 mt-0.5">
                      Edição bloqueada para o papel Assistente.
                    </p>
                  )}
                </div>
                <div>
                  <Label>Perfil de Acesso</Label>
                  <Select
                    value={form.role}
                    onValueChange={(val: any) => setForm({ ...form, role: val })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="client">Cliente</SelectItem>
                      <SelectItem value="viewer">
                        Recepcionista (Somente Leitura / Viewer)
                      </SelectItem>
                      <SelectItem value="assistente">Assistente</SelectItem>
                      <SelectItem value="staff">Consultor (Staff)</SelectItem>
                      <SelectItem value="contador">Contador</SelectItem>
                      <SelectItem value="employee">Funcionário Padrão</SelectItem>
                      <SelectItem value="admin">Gestor (Administrador)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>{' '}
              </div>
              <div>
                <Label>Classificação</Label>
                <Select
                  value={form.classification}
                  onValueChange={(v) => setForm({ ...form, classification: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MEI">MEI</SelectItem>
                    <SelectItem value="Produtor Rural">Produtor Rural</SelectItem>
                    <SelectItem value="Simples Nacional">Simples Nacional</SelectItem>
                    <SelectItem value="Lucro Presumido">Lucro Presumido</SelectItem>
                    <SelectItem value="Lucro Real">Lucro Real</SelectItem>
                    <SelectItem value="Outros">Outros</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 rounded-lg border border-slate-200 p-3 bg-slate-50">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="has-group"
                    checked={hasGroup}
                    onCheckedChange={(v) => {
                      setHasGroup(v === true)
                      if (!v) setForm({ ...form, grupo_id: '' })
                    }}
                  />
                  <Label htmlFor="has-group" className="text-sm cursor-pointer">
                    Pertence a um Grupo Econômico/Familiar?
                  </Label>
                </div>
                {hasGroup && (
                  <div>
                    <Label className="text-sm">Nome do Grupo</Label>
                    <GroupCombobox
                      value={form.grupo_id}
                      onChange={(v) => setForm({ ...form, grupo_id: v })}
                    />
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Data de Início do Contrato</Label>
                  <Input
                    type="date"
                    value={form.contract_start_date}
                    onChange={(e) => setForm({ ...form, contract_start_date: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Status do Contrato</Label>
                  <Select
                    value={form.contract_status}
                    onValueChange={(v) => setForm({ ...form, contract_status: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ativo">Ativo</SelectItem>
                      <SelectItem value="inativo">Inativo</SelectItem>
                      <SelectItem value="suspenso">Suspenso</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Dia de Faturamento</Label>
                  <Input
                    type="number"
                    min="1"
                    max="31"
                    value={form.contract_billing_day}
                    onChange={(e) => setForm({ ...form, contract_billing_day: e.target.value })}
                  />
                </div>
                <div className="flex items-end pb-1">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="auto-renew"
                      checked={autoRenew}
                      onCheckedChange={(v) => setAutoRenew(v === true)}
                    />
                    <Label htmlFor="auto-renew" className="text-sm cursor-pointer">
                      Renovação Anual Automática
                    </Label>
                  </div>
                </div>
              </div>
              <div>
                <Label>Descrição / Observações</Label>
                <Textarea
                  value={form.description}
                  placeholder="Notas sobre o cliente..."
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              {isEdit && (
                <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-3 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-teal-950 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-teal-700" />
                      Contratos Vinculados e Minutas Timbradas
                    </p>
                    <p className="text-[11px] text-teal-800">
                      Gerencie minutas a partir de modelos com variáveis dinâmicas ou imprima o
                      contrato em padrão timbrado.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onOpenChange(false)
                      // O usuário pode abrir o diálogo completo de contrato pela listagem
                      toast.info(
                        'Abra a opção "Contrato" na listagem de clientes para gerar ou imprimir minutas a partir de modelos.',
                      )
                    }}
                    className="text-xs h-7 border-teal-300 text-teal-900 hover:bg-teal-100"
                  >
                    Ver Contrato
                  </Button>
                </div>
              )}
              {!isEdit && form.contract_value && (
                <div className="space-y-2 rounded-lg border border-slate-200 p-3 bg-slate-50">
                  <p className="text-sm font-medium text-slate-700">Automação de Onboarding</p>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="auto-task"
                      checked={autoTask}
                      onCheckedChange={(v) => setAutoTask(v === true)}
                    />
                    <Label htmlFor="auto-task" className="text-sm cursor-pointer">
                      Criar tarefa mensal recorrente
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="auto-rev"
                      checked={autoRevenue}
                      onCheckedChange={(v) => setAutoRevenue(v === true)}
                    />
                    <Label htmlFor="auto-rev" className="text-sm cursor-pointer">
                      Criar receita fixa (transação de entrada)
                    </Label>
                  </div>
                </div>
              )}
            </>
          )}
          <Button type="submit" className="w-full bg-blue-900 hover:bg-blue-800">
            Salvar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
