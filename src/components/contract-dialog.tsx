import { useEffect, useState, useCallback, useRef } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  getContractByClient,
  createContract,
  updateContract,
  type Contract,
  type BillingPeriod,
} from '@/services/contracts'
import {
  getAllContractTemplates,
  renderContractTemplate,
  detectUnfilledPlaceholders,
  createContractTemplate,
  updateContractTemplate,
  type ContractTemplateItem,
} from '@/services/contract-templates'
import { getServices, type ServiceItem } from '@/services/services'
import {
  getContractServices,
  createContractService,
  deleteContractService,
  type ContractServiceItem,
} from '@/services/contract-services'
import {
  getOfficeSettings,
  type OfficeSettings,
  DEFAULT_OFFICE_SETTINGS,
} from '@/services/office-settings'
import {
  printContractDocument,
  downloadContractDocument,
  markdownToContractHtml,
  type ContractDocumentData,
  type ContractorInfo,
} from '@/lib/contract-document'
import { getContractFinalValue } from '@/lib/contract-value'
import { formatBRDate } from '@/lib/date-utils'
import { useRealtime } from '@/hooks/use-realtime'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import {
  FileText,
  Plus,
  Pencil,
  Globe,
  Printer,
  Download,
  FileCheck,
  FileCode,
  Sparkles,
  Eye,
  CheckCircle2,
  Trash2,
  Loader2,
  Layers,
  AlertTriangle,
} from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  client: any
}

export function ContractDialog({ open, onOpenChange, client }: Props) {
  const { canEditFinancial, canWrite, user: currentUser } = useAuth()
  const [contracts, setContracts] = useState<Contract[]>([])
  const [templates, setTemplates] = useState<ContractTemplateItem[]>([])
  const [servicesCatalog, setServicesCatalog] = useState<ServiceItem[]>([])
  const [officeSettings, setOfficeSettings] = useState<OfficeSettings | null>(null)
  const [loading, setLoading] = useState(false)

  // Sub-dialogs / form modes
  const [mode, setMode] = useState<'list' | 'from_template' | 'edit_contract'>('list')
  const [editContract, setEditContract] = useState<Contract | null>(null)

  // From template generation state
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('')
  const [genTitle, setGenTitle] = useState('Contrato de Prestação de Serviços Contábeis')
  const [genValue, setGenValue] = useState<number>(0)
  const [genPeriod, setGenPeriod] = useState<BillingPeriod>('mensal')
  const [genLateFeePercent, setGenLateFeePercent] = useState<number>(10)
  const [genStartDate, setGenStartDate] = useState(new Date().toISOString().slice(0, 10))
  const [genEndDate, setGenEndDate] = useState('')
  const [selectedServiceId, setSelectedServiceId] = useState<string>('')
  const [renderedMinuta, setRenderedMinuta] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  // P10 fechamento: variáveis {{...}} que sobraram sem preencher na minuta gerada
  const [unfilledVars, setUnfilledVars] = useState<string[]>([])
  // Bloqueio suave: após o usuário insistir, o aviso deixa de barrar o submit
  const [overrideUnfilled, setOverrideUnfilled] = useState(false)

  // Variáveis personalizadas e do representante para preenchimento dinâmico
  const [customVariableValues, setCustomVariableValues] = useState<Record<string, string>>({})
  const [repForm, setRepForm] = useState({
    name: '',
    cpf: '',
    position: '',
    address: '',
  })

  // Manual contract form state (editing existing contract)
  const [form, setForm] = useState({
    title: '',
    start_date: '',
    end_date: '',
    value: 0,
    billing_period: 'mensal' as BillingPeriod,
    status: 'rascunho',
    clauses: '',
    late_fee_percent: 10,
  })
  const [editingContractServices, setEditingContractServices] = useState<ContractServiceItem[]>([])
  const [savingEdit, setSavingEdit] = useState(false)

  // Printable document preview state
  const [previewDocData, setPreviewDocData] = useState<ContractDocumentData | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const loadData = useCallback(async () => {
    if (!client?.id) return
    try {
      setLoading(true)
      const [clientContracts, tpls, services, office] = await Promise.all([
        getContractByClient(client.id),
        getAllContractTemplates(false),
        getServices(),
        getOfficeSettings(),
      ])
      setContracts(clientContracts)
      setTemplates(tpls)
      setServicesCatalog(services)
      setOfficeSettings(office)
    } catch (err) {
      console.error('Erro ao carregar dados do diálogo de contrato:', err)
    } finally {
      setLoading(false)
    }
  }, [client?.id])

  useEffect(() => {
    if (open) {
      loadData()
      setMode('list')
      setEditContract(null)
    }
  }, [loadData, open])

  useRealtime('contracts', loadData)

  // Start "Gerar a partir de modelo"
  const startFromTemplate = () => {
    const defaultTpl = templates[0]
    const initialTplId = defaultTpl?.id || ''
    setSelectedTemplateId(initialTplId)
    setGenTitle(defaultTpl?.title || 'Contrato de Prestação de Serviços')
    const initialVal = client?.contract_value || defaultTpl?.default_value || 0
    setGenValue(initialVal)
    setGenPeriod(
      (client?.billing_period as BillingPeriod) ||
        (defaultTpl?.periodicity as BillingPeriod) ||
        'mensal',
    )
    setGenStartDate(new Date().toISOString().slice(0, 10))
    setGenEndDate('')
    setSelectedServiceId(servicesCatalog[0]?.id || '')

    // Inicializa valores do representante a partir do cliente ou em branco
    const clientAddressParts = [
      client?.address_street,
      client?.address_number ? `nº ${client.address_number}` : '',
      client?.address_complement,
      client?.address_neighborhood,
      client?.address_city && client?.address_uf
        ? `${client.address_city}/${client.address_uf}`
        : client?.address_city || client?.address_uf,
      client?.address_zip ? `CEP: ${client.address_zip}` : '',
    ].filter(Boolean)
    const clientAddrStr = clientAddressParts.join(', ') || client?.description || ''

    let initialRepAddr = ''
    if (client?.has_representative) {
      if (client.representative_same_address !== false) {
        initialRepAddr = clientAddrStr
      } else {
        const repParts = [
          client.representative_address_street,
          client.representative_address_number ? `nº ${client.representative_address_number}` : '',
          client.representative_address_complement,
          client.representative_address_neighborhood,
          client.representative_address_city && client.representative_address_uf
            ? `${client.representative_address_city}/${client.representative_address_uf}`
            : client.representative_address_city || client.representative_address_uf,
          client.representative_address_zip ? `CEP: ${client.representative_address_zip}` : '',
        ].filter(Boolean)
        initialRepAddr = repParts.join(', ') || clientAddrStr
      }
    }

    const currentRepForm = {
      name: client?.representative_name || '',
      cpf: client?.representative_cpf || '',
      position: client?.representative_position || '',
      address: initialRepAddr,
    }
    setRepForm(currentRepForm)

    // Inicializa valores padrão das variáveis personalizadas cadastradas no escritório
    const initialCustom: Record<string, string> = {}
    if (Array.isArray(officeSettings?.contract_variables)) {
      for (const cv of officeSettings.contract_variables) {
        if (cv.name) {
          initialCustom[cv.name] = cv.default_value || ''
        }
      }
    }
    setCustomVariableValues(initialCustom)

    // Render initial preview
    if (defaultTpl?.extracted_content) {
      const rendered = renderContractTemplate(defaultTpl.extracted_content, {
        client: {
          ...client,
          has_representative: Boolean(currentRepForm.name || client?.has_representative),
          representative_name: currentRepForm.name,
          representative_cpf: currentRepForm.cpf,
          representative_position: currentRepForm.position,
        },
        contract: {
          value: initialVal,
          billing_period: client?.billing_period || defaultTpl?.periodicity || 'mensal',
          late_fee_percent: 10,
          start_date: new Date().toISOString().slice(0, 10),
          end_date: '',
        },
        office: officeSettings || DEFAULT_OFFICE_SETTINGS,
        customVariables: {
          ...initialCustom,
          ...(currentRepForm.address
            ? {
                representante_endereco: currentRepForm.address,
                representante_endereco_completo: currentRepForm.address,
              }
            : {}),
        },
      })
      setRenderedMinuta(rendered)
    } else {
      setRenderedMinuta('')
    }

    setMode('from_template')
  }

  // When template selection changes
  const handleTemplateSelectionChange = (tplId: string) => {
    setSelectedTemplateId(tplId)
    const tpl = templates.find((t) => t.id === tplId)
    if (tpl) {
      setGenTitle(tpl.title || 'Contrato de Prestação de Serviços')
      if (tpl.default_value && !client?.contract_value) {
        setGenValue(tpl.default_value)
      }
      if (tpl.periodicity) {
        setGenPeriod(tpl.periodicity as BillingPeriod)
      }
      if (tpl.extracted_content) {
        const rendered = renderContractTemplate(tpl.extracted_content, {
          client: {
            ...client,
            has_representative: Boolean(repForm.name || client?.has_representative),
            representative_name: repForm.name,
            representative_cpf: repForm.cpf,
            representative_position: repForm.position,
          },
          contract: {
            value: genValue || tpl.default_value || 0,
            billing_period: genPeriod || tpl.periodicity || 'mensal',
            late_fee_percent: genLateFeePercent,
            start_date: genStartDate,
            end_date: genEndDate,
          },
          office: officeSettings || DEFAULT_OFFICE_SETTINGS,
          customVariables: {
            ...customVariableValues,
            ...(repForm.address
              ? {
                  representante_endereco: repForm.address,
                  representante_endereco_completo: repForm.address,
                }
              : {}),
          },
        })
        setRenderedMinuta(rendered)
      }
    }
  }

  // Re-render minuta when inputs change
  const recomputeRenderedMinuta = (
    newVal = genValue,
    newPeriod = genPeriod,
    newStart = genStartDate,
    newEnd = genEndDate,
    newLateFee = genLateFeePercent,
    customVars = customVariableValues,
    currentRep = repForm,
  ) => {
    const tpl = templates.find((t) => t.id === selectedTemplateId)
    if (!tpl || !tpl.extracted_content) return
    const rendered = renderContractTemplate(tpl.extracted_content, {
      client: {
        ...client,
        has_representative: Boolean(currentRep.name || client?.has_representative),
        representative_name: currentRep.name,
        representative_cpf: currentRep.cpf,
        representative_position: currentRep.position,
      },
      contract: {
        value: newVal,
        billing_period: newPeriod,
        late_fee_percent: newLateFee,
        start_date: newStart,
        end_date: newEnd,
      },
      office: officeSettings || DEFAULT_OFFICE_SETTINGS,
      customVariables: {
        ...customVars,
        ...(currentRep.address
          ? {
              representante_endereco: currentRep.address,
              representante_endereco_completo: currentRep.address,
            }
          : {}),
      },
    })
    setRenderedMinuta(rendered)
    setUnfilledVars(detectUnfilledPlaceholders(rendered))
    setOverrideUnfilled(false)
  }

  // Create contract from template
  const handleGenerateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsedGenVal = Number(genValue)
    if (isNaN(parsedGenVal) || parsedGenVal < 0) {
      toast.error('O valor não pode ser negativo.')
      return
    }
    // P11.5a: data de término não pode ser anterior à data de início
    if (genStartDate && genEndDate && genEndDate < genStartDate) {
      toast.error('A data de término não pode ser anterior à data de início do contrato.')
      return
    }
    if (!selectedServiceId && servicesCatalog.length > 0) {
      toast.error('Selecione ao menos um serviço para vincular ao contrato')
      return
    }

    // Regra N2: Bloquear geração quando a minuta exigir representante legal e o dado faltar
    const selectedTpl = templates.find((t) => t.id === selectedTemplateId)
    const tplContent = selectedTpl?.extracted_content || ''
    const templateRequiresRep =
      tplContent.includes('{{representante_') ||
      tplContent.includes('Representante Legal') ||
      tplContent.includes('representad')
    const cleanTax = (client?.tax_id || '').replace(/\D/g, '')
    const isPJ = cleanTax.length === 14
    const hasRepData = Boolean(
      (repForm.name && repForm.name.trim()) ||
      (repForm.cpf && repForm.cpf.replace(/\D/g, '').length > 0) ||
      client?.has_representative ||
      client?.representative_name ||
      client?.representative_cpf,
    )

    if (isPJ && templateRequiresRep && !hasRepData) {
      toast.error(
        'Bloqueio de segurança: Este modelo de contrato exige representante legal para Pessoa Jurídica. Cadastre os dados do representante no formulário ou no cadastro do cliente antes de gerar.',
      )
      return
    }

    // P10 fechamento: bloqueio SUAVE de minuta com {{variáveis}} não preenchidas.
    // Na 1ª tentativa o aviso aparece e o salvamento é interrompido; se o
    // usuário insistir (clicar novamente), o fluxo prossegue com a minuta
    // incompleta — o problema é sinalizado, não escondido.
    const pendingVars = detectUnfilledPlaceholders(renderedMinuta)
    if (pendingVars.length > 0 && !overrideUnfilled) {
      setUnfilledVars(pendingVars)
      toast.error(
        `Minuta com ${pendingVars.length} variável(is) sem preencher: ${pendingVars
          .map((v) => `{{${v}}}`)
          .join(
            ', ',
          )}. Preencha os campos acima ou clique em "Gerar e Vincular" novamente para prosseguir assim mesmo.`,
      )
      return
    }

    try {
      setIsGenerating(true)
      const serviceObj = servicesCatalog.find((s) => s.id === selectedServiceId)

      // 1. Criar contrato
      const newContract = await createContract({
        title: genTitle || 'Contrato de Prestação de Serviços',
        client_id: client.id,
        monthly_fee: Number(genValue) || 0,
        billing_period: genPeriod,
        value: Number(genValue) || 0,
        late_fee_percent: Number(genLateFeePercent) >= 0 ? Number(genLateFeePercent) : 10,
        status: 'ativo',
        start_date: genStartDate,
        end_date: genEndDate || undefined,
        is_global: false,
        contractor_type: 'office',
      })

      // 2. Vincular serviço selecionado (obrigatório para contrato ativo)
      if (serviceObj) {
        await createContractService({
          contract_id: newContract.id,
          service_id: serviceObj.id,
          custom_name: serviceObj.name,
          custom_price: Number(genValue) || serviceObj.default_price || 0,
        })
      }

      // 3. Vincular minuta personalizada gerada
      if (renderedMinuta) {
        await createContractTemplate({
          contract_id: newContract.id,
          extracted_content: renderedMinuta,
          title: genTitle,
          is_active: true,
        })
      }

      toast.success('Contrato gerado e vinculado ao cliente com sucesso!')
      setMode('list')
      loadData()
    } catch (err) {
      toast.error('Erro ao gerar contrato: ' + getErrorMessage(err))
    } finally {
      setIsGenerating(false)
    }
  }

  // Open existing contract for edit
  const openEdit = async (c: Contract) => {
    setEditContract(c)
    setForm({
      title: c.title || 'Contrato de Prestação de Serviços',
      start_date: c.start_date ? c.start_date.slice(0, 10) : '',
      end_date: c.end_date ? c.end_date.slice(0, 10) : '',
      value: getContractFinalValue(c),
      billing_period: (c.billing_period as BillingPeriod) || 'mensal',
      status: c.status || 'ativo',
      clauses: c.clauses || '',
      late_fee_percent: c.late_fee_percent ?? 10,
    })

    try {
      const cServices = await getContractServices(c.id)
      setEditingContractServices(cServices)
    } catch {
      setEditingContractServices([])
    }

    setMode('edit_contract')
  }

  // Save manual edit
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editContract) return
    const parsedEditVal = Number(form.value)
    if (isNaN(parsedEditVal) || parsedEditVal < 0) {
      toast.error('O valor não pode ser negativo.')
      return
    }
    // P11.5a: data de término não pode ser anterior à data de início
    if (form.start_date && form.end_date && form.end_date < form.start_date) {
      toast.error('A data de término não pode ser anterior à data de início do contrato.')
      return
    }

    if (form.status === 'ativo' && editingContractServices.length === 0) {
      toast.error('Contrato não pode ser ativado sem ao menos um serviço vinculado.')
      return
    }

    try {
      setSavingEdit(true)
      await updateContract(editContract.id, {
        title: form.title,
        client_id: client.id,
        start_date: form.start_date || undefined,
        end_date: form.end_date || undefined,
        value: Number(form.value) || 0,
        monthly_fee: Number(form.value) || 0,
        billing_period: form.billing_period,
        status: form.status as any,
        clauses: form.clauses,
        late_fee_percent: Number(form.late_fee_percent) >= 0 ? Number(form.late_fee_percent) : 10,
      })
      toast.success('Contrato atualizado com sucesso!')
      setMode('list')
      loadData()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setSavingEdit(false)
    }
  }

  // Build document data for Print/PDF
  const buildContractDocData = (c: Contract): ContractDocumentData => {
    const contractor: ContractorInfo = {
      name: officeSettings?.office_name || DEFAULT_OFFICE_SETTINGS.office_name,
      docType: officeSettings?.doc_type || 'CNPJ',
      taxId: officeSettings?.tax_id || '',
      email: officeSettings?.email,
      phone: officeSettings?.phone,
      address: officeSettings?.address,
      cityState: officeSettings?.city_state,
      representativeName: officeSettings?.representative_name,
      representativeRole: officeSettings?.representative_role,
    }

    const val = getContractFinalValue(c)

    return {
      title: c.title || 'Contrato de Prestação de Serviços',
      clientName: client?.name || 'Cliente',
      clientTaxId: client?.tax_id || '',
      clientEmail: client?.email || '',
      monthlyFee: val,
      billingPeriod: (c.billing_period as any) || 'mensal',
      status: c.status || 'rascunho',
      startDate: c.start_date,
      endDate: c.end_date,
      clauses: c.clauses,
      services: [],
      servicesTotal: 0,
      grandTotal: val,
      templateContent: renderedMinuta || c.clauses,
      contractor,
    }
  }

  const handlePrintContract = (c: Contract) => {
    const docData = buildContractDocData(c)
    printContractDocument(docData)
    toast.success('Abrindo visualização de impressão timbrada...')
  }

  const handleDownloadDoc = (c: Contract) => {
    const docData = buildContractDocData(c)
    downloadContractDocument(docData)
    toast.success('Download do documento iniciado!')
  }

  const handlePreviewContract = (c: Contract) => {
    const docData = buildContractDocData(c)
    setPreviewDocData(docData)
    setPreviewOpen(true)
  }

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900 font-bold">
            <FileText className="w-5 h-5 text-teal-600" />
            Contratos — {client?.name || 'Cliente'}
          </DialogTitle>
          <DialogDescription>
            {mode === 'list' &&
              'Visualize, imprima ou crie novos contratos e vincule minutas a partir de modelos pré-configurados.'}
            {mode === 'from_template' &&
              'Selecione um modelo institucional. O sistema preencherá as cláusulas automaticamente com os dados do cliente.'}
            {mode === 'edit_contract' && 'Edição de cláusulas, valores e vigência do contrato.'}
          </DialogDescription>
        </DialogHeader>

        {/* MODE: LIST */}
        {mode === 'list' && (
          <div className="space-y-4">
            {contracts.length === 0 && !loading && (
              <div className="text-center py-8 bg-slate-50 border border-dashed border-slate-200 rounded-xl space-y-3">
                <FileCode className="w-10 h-10 text-slate-400 mx-auto" />
                <div>
                  <p className="text-sm font-semibold text-slate-700">Nenhum contrato vinculado</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Este cliente ainda não possui nenhum contrato registrado.
                  </p>
                </div>
                {canWrite && (
                  <Button
                    onClick={startFromTemplate}
                    className="bg-teal-600 hover:bg-teal-700 text-white text-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                    Gerar Contrato a Partir de Modelo
                  </Button>
                )}
              </div>
            )}

            {contracts.length > 0 && (
              <div className="space-y-3">
                {contracts.map((c) => (
                  <div
                    key={c.id}
                    className="border border-slate-200 rounded-xl p-4 bg-white shadow-xs hover:border-teal-200 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          {c.title || 'Contrato de Prestação de Serviços'}
                        </span>
                        <Badge
                          className={
                            c.status === 'ativo'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : c.status === 'suspenso'
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                : 'bg-slate-100 text-slate-700 border-slate-300'
                          }
                        >
                          {c.status}
                        </Badge>
                        {c.parent_contract_id && (
                          <Badge variant="outline" className="text-blue-700 text-[10px]">
                            <Globe className="w-2.5 h-2.5 mr-1" /> Grupo
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span>
                          Valor:{' '}
                          <strong className="text-teal-700 font-bold">
                            {fmt(getContractFinalValue(c))}
                          </strong>{' '}
                          / {c.billing_period || 'mensal'}
                        </span>
                        <span>
                          Início:{' '}
                          <strong>{c.start_date ? formatBRDate(String(c.start_date)) : '-'}</strong>
                        </span>
                        <span>
                          Término:{' '}
                          <strong>
                            {c.end_date ? formatBRDate(String(c.end_date)) : 'Indeterminado'}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 self-end sm:self-center">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePreviewContract(c)}
                        className="h-8 px-2 text-xs text-slate-600 hover:text-teal-700 hover:bg-teal-50"
                        title="Visualizar Minuta"
                      >
                        <Eye className="w-3.5 h-3.5 mr-1" />
                        Minuta
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePrintContract(c)}
                        className="h-8 px-2 text-xs text-slate-700 hover:text-blue-700 hover:bg-blue-50"
                        title="Imprimir Timbrado"
                      >
                        <Printer className="w-3.5 h-3.5 mr-1" />
                        Imprimir
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDownloadDoc(c)}
                        className="h-8 px-2 text-xs text-slate-700 hover:text-emerald-700 hover:bg-emerald-50"
                        title="Baixar Documento HTML"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </Button>
                      {canWrite && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(c)}
                          className="h-8 px-2 text-slate-500 hover:text-slate-900"
                          title="Editar Contrato"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}

                {canWrite && (
                  <div className="flex gap-2 pt-2">
                    <Button
                      onClick={startFromTemplate}
                      className="flex-1 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                    >
                      <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                      Novo Contrato a Partir de Modelo
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* MODE: GENERATE FROM TEMPLATE */}
        {mode === 'from_template' && (
          <form onSubmit={handleGenerateSubmit} className="space-y-4 py-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Modelo de Contrato Institucional *
                </Label>
                <Select value={selectedTemplateId} onValueChange={handleTemplateSelectionChange}>
                  <SelectTrigger className="text-xs">
                    <SelectValue placeholder="Selecione um modelo..." />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.map((tpl) => (
                      <SelectItem key={tpl.id} value={tpl.id}>
                        {tpl.title || 'Modelo sem título'} ({tpl.periodicity || 'mensal'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-slate-500">
                  O texto base será carregado com as variáveis do cliente já substituídas.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Serviço Vinculado Inicial (Obrigatório para ativação) *
                </Label>
                <Select value={selectedServiceId} onValueChange={setSelectedServiceId}>
                  <SelectTrigger className="text-xs">
                    <SelectValue placeholder="Selecione o serviço..." />
                  </SelectTrigger>
                  <SelectContent>
                    {servicesCatalog.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name} (Padrão: {fmt(s.default_price || 0)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-slate-500">
                  Regra do sistema: contratos ativos necessitam de ao menos um serviço no catálogo.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">Título do Contrato</Label>
              <Input
                required
                value={genTitle}
                onChange={(e) => setGenTitle(e.target.value)}
                placeholder="Ex: Contrato de Prestação de Serviços Contábeis"
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Valor Acordado (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={!canEditFinancial}
                  value={genValue || ''}
                  onChange={(e) => {
                    const val = Number(e.target.value)
                    setGenValue(val)
                    recomputeRenderedMinuta(
                      val,
                      genPeriod,
                      genStartDate,
                      genEndDate,
                      genLateFeePercent,
                    )
                  }}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Multa por Atraso (%)</Label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={genLateFeePercent ?? 10}
                  onChange={(e) => {
                    const val = Number(e.target.value)
                    setGenLateFeePercent(val)
                    recomputeRenderedMinuta(genValue, genPeriod, genStartDate, genEndDate, val)
                  }}
                  className="text-xs"
                  placeholder="10"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Periodicidade</Label>
                <Select
                  value={genPeriod}
                  onValueChange={(p: BillingPeriod) => {
                    setGenPeriod(p)
                    recomputeRenderedMinuta(
                      genValue,
                      p,
                      genStartDate,
                      genEndDate,
                      genLateFeePercent,
                    )
                  }}
                >
                  <SelectTrigger className="text-xs">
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
                <Label className="text-xs font-semibold text-slate-700">Data de Início</Label>
                <Input
                  type="date"
                  required
                  value={genStartDate}
                  onChange={(e) => {
                    setGenStartDate(e.target.value)
                    recomputeRenderedMinuta(
                      genValue,
                      genPeriod,
                      e.target.value,
                      genEndDate,
                      genLateFeePercent,
                    )
                  }}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Data de Término</Label>
                <Input
                  type="date"
                  value={genEndDate}
                  onChange={(e) => {
                    setGenEndDate(e.target.value)
                    recomputeRenderedMinuta(
                      genValue,
                      genPeriod,
                      genStartDate,
                      e.target.value,
                      genLateFeePercent,
                    )
                  }}
                  className="text-xs"
                />
              </div>
            </div>

            {/* Seção Representante Legal no Contrato (Preenchimento / Sobrescrita Rápida) */}
            <div className="p-3 bg-indigo-50/60 border border-indigo-200 rounded-lg space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-indigo-600" />
                  Representante da Empresa (Opcional na Minuta)
                </span>
                {!client?.has_representative && !client?.representative_name && (
                  <Badge
                    variant="outline"
                    className="text-[10px] text-amber-700 border-amber-300 bg-amber-50"
                  >
                    Cliente sem representante cadastrado
                  </Badge>
                )}
              </div>
              <p className="text-[11px] text-indigo-900/80 leading-relaxed">
                {client?.has_representative || client?.representative_name
                  ? 'Os dados do representante foram importados do cadastro do cliente. Você pode ajustá-los pontualmente para esta minuta abaixo:'
                  : 'Este cliente não possui representante salvo no cadastro. Você pode preencher manualmente aqui para esta minuta ou deixar em branco se não aplicável.'}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1 sm:col-span-1">
                  <Label className="text-[11px] font-semibold text-slate-700">
                    Nome do Representante{' '}
                    <span className="font-mono text-[9px] text-indigo-800 font-normal">
                      {'{{representante_nome}}'}
                    </span>
                  </Label>
                  <Input
                    value={repForm.name}
                    placeholder="Ex: Carlos de Souza"
                    className="text-xs bg-white h-7"
                    onChange={(e) => {
                      const updated = { ...repForm, name: e.target.value }
                      setRepForm(updated)
                      recomputeRenderedMinuta(
                        genValue,
                        genPeriod,
                        genStartDate,
                        genEndDate,
                        genLateFeePercent,
                        customVariableValues,
                        updated,
                      )
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold text-slate-700">
                    CPF{' '}
                    <span className="font-mono text-[9px] text-indigo-800 font-normal">
                      {'{{representante_cpf}}'}
                    </span>
                  </Label>
                  <Input
                    value={repForm.cpf}
                    placeholder="000.000.000-00"
                    maxLength={14}
                    className="text-xs bg-white h-7"
                    onChange={(e) => {
                      const updated = { ...repForm, cpf: e.target.value }
                      setRepForm(updated)
                      recomputeRenderedMinuta(
                        genValue,
                        genPeriod,
                        genStartDate,
                        genEndDate,
                        genLateFeePercent,
                        customVariableValues,
                        updated,
                      )
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold text-slate-700">
                    Cargo / Qualificação{' '}
                    <span className="font-mono text-[9px] text-indigo-800 font-normal">
                      {'{{representante_cargo}}'}
                    </span>
                  </Label>
                  <Input
                    value={repForm.position}
                    placeholder="Ex: Sócio-Administrador"
                    className="text-xs bg-white h-7"
                    onChange={(e) => {
                      const updated = { ...repForm, position: e.target.value }
                      setRepForm(updated)
                      recomputeRenderedMinuta(
                        genValue,
                        genPeriod,
                        genStartDate,
                        genEndDate,
                        genLateFeePercent,
                        customVariableValues,
                        updated,
                      )
                    }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-slate-700">
                  Endereço do Representante{' '}
                  <span className="font-mono text-[9px] text-indigo-800 font-normal">
                    {'{{representante_endereco}}'} / {'{{representante_endereco_completo}}'}
                  </span>
                </Label>
                <Input
                  value={repForm.address}
                  placeholder="Rua, número, complemento, bairro, cidade/UF"
                  className="text-xs bg-white h-7"
                  onChange={(e) => {
                    const updated = { ...repForm, address: e.target.value }
                    setRepForm(updated)
                    recomputeRenderedMinuta(
                      genValue,
                      genPeriod,
                      genStartDate,
                      genEndDate,
                      genLateFeePercent,
                      customVariableValues,
                      updated,
                    )
                  }}
                />
              </div>
            </div>

            {/* Variáveis Personalizadas do Modelo (se houver cadastradas) */}
            {Array.isArray(officeSettings?.contract_variables) &&
              officeSettings.contract_variables.length > 0 && (
                <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-lg space-y-2.5">
                  <span className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    Variáveis Personalizadas Deste Contrato
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {officeSettings.contract_variables.map((cv: any) => (
                      <div key={cv.name} className="space-y-1">
                        <Label className="text-[11px] font-semibold text-slate-700">
                          {cv.label || cv.name}{' '}
                          <span className="font-mono text-[10px] text-amber-800 font-normal">
                            {'{{' + cv.name + '}}'}
                          </span>
                        </Label>
                        <Input
                          value={customVariableValues[cv.name] ?? cv.default_value ?? ''}
                          onChange={(e) => {
                            const updated = {
                              ...customVariableValues,
                              [cv.name]: e.target.value,
                            }
                            setCustomVariableValues(updated)
                            recomputeRenderedMinuta(
                              genValue,
                              genPeriod,
                              genStartDate,
                              genEndDate,
                              genLateFeePercent,
                              updated,
                              repForm,
                            )
                          }}
                          placeholder={cv.description || cv.default_value || 'Preencher valor...'}
                          className="text-xs bg-white h-7"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* Preview of interpolated text */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Minuta Gerada com Dados do Cliente (Editável)
                </Label>
                <span className="text-[10px] text-slate-400 font-mono">
                  {renderedMinuta.length} caracteres
                </span>
              </div>
              <Textarea
                rows={10}
                value={renderedMinuta}
                onChange={(e) => setRenderedMinuta(e.target.value)}
                className="font-mono text-xs leading-relaxed bg-slate-50/50"
              />
              <p className="text-[11px] text-slate-500">
                Você pode revisar ou ajustar qualquer cláusula antes de confirmar o vínculo.
              </p>
              {unfilledVars.length > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <div className="space-y-1">
                    <p className="font-semibold text-amber-950">
                      {unfilledVars.length} variável(is) não preenchida(s) na minuta
                    </p>
                    <p className="leading-relaxed">
                      {unfilledVars.map((v) => `{{${v}}}`).join(', ')} — preencha o campo
                      correspondente do cliente/representante ou das variáveis personalizadas. Você
                      pode prosseguir mesmo assim (clique em "Gerar e Vincular Contrato" de novo),
                      mas o documento será salvo com o placeholder no lugar do valor.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setMode('list')}
                disabled={isGenerating}
                className="text-xs"
              >
                Voltar à Lista
              </Button>
              <Button
                type="submit"
                disabled={isGenerating}
                className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Gerando Contrato...
                  </>
                ) : (
                  <>
                    <FileCheck className="w-3.5 h-3.5 mr-1.5" />
                    Gerar e Vincular Contrato
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        )}

        {/* MODE: EDIT CONTRACT */}
        {mode === 'edit_contract' && editContract && (
          <form onSubmit={handleSaveEdit} className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">Título do Contrato</Label>
              <Input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Valor (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  disabled={!canEditFinancial}
                  value={form.value || ''}
                  onChange={(e) => setForm({ ...form, value: Number(e.target.value) })}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Multa por Atraso (%)</Label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={form.late_fee_percent ?? 10}
                  onChange={(e) => setForm({ ...form, late_fee_percent: Number(e.target.value) })}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Periodicidade</Label>
                <Select
                  value={form.billing_period}
                  onValueChange={(v: BillingPeriod) => setForm({ ...form, billing_period: v })}
                >
                  <SelectTrigger className="text-xs">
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
                <Label className="text-xs font-semibold text-slate-700">Status</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                  <SelectTrigger className="text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rascunho">Rascunho</SelectItem>
                    <SelectItem value="ativo">Ativo</SelectItem>
                    <SelectItem value="suspenso">Suspenso</SelectItem>
                    <SelectItem value="encerrado">Encerrado</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Início da Vigência</Label>
                <Input
                  type="date"
                  value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                  className="text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Cláusulas / Observações
              </Label>
              <Textarea
                rows={6}
                value={form.clauses}
                onChange={(e) => setForm({ ...form, clauses: e.target.value })}
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setMode('list')}
                disabled={savingEdit}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={savingEdit}
                className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
              >
                {savingEdit ? 'Salvando...' : 'Salvar Contrato'}
              </Button>
            </DialogFooter>
          </form>
        )}

        {/* PREVIEW MODAL */}
        <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Eye className="w-5 h-5 text-teal-600" />
                Visualização do Contrato
              </DialogTitle>
              <DialogDescription>
                {previewDocData?.title} • {previewDocData?.clientName}
              </DialogDescription>
            </DialogHeader>

            {previewDocData && (
              <div className="space-y-4 text-xs">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg max-h-[50vh] overflow-y-auto leading-relaxed">
                  <div
                    dangerouslySetInnerHTML={{
                      __html: markdownToContractHtml(
                        previewDocData.templateContent || previewDocData.clauses || '',
                      ),
                    }}
                  />
                </div>
              </div>
            )}

            <DialogFooter className="flex justify-between items-center sm:justify-between">
              <Button
                variant="outline"
                onClick={() => {
                  if (previewDocData) printContractDocument(previewDocData)
                }}
                className="text-xs text-blue-700 border-blue-200 hover:bg-blue-50"
              >
                <Printer className="w-3.5 h-3.5 mr-1" />
                Imprimir Agora
              </Button>
              <Button variant="outline" onClick={() => setPreviewOpen(false)} className="text-xs">
                Fechar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  )
}
