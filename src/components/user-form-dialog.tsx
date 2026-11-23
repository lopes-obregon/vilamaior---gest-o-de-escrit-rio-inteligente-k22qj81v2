import { useEffect, useRef, useState } from 'react'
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
  formatCPF,
  formatDocument,
  validateTaxId,
  fetchCnpjBrasilApi,
} from '@/lib/document-validator'
import pb from '@/lib/pocketbase/client'
import {
  Loader2,
  Search,
  CheckCircle,
  AlertTriangle,
  FileText,
  UserCheck,
  ChevronDown,
  ChevronUp,
  MapPin,
  Building,
} from 'lucide-react'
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
    // Endereço da empresa
    address_street: '',
    address_number: '',
    address_complement: '',
    address_neighborhood: '',
    address_city: '',
    address_uf: '',
    address_zip: '',
    // Representante Legal da empresa (opcional)
    has_representative: false,
    representative_name: '',
    representative_cpf: '',
    representative_position: '',
    representative_same_address: true,
    representative_address_street: '',
    representative_address_number: '',
    representative_address_complement: '',
    representative_address_neighborhood: '',
    representative_address_city: '',
    representative_address_uf: '',
    representative_address_zip: '',
  })
  const [autoTask, setAutoTask] = useState(false)
  const [hasGroup, setHasGroup] = useState(false)
  const [autoRevenue, setAutoRevenue] = useState(false)
  const [autoRenew, setAutoRenew] = useState(false)
  const [representativeOpen, setRepresentativeOpen] = useState(false)
  const [searchingCnpj, setSearchingCnpj] = useState(false)
  const [pendingCnpjConflicts, setPendingCnpjConflicts] = useState<
    { field: 'name' | 'phone' | 'email'; label: string; from: string; to: string }[]
  >([])
  const [docValidation, setDocValidation] = useState<{
    valid?: boolean
    message?: string
    isDuplicate?: boolean
  }>({})
  const [repCpfValidation, setRepCpfValidation] = useState<{
    valid?: boolean
    message?: string
  }>({})
  // Dirty flags: impedem que um re-init (ex.: realtime atualizando o objeto user)
  // ou o autofill do navegador sobrescrevam e-mail/senha já digitados pelo usuário.
  const emailTouched = useRef(false)
  const passTouched = useRef(false)

  // Ao (re)abrir o diálogo, os campos voltam a aceitar valores do registro.
  useEffect(() => {
    if (open) {
      emailTouched.current = false
      passTouched.current = false
    }
  }, [open])

  useEffect(() => {
    if (user) {
      const isPlaceholder = user.email && /^client_[0-9a-f-]+@placeholder\.com$/.test(user.email)
      const hasRep =
        user.has_representative === true ||
        Boolean(user.representative_name || user.representative_cpf || user.representative_position)

      setForm((prev) => ({
        ...prev,
        name: user.name || '',
        email: emailTouched.current ? prev.email : isPlaceholder ? '' : user.email || '',
        phone: user.phone || '',
        pass: passTouched.current ? prev.pass : '',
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
        // Endereço
        address_street: user.address_street || '',
        address_number: user.address_number || '',
        address_complement: user.address_complement || '',
        address_neighborhood: user.address_neighborhood || '',
        address_city: user.address_city || '',
        address_uf: user.address_uf || '',
        address_zip: user.address_zip || '',
        // Representante
        has_representative: hasRep,
        representative_name: user.representative_name || '',
        representative_cpf: user.representative_cpf ? formatCPF(user.representative_cpf) : '',
        representative_position: user.representative_position || '',
        representative_same_address:
          user.representative_same_address !== undefined
            ? Boolean(user.representative_same_address)
            : true,
        representative_address_street: user.representative_address_street || '',
        representative_address_number: user.representative_address_number || '',
        representative_address_complement: user.representative_address_complement || '',
        representative_address_neighborhood: user.representative_address_neighborhood || '',
        representative_address_city: user.representative_address_city || '',
        representative_address_uf: user.representative_address_uf || '',
        representative_address_zip: user.representative_address_zip || '',
      }))
      setHasGroup(!!user.grupo_id)
      setAutoRenew(!!user.auto_renew)
      setRepresentativeOpen(hasRep)
    } else {
      setForm((prev) => ({
        ...prev,
        name: '',
        email: emailTouched.current ? prev.email : '',
        phone: '',
        pass: passTouched.current ? prev.pass : '',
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
        address_street: '',
        address_number: '',
        address_complement: '',
        address_neighborhood: '',
        address_city: '',
        address_uf: '',
        address_zip: '',
        has_representative: false,
        representative_name: '',
        representative_cpf: '',
        representative_position: '',
        representative_same_address: true,
        representative_address_street: '',
        representative_address_number: '',
        representative_address_complement: '',
        representative_address_neighborhood: '',
        representative_address_city: '',
        representative_address_uf: '',
        representative_address_zip: '',
      }))
      setHasGroup(false)
      setAutoRenew(false)
      setRepresentativeOpen(false)
    }
    setAutoTask(true)
    setAutoRevenue(true)
    setDocValidation({})
    setRepCpfValidation({})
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

  const handleRepresentativeCpfChange = (val: string) => {
    const formatted = formatCPF(val)
    setForm((prev) => ({ ...prev, representative_cpf: formatted }))

    const clean = cleanDocument(val)
    if (!clean) {
      setRepCpfValidation({})
      return
    }

    if (clean.length === 11) {
      const valRes = validateTaxId(clean)
      if (!valRes.valid) {
        setRepCpfValidation({ valid: false, message: valRes.message || 'CPF inválido.' })
      } else {
        setRepCpfValidation({ valid: true })
      }
    } else {
      setRepCpfValidation({})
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

        const newStreet = data.logradouro || prev.address_street
        const newNumber = data.numero || prev.address_number
        const newNeigh = data.bairro || prev.address_neighborhood
        const newCity = data.municipio || prev.address_city
        const newUf = data.uf || prev.address_uf
        const newZip = data.cep ? data.cep.replace(/\D/g, '') : prev.address_zip

        // P11.5b: NÃO sobrescrever nome/telefone/email já digitados sem
        // confirmação do usuário — guarda o que veio da Receita e pergunta.
        const incomingName = data.razao_social || data.nome_fantasia || ''
        const incomingPhone = data.ddd_telefone_1 ? `+55 ${data.ddd_telefone_1}` : ''
        const incomingEmail = data.email ? data.email.toLowerCase() : ''
        const conflicts: {
          field: 'name' | 'phone' | 'email'
          label: string
          from: string
          to: string
        }[] = []
        if (incomingName && prev.name && prev.name.trim() && prev.name.trim() !== incomingName) {
          conflicts.push({ field: 'name', label: 'Nome', from: prev.name.trim(), to: incomingName })
        }
        if (
          incomingPhone &&
          prev.phone &&
          prev.phone.trim() &&
          prev.phone.trim() !== incomingPhone
        ) {
          conflicts.push({
            field: 'phone',
            label: 'Telefone',
            from: prev.phone.trim(),
            to: incomingPhone,
          })
        }
        if (
          incomingEmail &&
          prev.email &&
          prev.email.trim() &&
          prev.email.trim() !== incomingEmail
        ) {
          conflicts.push({
            field: 'email',
            label: 'E-mail',
            from: prev.email.trim(),
            to: incomingEmail,
          })
        }
        setPendingCnpjConflicts(conflicts)

        return {
          ...prev,
          // Campos não preenchidos (ou vazios) são preenchidos direto;
          // campos já digitados NÃO são sobrescritos aqui — cabe ao usuário
          // aceitar ou recusar no aviso exibido no form.
          name: !prev.name || !prev.name.trim() ? incomingName || prev.name : prev.name,
          phone: !prev.phone || !prev.phone.trim() ? incomingPhone || prev.phone : prev.phone,
          email: !prev.email || !prev.email.trim() ? incomingEmail || prev.email : prev.email,
          classification: suggestedClassification || prev.classification,
          description: fullDesc,
          address_street: newStreet,
          address_number: newNumber,
          address_neighborhood: newNeigh,
          address_city: newCity,
          address_uf: newUf,
          address_zip: newZip,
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

  // P11.5b: aplica os dados da Receita por cima do que o usuário digitou,
  // somente quando ele confirma explicitamente no aviso do form.
  const applyCnpjConflicts = () => {
    setForm((prev) => {
      const next = { ...prev }
      for (const c of pendingCnpjConflicts) {
        next[c.field] = c.to
      }
      return next
    })
    setPendingCnpjConflicts([])
    toast.success('Dados da Receita aplicados.')
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (form.role === 'client' && form.contract_value && Number(form.contract_value) < 0) {
        toast.error('O valor do contrato não pode ser negativo.')
        return
      }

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

      // Validação do CPF do representante (se informado)
      const cleanRepCpf = cleanDocument(form.representative_cpf)
      if (form.has_representative && cleanRepCpf) {
        const repVal = validateTaxId(cleanRepCpf)
        if (!repVal.valid || repVal.type !== 'CPF') {
          toast.error(repVal.message || 'CPF do representante inválido.')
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
        // Endereço da empresa
        address_street: form.address_street || '',
        address_number: form.address_number || '',
        address_complement: form.address_complement || '',
        address_neighborhood: form.address_neighborhood || '',
        address_city: form.address_city || '',
        address_uf: form.address_uf || '',
        address_zip: form.address_zip || '',
        // Representante
        has_representative: form.has_representative,
        representative_name: form.has_representative ? form.representative_name : '',
        representative_cpf: form.has_representative ? cleanRepCpf : '',
        representative_position: form.has_representative ? form.representative_position : '',
        representative_same_address: form.has_representative
          ? form.representative_same_address
          : true,
        representative_address_street:
          form.has_representative && !form.representative_same_address
            ? form.representative_address_street
            : '',
        representative_address_number:
          form.has_representative && !form.representative_same_address
            ? form.representative_address_number
            : '',
        representative_address_complement:
          form.has_representative && !form.representative_same_address
            ? form.representative_address_complement
            : '',
        representative_address_neighborhood:
          form.has_representative && !form.representative_same_address
            ? form.representative_address_neighborhood
            : '',
        representative_address_city:
          form.has_representative && !form.representative_same_address
            ? form.representative_address_city
            : '',
        representative_address_uf:
          form.has_representative && !form.representative_same_address
            ? form.representative_address_uf
            : '',
        representative_address_zip:
          form.has_representative && !form.representative_same_address
            ? form.representative_address_zip
            : '',
      }
      if (isEdit) {
        // Só envia e-mail se o usuário realmente alterou o valor original.
        if (form.email && form.email !== (user?.email || '')) {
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

        if (form.role === 'client' && form.contract_value && Number(form.contract_value) > 0) {
          if (autoTask) {
            try {
              const now = new Date()
              const dueDay = Number(form.contract_billing_day) || 5
              // Se o dia já passou neste mês, joga para o próximo mês para não nascer vencida
              let dueYear = now.getFullYear()
              let dueMonth = now.getMonth()
              if (now.getDate() > dueDay) {
                dueMonth += 1
              }
              const targetDate = new Date(dueYear, dueMonth, dueDay)
              await api.createTask({
                title: `Faturamento — ${form.name}`,
                assignee_id: currentUserId,
                status: 'pendente',
                recurrence: 'mensal',
                due_date: targetDate.toISOString().slice(0, 10),
              })
            } catch {
              /* intentionally ignored */
            }
          }
          // E2: Não criar "receita fixa" no onboarding. A receita só nasce da baixa da fatura
          // para evitar contagem dupla confirmada na avaliação.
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
                name="vila-user-email"
                autoComplete="off"
                value={form.email}
                onChange={(e) => {
                  emailTouched.current = true
                  setForm({ ...form, email: e.target.value })
                }}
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
              name="vila-user-pass"
              autoComplete="new-password"
              value={form.pass}
              onChange={(e) => {
                passTouched.current = true
                setForm({ ...form, pass: e.target.value })
              }}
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
                {pendingCnpjConflicts.length > 0 && (
                  <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs">
                    <p className="font-semibold text-amber-800 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      A Receita retornou dados diferentes dos já digitados. Aplicar?
                    </p>
                    <ul className="mt-1.5 space-y-0.5 text-amber-700 list-disc list-inside">
                      {pendingCnpjConflicts.map((c, i) => (
                        <li key={i} className="break-all">
                          {c.label}: "{c.from}" → "{c.to}"
                        </li>
                      ))}
                    </ul>
                    <div className="flex gap-2 mt-2">
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 text-[11px] bg-amber-600 hover:bg-amber-700 text-white"
                        onClick={() => applyCnpjConflicts()}
                      >
                        Sim, aplicar dados da Receita
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() => setPendingCnpjConflicts([])}
                      >
                        Manter o que digitei
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Valor do Contrato (R$)</Label>
                  <Input
                    type="number"
                    min="0"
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

              {/* SEÇÃO ENDEREÇO DA EMPRESA / CLIENTE */}
              <div className="rounded-lg border border-slate-200 p-3.5 bg-slate-50/70 space-y-3">
                <div className="flex items-center gap-2">
                  <Building className="w-4 h-4 text-blue-800" />
                  <span className="text-xs font-bold text-slate-800">
                    Endereço da Empresa / Sede do Cliente
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="col-span-2">
                    <Label className="text-[11px] text-slate-600">Logradouro (Rua / Av.)</Label>
                    <Input
                      value={form.address_street}
                      placeholder="Ex: Av. Afonso Pena"
                      className="text-xs bg-white h-8"
                      onChange={(e) => setForm({ ...form, address_street: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-slate-600">Número</Label>
                    <Input
                      value={form.address_number}
                      placeholder="Ex: 1200"
                      className="text-xs bg-white h-8"
                      onChange={(e) => setForm({ ...form, address_number: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <Label className="text-[11px] text-slate-600">Complemento / Sala</Label>
                    <Input
                      value={form.address_complement}
                      placeholder="Ex: Sala 402, Bloco B"
                      className="text-xs bg-white h-8"
                      onChange={(e) => setForm({ ...form, address_complement: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-slate-600">Bairro</Label>
                    <Input
                      value={form.address_neighborhood}
                      placeholder="Ex: Centro"
                      className="text-xs bg-white h-8"
                      onChange={(e) => setForm({ ...form, address_neighborhood: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <Label className="text-[11px] text-slate-600">Cidade</Label>
                    <Input
                      value={form.address_city}
                      placeholder="Ex: Campo Grande"
                      className="text-xs bg-white h-8"
                      onChange={(e) => setForm({ ...form, address_city: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-slate-600">UF (Estado)</Label>
                    <Input
                      value={form.address_uf}
                      placeholder="MS"
                      maxLength={2}
                      className="text-xs bg-white h-8 uppercase"
                      onChange={(e) =>
                        setForm({ ...form, address_uf: e.target.value.toUpperCase() })
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-slate-600">CEP</Label>
                    <Input
                      value={form.address_zip}
                      placeholder="79000-000"
                      className="text-xs bg-white h-8"
                      onChange={(e) => setForm({ ...form, address_zip: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* SEÇÃO REPRESENTANTE DA EMPRESA (OPCIONAL) */}
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="has-representative"
                      checked={form.has_representative}
                      onCheckedChange={(v) => {
                        const checked = v === true
                        setForm((prev) => ({
                          ...prev,
                          has_representative: checked,
                        }))
                        if (checked) setRepresentativeOpen(true)
                      }}
                    />
                    <Label
                      htmlFor="has-representative"
                      className="text-xs font-bold text-indigo-950 cursor-pointer flex items-center gap-1.5"
                    >
                      <UserCheck className="w-4 h-4 text-indigo-600" />
                      Possui Representante Legal da Empresa (Opcional)
                    </Label>
                  </div>
                  {form.has_representative && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setRepresentativeOpen((prev) => !prev)}
                      className="h-6 px-1.5 text-xs text-indigo-700 hover:text-indigo-900"
                    >
                      {representativeOpen ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5 mr-1" /> Ocultar
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5 mr-1" /> Expandir
                        </>
                      )}
                    </Button>
                  )}
                </div>

                <p className="text-[11px] text-indigo-900/80 leading-relaxed">
                  Informe caso os contratos e procurações devam constar a qualificação de um sócio,
                  administrador ou procurador legal da empresa.
                </p>

                {form.has_representative && representativeOpen && (
                  <div className="pt-2 border-t border-indigo-200/70 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="md:col-span-2 space-y-1">
                        <Label className="text-xs font-semibold text-slate-700">
                          Nome Completo do Representante
                        </Label>
                        <Input
                          value={form.representative_name}
                          placeholder="Ex: João da Silva Souza"
                          className="text-xs bg-white"
                          onChange={(e) =>
                            setForm({ ...form, representative_name: e.target.value })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-semibold text-slate-700">
                          Cargo / Qualificação
                        </Label>
                        <Input
                          value={form.representative_position}
                          placeholder="Ex: Sócio-Administrador, Procurador"
                          className="text-xs bg-white"
                          onChange={(e) =>
                            setForm({ ...form, representative_position: e.target.value })
                          }
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-semibold text-slate-700">
                          CPF do Representante
                        </Label>
                        <div className="relative">
                          <Input
                            value={form.representative_cpf}
                            placeholder="000.000.000-00"
                            maxLength={14}
                            className={`text-xs bg-white ${
                              repCpfValidation.valid === false
                                ? 'border-red-500 focus-visible:ring-red-500'
                                : repCpfValidation.valid === true
                                  ? 'border-emerald-500 focus-visible:ring-emerald-500'
                                  : ''
                            }`}
                            onChange={(e) => handleRepresentativeCpfChange(e.target.value)}
                          />
                          {repCpfValidation.valid === true && (
                            <CheckCircle className="w-3.5 h-3.5 text-emerald-600 absolute right-2.5 top-1/2 -translate-y-1/2" />
                          )}
                          {repCpfValidation.valid === false && (
                            <AlertTriangle className="w-3.5 h-3.5 text-red-500 absolute right-2.5 top-1/2 -translate-y-1/2" />
                          )}
                        </div>
                        {repCpfValidation.message && (
                          <p className="text-[10px] text-red-600 font-medium mt-0.5">
                            {repCpfValidation.message}
                          </p>
                        )}
                        <p className="text-[10px] text-slate-500">
                          Apenas o CPF pessoal do representante (não misturar com o CNPJ da
                          empresa).
                        </p>
                      </div>

                      <div className="flex flex-col justify-center space-y-1 p-2.5 rounded-md bg-white border border-indigo-100">
                        <div className="flex items-center space-x-2">
                          <Checkbox
                            id="rep-same-address"
                            checked={form.representative_same_address}
                            onCheckedChange={(v) => {
                              const isSame = v === true
                              setForm((prev) => ({
                                ...prev,
                                representative_same_address: isSame,
                              }))
                            }}
                          />
                          <Label
                            htmlFor="rep-same-address"
                            className="text-xs text-slate-800 cursor-pointer font-medium"
                          >
                            Mesmo endereço da empresa
                          </Label>
                        </div>
                        <p className="text-[10px] text-slate-500">
                          {form.representative_same_address
                            ? 'O endereço residencial do representante será considerado o mesmo endereço comercial da empresa.'
                            : 'Informe o endereço próprio residencial do representante abaixo.'}
                        </p>
                      </div>
                    </div>

                    {/* Endereço próprio do representante (quando não for o mesmo da empresa) */}
                    {!form.representative_same_address && (
                      <div className="rounded-md border border-indigo-200/80 p-3 bg-white space-y-2.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                          <MapPin className="w-3.5 h-3.5 text-indigo-600" />
                          Endereço Próprio do Representante
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div className="col-span-2">
                            <Label className="text-[10px] text-slate-500">Logradouro</Label>
                            <Input
                              value={form.representative_address_street}
                              placeholder="Rua / Avenida"
                              className="text-xs h-7"
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  representative_address_street: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div>
                            <Label className="text-[10px] text-slate-500">Número</Label>
                            <Input
                              value={form.representative_address_number}
                              placeholder="Nº"
                              className="text-xs h-7"
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  representative_address_number: e.target.value,
                                })
                              }
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <Label className="text-[10px] text-slate-500">Complemento</Label>
                            <Input
                              value={form.representative_address_complement}
                              placeholder="Apto, Casa"
                              className="text-xs h-7"
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  representative_address_complement: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div>
                            <Label className="text-[10px] text-slate-500">Bairro</Label>
                            <Input
                              value={form.representative_address_neighborhood}
                              placeholder="Bairro"
                              className="text-xs h-7"
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  representative_address_neighborhood: e.target.value,
                                })
                              }
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <Label className="text-[10px] text-slate-500">Cidade</Label>
                            <Input
                              value={form.representative_address_city}
                              placeholder="Cidade"
                              className="text-xs h-7"
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  representative_address_city: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div>
                            <Label className="text-[10px] text-slate-500">UF</Label>
                            <Input
                              value={form.representative_address_uf}
                              placeholder="UF"
                              maxLength={2}
                              className="text-xs h-7 uppercase"
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  representative_address_uf: e.target.value.toUpperCase(),
                                })
                              }
                            />
                          </div>
                          <div>
                            <Label className="text-[10px] text-slate-500">CEP</Label>
                            <Input
                              value={form.representative_address_zip}
                              placeholder="00000-000"
                              className="text-xs h-7"
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  representative_address_zip: e.target.value,
                                })
                              }
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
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
              {!isEdit && form.contract_value && Number(form.contract_value) > 0 && (
                <div className="space-y-2 rounded-lg border border-slate-200 p-3 bg-slate-50">
                  <p className="text-sm font-medium text-slate-700">Automação de Onboarding</p>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="auto-task"
                      checked={autoTask}
                      onCheckedChange={(v) => setAutoTask(v === true)}
                    />
                    <Label htmlFor="auto-task" className="text-sm cursor-pointer">
                      Criar tarefa mensal recorrente (com vencimento futuro)
                    </Label>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    A receita só é lançada no fluxo de caixa mediante emissão e baixa de faturas.
                  </p>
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
