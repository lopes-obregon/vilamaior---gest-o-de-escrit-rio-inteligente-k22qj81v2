import { useState, useEffect, useCallback, useMemo } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  FileText,
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  UploadCloud,
  Sparkles,
  Bot,
  Layers,
  DollarSign,
  User,
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  Pencil,
  Copy,
  Check,
  RefreshCw,
  FileCode,
  FileCheck,
  Building,
  Building2,
  Printer,
  Download,
  Eye,
  Settings2,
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
  getContractById,
  updateContract,
  type Contract,
  type ContractStatus,
  type BillingPeriod,
  type ContractorType,
} from '@/services/contracts'
import { getServices, createService, type ServiceItem } from '@/services/services'
import {
  getContractServices,
  createContractService,
  updateContractService,
  deleteContractService,
  type ContractServiceItem,
} from '@/services/contract-services'
import {
  getContractTemplates,
  getAllContractTemplates,
  createContractTemplate,
  updateContractTemplate,
  extractContractWithAI,
  renderContractTemplate,
  detectUnfilledPlaceholders,
  type ContractTemplateItem,
} from '@/services/contract-templates'
import {
  updateOpenInvoicesAmountForContract,
  getInvoices,
  getInvoicesByContract,
  linkInvoiceToContract,
  createInvoice,
  parseItems,
  type Invoice,
} from '@/services/invoices'
import { getUsers } from '@/services/users'
import { formatBRDate } from '@/lib/date-utils'
import { todayInOfficeTZ } from '@/lib/timezone'
import { Unlink, Link2, CheckCheck, ExternalLink, Receipt } from 'lucide-react'
import { useRealtime } from '@/hooks/use-realtime'
import { useAuth } from '@/hooks/use-auth'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { ContractPrintDialog } from '@/components/contract-print-dialog'
import { OfficeSettingsDialog } from '@/components/office-settings-dialog'
import {
  type ContractDocumentData,
  type ContractorInfo,
  printContractDocument,
  downloadContractDocument,
} from '@/lib/contract-document'
import {
  getMeuEscritorio,
  getEscritorioTaxId,
  escritorioToTemplateOffice,
  type Escritorio,
} from '@/services/escritorios'

export default function ContratoDetalhes() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user: currentUser, canEditFinancial } = useAuth()

  // Base state
  const [contract, setContract] = useState<Contract | null>(null)
  const [clients, setClients] = useState<any[]>([])
  const [allServices, setAllServices] = useState<ServiceItem[]>([])
  const [contractServices, setContractServices] = useState<ContractServiceItem[]>([])
  const [contractTemplates, setContractTemplates] = useState<ContractTemplateItem[]>([])
  const [officeSettings, setOfficeSettings] = useState<Escritorio | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [saving, setSaving] = useState(false)
  // Reflete o carregamento INDEPENDENTE do estado `loading`: real-time pode
  // re-disparar loadAll a qualquer momento e o render nunca pode expor a tela
  // com contract/officeSettings ainda nulos (crash TypeError em /contratos/:id).
  const [baseReady, setBaseReady] = useState(false)

  // Contract form fields
  const [title, setTitle] = useState('')
  const [clientId, setClientId] = useState('')
  const [monthlyFee, setMonthlyFee] = useState<number>(0)
  const [lateFeePercent, setLateFeePercent] = useState<number>(10)
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>('mensal')
  const [status, setStatus] = useState<ContractStatus>('rascunho')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [clauses, setClauses] = useState('')

  // Identification (Contratada)
  const [contractorType, setContractorType] = useState<ContractorType>('office')
  const [customContractorName, setCustomContractorName] = useState('')
  const [customContractorDocType, setCustomContractorDocType] = useState<'CNPJ' | 'CPF'>('CNPJ')
  const [customContractorTaxId, setCustomContractorTaxId] = useState('')

  // Template / AI extraction state
  const [templateContent, setTemplateContent] = useState('')
  const [rawTemplateBase, setRawTemplateBase] = useState<string>('')
  const [isManuallyEdited, setIsManuallyEdited] = useState(false)
  const [availableMasterTemplates, setAvailableMasterTemplates] = useState<ContractTemplateItem[]>(
    [],
  )
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null)
  const [isExtracting, setIsExtracting] = useState(false)
  const [copied, setCopied] = useState(false)
  const [isReapplyingVars, setIsReapplyingVars] = useState(false)

  // Inline Service Modal (Cadastrar novo serviço no catálogo)
  const [isNewServiceModalOpen, setIsNewServiceModalOpen] = useState(false)
  const [newServiceName, setNewServiceName] = useState('')
  const [newServiceDesc, setNewServiceDesc] = useState('')
  const [newServicePrice, setNewServicePrice] = useState<number>(0)
  const [creatingService, setCreatingService] = useState(false)

  // Add Service to Contract State
  const [selectedCatalogServiceId, setSelectedCatalogServiceId] = useState<string>('')
  const [serviceCustomPrice, setServiceCustomPrice] = useState<string>('')
  const [addingContractService, setAddingContractService] = useState(false)

  // Editing service inline
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null)
  const [editingPriceVal, setEditingPriceVal] = useState<number>(0)

  // Invoices linked to this contract & linking management
  const [linkedInvoices, setLinkedInvoices] = useState<Invoice[]>([])
  const [allInvoices, setAllInvoices] = useState<Invoice[]>([])
  const [isLinkingModalOpen, setIsLinkingModalOpen] = useState(false)
  const [isAutoSuggestModalOpen, setIsAutoSuggestModalOpen] = useState(false)
  const [isCreateInvoiceModalOpen, setIsCreateInvoiceModalOpen] = useState(false)
  const [selectedInvoiceToLink, setSelectedInvoiceToLink] = useState<string>('')
  const [linkingLoading, setLinkingLoading] = useState(false)
  const [newInvDueDate, setNewInvDueDate] = useState(() => {
    // Fuso do escritório: hoje+10 dias calculado em America/Campo_Grande,
    // não em UTC (que após 20h locais apontava o dia seguinte).
    const base = todayInOfficeTZ()
    const [y, m, d] = base.split('-').map(Number)
    const plus10 = new Date(Date.UTC(y, m - 1, d + 10))
    return plus10.toISOString().slice(0, 10)
  })
  const [newInvAmount, setNewInvAmount] = useState<number>(0)
  const [newInvDesc, setNewInvDesc] = useState('Honorários Contratuais')

  // Print & Document modal state
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [isOfficeModalOpen, setIsOfficeModalOpen] = useState(false)

  const loadAll = useCallback(async () => {
    if (!id) return
    try {
      setLoading(true)
      const [
        contractData,
        usersList,
        servicesList,
        cServicesList,
        cTemplatesList,
        officeData,
        masterTemplates,
        contractInvoices,
        fullInvoicesList,
      ] = await Promise.all([
        getContractById(id),
        getUsers({ sort: 'name' }),
        getServices(),
        getContractServices(id),
        getContractTemplates(id),
        getMeuEscritorio(),
        getAllContractTemplates(false),
        getInvoicesByContract(id),
        getInvoices(),
      ])

      setContract(contractData)
      setLinkedInvoices(contractInvoices)
      setAllInvoices(fullInvoicesList)
      setOfficeSettings(officeData)
      setAvailableMasterTemplates(masterTemplates)
      setBaseReady(true)
      setNotFound(!contractData)
      // Contrato inexistente/inacessível: encerra SEM ler campos do registro
      // (o render gate acima exibe 'Contrato não encontrado'). Evita o
      // TypeError 'Cannot read properties of null' capturado em frontend_errors.
      if (!contractData) {
        return
      }
      setTitle(contractData.title || 'Contrato de Prestação de Serviços')
      const targetClientId = contractData.client_id || ''
      setClientId(targetClientId)
      const feeVal = contractData.monthly_fee ?? contractData.value ?? 0
      setMonthlyFee(feeVal)
      const lateFeeVal = contractData.late_fee_percent ?? 10
      setLateFeePercent(lateFeeVal)
      const periodVal = (contractData.billing_period as BillingPeriod) || 'mensal'
      setBillingPeriod(periodVal)
      setStatus((contractData.status as ContractStatus) || 'rascunho')
      setStartDate(contractData.start_date ? contractData.start_date.slice(0, 10) : '')
      setEndDate(contractData.end_date ? contractData.end_date.slice(0, 10) : '')
      setClauses(contractData.clauses || '')

      setContractorType(contractData.contractor_type || 'office')
      setCustomContractorName(contractData.contractor_name || '')
      setCustomContractorDocType(contractData.contractor_doc_type || 'CNPJ')
      setCustomContractorTaxId(contractData.contractor_tax_id || '')

      const clientUsers = usersList.filter((u) => u.role === 'client' || !u.role)
      setClients(clientUsers)
      setAllServices(servicesList)
      setContractServices(cServicesList)
      setContractTemplates(cTemplatesList)

      const activeClient =
        clientUsers.find((c) => c.id === targetClientId) || contractData.expand?.client_id

      if (cTemplatesList.length > 0) {
        const storedTpl = cTemplatesList[0]
        setActiveTemplateId(storedTpl.id)
        const storedContent = storedTpl.extracted_content || ''

        // Localiza o modelo institucional correspondente (por título ou fallback) para servir de base das variáveis
        const matchingMaster =
          masterTemplates.find(
            (m) =>
              m.title &&
              storedTpl.title &&
              m.title.trim().toLowerCase() === storedTpl.title.trim().toLowerCase(),
          ) ||
          masterTemplates.find(
            (m) => m.extracted_content && m.extracted_content.includes('{{cliente_nome}}'),
          )

        const baseTemplateText = matchingMaster?.extracted_content || storedContent
        setRawTemplateBase(baseTemplateText)

        // Se a minuta salva do contrato contiver texto real já customizado/preenchido,
        // SEMPRE carrega o storedContent fielmente para preservar qualquer edição manual salva!
        // Apenas se o storedContent contiver tags {{...}} ainda não resolvidas e houver cliente,
        // fazemos a resolução inicial.
        if (storedContent && storedContent.includes('{{') && activeClient) {
          const resolved = renderContractTemplate(storedContent, {
            client: activeClient,
            contract: {
              value: feeVal,
              billing_period: periodVal,
              late_fee_percent: lateFeeVal,
              start_date: contractData.start_date,
              end_date: contractData.end_date,
            },
            office: escritorioToTemplateOffice(officeData) || undefined,
            customVariables: {},
          })
          setTemplateContent(resolved)
        } else {
          setTemplateContent(storedContent)
        }
      } else {
        // Caso não haja template salvo ainda, usa o modelo institucional padrão ou fallback
        const defaultMaster = masterTemplates[0]
        if (defaultMaster?.extracted_content && activeClient) {
          setRawTemplateBase(defaultMaster.extracted_content)
          const resolved = renderContractTemplate(defaultMaster.extracted_content, {
            client: activeClient,
            contract: {
              value: feeVal,
              billing_period: periodVal,
              late_fee_percent: lateFeeVal,
              start_date: contractData.start_date,
              end_date: contractData.end_date,
            },
            office: escritorioToTemplateOffice(officeData) || undefined,
            customVariables: {},
          })
          setTemplateContent(resolved)
        } else {
          const razaoSocialContratada =
            escritorioToTemplateOffice(officeData)?.office_name?.trim() ||
            'VILAMAIOR CONTABILIDADE E ASSESSORIA LTDA'
          const defaultMinuta = `# CONTRATO DE PRESTAÇÃO DE SERVIÇOS CONTÁBEIS\n\n## 1. DAS PARTES\n**CONTRATANTE:** ${
            activeClient?.name || '[Nome do Cliente]'
          }\n**CONTRATADA:** ${razaoSocialContratada}\n\n## 2. DO OBJETO\nO presente contrato tem por objeto a prestação contínua de serviços profissionais especializados de contabilidade, fiscal e departamento pessoal.\n\n## 3. DOS SERVIÇOS E HONORÁRIOS\nA Contratada prestará os serviços acordados mediante o valor total mensal acordado entre as partes, com vencimento no dia 10 de cada mês.\n\n## 4. DA VIGÊNCIA E RESCISÃO\nO presente instrumento vigorará pelo prazo de 12 (doze) meses, renovável automaticamente por iguais períodos, podendo ser rescindido por qualquer das partes mediante aviso prévio por escrito de 30 (trinta) dias.`
          setTemplateContent(defaultMinuta)
          setRawTemplateBase(defaultMinuta)
        }
      }
    } catch (err) {
      // 404 (link direto/recarregado com id inexistente) → tela amigável, sem toast de erro.
      const status = (err as { status?: number })?.status
      if (status === 404) {
        setNotFound(true)
      } else {
        toast.error('Erro ao carregar dados do contrato: ' + getErrorMessage(err))
      }
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  useRealtime('contracts', loadAll)
  useRealtime('contract_services', loadAll)
  useRealtime('contract_templates', loadAll)
  useRealtime('invoices', loadAll)
  useRealtime('services', loadAll)
  useRealtime('escritorios', loadAll)

  // Calculations
  const servicesTotal = useMemo(() => {
    return contractServices.reduce((sum, cs) => {
      const price =
        typeof cs.custom_price === 'number' && !isNaN(cs.custom_price)
          ? cs.custom_price
          : cs.expand?.service_id?.default_price || 0
      return sum + price
    }, 0)
  }, [contractServices])

  const grandTotal = useMemo(() => {
    const fee = Number(monthlyFee) || 0
    return fee + servicesTotal
  }, [monthlyFee, servicesTotal])

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(val || 0)

  // Re-resolve variáveis do contrato a partir dos dados do cliente selecionado/atual
  const handleReapplyClientData = useCallback(
    (targetClientId?: string, forceOverwrite = false) => {
      const cId = targetClientId || clientId
      const targetClient = clients.find((c) => c.id === cId) || contract?.expand?.client_id

      if (!targetClient) {
        toast.info('Nenhum cliente selecionado para sincronizar variáveis.')
        return
      }

      // Se foi editado manualmente e não for forçado, pedir confirmação
      if (isManuallyEdited && !forceOverwrite) {
        const confirm = window.confirm(
          'O texto do contrato foi editado manualmente. Deseja reatualizar todos os campos com os dados cadastrais do cliente atual? Suas alterações livres no texto serão substituídas pela minuta resolvida do modelo.',
        )
        if (!confirm) return
      }

      setIsReapplyingVars(true)
      try {
        // Encontra a melhor base de template:
        // 1. Se rawTemplateBase possui tags {{...}}, usa ele
        // 2. Se houver master template disponível, tenta encontrar por título ou usa o primeiro
        let base = rawTemplateBase
        if (!base || !base.includes('{{')) {
          const matchedMaster =
            availableMasterTemplates.find(
              (m) =>
                m.title && title && m.title.trim().toLowerCase() === title.trim().toLowerCase(),
            ) || availableMasterTemplates[0]

          if (matchedMaster?.extracted_content) {
            base = matchedMaster.extracted_content
            setRawTemplateBase(base)
          }
        }

        if (!base) {
          toast.warning('Nenhum modelo base encontrado para resolver variáveis.')
          return
        }

        const customVars: Record<string, string> = {}
        const resolved = renderContractTemplate(base, {
          client: targetClient,
          contract: {
            value: Number(monthlyFee) || 0,
            billing_period: billingPeriod,
            late_fee_percent: Number(lateFeePercent) >= 0 ? Number(lateFeePercent) : 10,
            start_date: startDate,
            end_date: endDate,
          },
          office: escritorioToTemplateOffice(officeSettings) || undefined,
          customVariables: customVars,
        })

        setTemplateContent(resolved)
        setIsManuallyEdited(false)
        toast.success(
          `Dados do cliente "${targetClient.name}" aplicados automaticamente no contrato!`,
        )
      } catch (err) {
        toast.error('Erro ao resolver variáveis do cliente: ' + getErrorMessage(err))
      } finally {
        setIsReapplyingVars(false)
      }
    },
    [
      clientId,
      clients,
      contract,
      isManuallyEdited,
      rawTemplateBase,
      availableMasterTemplates,
      title,
      monthlyFee,
      lateFeePercent,
      billingPeriod,
      startDate,
      endDate,
      officeSettings,
    ],
  )

  // Ao trocar o cliente selecionado no dropdown da tela
  const handleClientChange = (newClientId: string) => {
    setClientId(newClientId)
    const newClientObj = clients.find((c) => c.id === newClientId)

    // Se o cliente tem valor acordado cadastrado no perfil e o usuário não digitou outro valor manualmente
    if (newClientObj?.contract_value && (!monthlyFee || monthlyFee === 0)) {
      setMonthlyFee(newClientObj.contract_value)
    }
    if (newClientObj?.billing_period) {
      setBillingPeriod(newClientObj.billing_period as BillingPeriod)
    }

    // Dispara resolução automática das variáveis do contrato com os dados do novo cliente
    // Se o texto nunca foi editado à mão ou se tem base conhecida, atualiza direto
    if (!isManuallyEdited) {
      handleReapplyClientData(newClientId, true)
    } else {
      toast.info(
        `Cliente alterado para "${newClientObj?.name}". Como o texto da minuta foi modificado à mão, clique em "Reatualizar dados do cliente" para sincronizar o texto caso deseje.`,
      )
    }
  }

  // Calculate resolved contractor info based on contractorType choice
  const resolvedContractor: ContractorInfo = useMemo(() => {
    if (contractorType === 'user') {
      const userTax = currentUser?.tax_id || ''
      const docType = userTax.length === 18 ? 'CNPJ' : 'CPF'
      return {
        name: currentUser?.name || 'Usuário Responsável',
        docType,
        taxId: userTax,
        email: currentUser?.email,
        phone: currentUser?.phone,
      }
    }

    if (contractorType === 'custom') {
      return {
        name: customContractorName.trim() || officeSettings?.nome || 'Escritório Contábil',
        docType: customContractorDocType,
        taxId: customContractorTaxId.trim(),
      }
    }

    // Default: 'office'
    return {
      name: officeSettings?.nome || 'Escritório Contábil & Financeiro',
      docType: officeSettings?.doc_type || 'CNPJ',
      taxId: getEscritorioTaxId(officeSettings),
      email: officeSettings?.email,
      phone: officeSettings?.telefone,
      address: officeSettings?.endereco_logradouro,
      cityState:
        [officeSettings?.endereco_cidade, officeSettings?.endereco_uf]
          .filter(Boolean)
          .join(' - ') || undefined,
      representativeName: officeSettings?.representante_nome,
      representativeRole: officeSettings?.representante_cargo,
    }
  }, [
    contractorType,
    currentUser,
    customContractorName,
    customContractorDocType,
    customContractorTaxId,
    officeSettings,
  ])

  // Document data object prepared for printing and export
  const documentData: ContractDocumentData = useMemo(() => {
    const matchedClient = clients.find((c) => c.id === clientId) || contract?.expand?.client_id
    const clientName = matchedClient?.name || 'Cliente'
    const clientTaxId = matchedClient?.tax_id || ''
    const clientEmail = matchedClient?.email || ''

    const mappedServices = contractServices.map((cs) => {
      const name = cs.custom_name || cs.expand?.service_id?.name || 'Serviço'
      const description = cs.expand?.service_id?.description
      const price =
        typeof cs.custom_price === 'number' && !isNaN(cs.custom_price)
          ? cs.custom_price
          : cs.expand?.service_id?.default_price || 0
      return {
        id: cs.id,
        name,
        description,
        price,
      }
    })

    return {
      title: title || 'Contrato de Prestação de Serviços',
      clientName,
      clientTaxId,
      clientEmail,
      monthlyFee: Number(monthlyFee) || 0,
      billingPeriod,
      status,
      startDate,
      endDate,
      clauses,
      services: mappedServices,
      servicesTotal,
      grandTotal,
      templateContent,
      contractor: resolvedContractor,
    }
  }, [
    contract,
    clients,
    clientId,
    title,
    monthlyFee,
    billingPeriod,
    status,
    startDate,
    endDate,
    clauses,
    contractServices,
    servicesTotal,
    grandTotal,
    templateContent,
    resolvedContractor,
  ])

  // Bloqueio P10 (item 2 do mapa): impressão/download exige minuta sem
  // {{placeholders}} não preenchidos — a mensagem diz QUAL variável falta.
  const unfilledPlaceholders = useMemo(
    () => detectUnfilledPlaceholders(templateContent || ''),
    [templateContent],
  )

  const checkPlaceholdersBeforeDocument = (): boolean => {
    if (unfilledPlaceholders.length === 0) return true
    toast.error(
      `Impressão/download bloqueado: a minuta contém variável(veis) não preenchida(s): ${unfilledPlaceholders
        .map((p) => `{{${p}}}`)
        .join(
          ', ',
        )}. Preencha os dados faltantes (Reatualizar dados do cliente ou edição manual) antes de gerar o documento.`,
    )
    return false
  }

  // Direct Print handler
  const handleDirectPrint = () => {
    if (!checkPlaceholdersBeforeDocument()) return
    printContractDocument(documentData)
    toast.success('Abrindo visualização de impressão...')
  }

  // Direct Download handler
  const handleDirectDownload = () => {
    if (!checkPlaceholdersBeforeDocument()) return
    downloadContractDocument(documentData)
    toast.success('Download do documento do contrato iniciado!')
  }

  // Save Contract Form
  const handleSaveContract = async () => {
    if (!id) return
    if (status === 'ativo' && contractServices.length === 0) {
      toast.error('Contrato não pode ser ativado sem nenhum serviço vinculado.')
      return
    }

    const previousValue = contract ? (contract.monthly_fee ?? contract.value ?? 0) : 0
    const newValue = Number(monthlyFee) || 0
    const valueChanged = previousValue !== newValue && previousValue > 0

    try {
      setSaving(true)
      // Se clauses estiver vazio ou não editado nas observações, espelha a minuta para redundância e compatibilidade
      const clausesToSave = clauses.trim() || templateContent

      await updateContract(id, {
        title,
        client_id: clientId,
        monthly_fee: Number(monthlyFee) || 0,
        billing_period: billingPeriod,
        value: Number(grandTotal) || 0,
        late_fee_percent: Number(lateFeePercent) >= 0 ? Number(lateFeePercent) : 10,
        status,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        clauses: clausesToSave,
        contractor_type: contractorType,
        contractor_name: customContractorName,
        contractor_doc_type: customContractorDocType,
        contractor_tax_id: customContractorTaxId,
      })

      // Salva ou atualiza a minuta em contract_templates vinculado a este contrato
      if (activeTemplateId) {
        await updateContractTemplate(activeTemplateId, {
          extracted_content: templateContent,
        })
      } else if (templateContent) {
        const createdTpl = await createContractTemplate({
          contract_id: id,
          extracted_content: templateContent,
          title: title || 'Minuta do Contrato',
        })
        setActiveTemplateId(createdTpl.id)
      }

      // Ao salvar com sucesso, a edição manual foi persistida
      setIsManuallyEdited(false)

      toast.success('Contrato e minuta salvos com sucesso!')

      // Se o valor foi alterado, oferecer atualização das faturas em aberto
      if (valueChanged) {
        const shouldUpdate = window.confirm(
          `O valor do contrato mudou de R$ ${previousValue.toFixed(2)} para R$ ${newValue.toFixed(2)}.\n\nDeseja atualizar automaticamente o valor das faturas EM ABERTO (pendentes/em atraso) vinculadas a este contrato? (Faturas já pagas não serão alteradas)`,
        )
        if (shouldUpdate) {
          try {
            const res = await updateOpenInvoicesAmountForContract(id, newValue)
            if (res.updatedCount > 0) {
              toast.success(
                `${res.updatedCount} fatura(s) em aberto atualizada(s) para o novo valor!`,
              )
            } else {
              toast.info('Nenhuma fatura em aberto encontrada para atualização.')
            }
          } catch (err) {
            toast.error('Erro ao atualizar faturas vinculadas: ' + getErrorMessage(err))
          }
        }
      }
    } catch (err) {
      toast.error('Erro ao salvar contrato: ' + getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  // Add existing service to contract
  const handleAddServiceToContract = async () => {
    if (!id || !selectedCatalogServiceId) {
      toast.error('Selecione um serviço do catálogo')
      return
    }

    try {
      setAddingContractService(true)
      const selected = allServices.find((s) => s.id === selectedCatalogServiceId)
      const price =
        serviceCustomPrice !== '' ? Number(serviceCustomPrice) : selected?.default_price || 0

      await createContractService({
        contract_id: id,
        service_id: selectedCatalogServiceId,
        custom_price: price,
      })

      toast.success('Serviço adicionado ao contrato!')
      setSelectedCatalogServiceId('')
      setServiceCustomPrice('')
      const updatedCS = await getContractServices(id)
      setContractServices(updatedCS)
    } catch (err) {
      toast.error('Erro ao adicionar serviço: ' + getErrorMessage(err))
    } finally {
      setAddingContractService(false)
    }
  }

  // Create new service inline in catalog AND immediately attach to contract
  const handleCreateNewServiceInline = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!id || !newServiceName.trim()) {
      toast.error('Informe o nome do serviço')
      return
    }

    try {
      setCreatingService(true)
      // 1. Create in global services catalog
      const newSvc = await createService({
        name: newServiceName.trim(),
        description: newServiceDesc.trim(),
        default_price: Number(newServicePrice) || 0,
      })

      // 2. Immediately link to this contract
      await createContractService({
        contract_id: id,
        service_id: newSvc.id,
        custom_price: Number(newServicePrice) || 0,
      })

      toast.success('Novo serviço cadastrado no catálogo e vinculado ao contrato!')
      setIsNewServiceModalOpen(false)
      setNewServiceName('')
      setNewServiceDesc('')
      setNewServicePrice(0)

      // Refresh list
      const [servicesList, updatedCS] = await Promise.all([getServices(), getContractServices(id)])
      setAllServices(servicesList)
      setContractServices(updatedCS)
    } catch (err) {
      toast.error('Erro ao cadastrar serviço: ' + getErrorMessage(err))
    } finally {
      setCreatingService(false)
    }
  }

  // Remove service from contract
  const handleRemoveService = async (csId: string) => {
    try {
      await deleteContractService(csId)
      toast.success('Serviço removido do contrato')
      setContractServices(contractServices.filter((cs) => cs.id !== csId))
    } catch (err) {
      toast.error('Erro ao remover serviço: ' + getErrorMessage(err))
    }
  }

  // Update inline custom price
  const handleSaveServicePrice = async (cs: ContractServiceItem) => {
    try {
      await updateContractService(cs.id, {
        custom_price: Number(editingPriceVal) || 0,
      })
      toast.success('Preço do serviço atualizado')
      setEditingServiceId(null)
      if (id) {
        const updated = await getContractServices(id)
        setContractServices(updated)
      }
    } catch (err) {
      toast.error('Erro ao salvar preço: ' + getErrorMessage(err))
    }
  }

  // Handle AI File Upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !id) return

    try {
      setIsExtracting(true)
      toast.info('Lendo arquivo e extraindo modelo com IA...')
      const res = await extractContractWithAI(file)

      if (res.extracted_content) {
        setRawTemplateBase(res.extracted_content)
        setIsManuallyEdited(false)

        // Se houver cliente selecionado e o texto extraído contiver variáveis, resolve
        const currentClient = clients.find((c) => c.id === clientId) || contract?.expand?.client_id
        let finalContent = res.extracted_content
        if (currentClient && res.extracted_content.includes('{{')) {
          const customVars: Record<string, string> = {}
          finalContent = renderContractTemplate(res.extracted_content, {
            client: currentClient,
            contract: {
              value: Number(monthlyFee) || 0,
              billing_period: billingPeriod,
              late_fee_percent: Number(lateFeePercent) >= 0 ? Number(lateFeePercent) : 10,
              start_date: startDate,
              end_date: endDate,
            },
            office: escritorioToTemplateOffice(officeSettings) || undefined,
            customVariables: customVars,
          })
        }

        setTemplateContent(finalContent)
        toast.success('Modelo de contrato extraído e preenchido com sucesso!')

        // Upload and link file in contract_templates
        const formData = new FormData()
        formData.append('contract_id', id)
        formData.append('file', file)
        formData.append('extracted_content', finalContent)

        if (activeTemplateId) {
          await updateContractTemplate(activeTemplateId, formData)
        } else {
          const created = await createContractTemplate(formData)
          setActiveTemplateId(created.id)
        }
      } else {
        toast.warning(res.error || 'Nenhum texto pôde ser estruturado do documento.')
      }
    } catch (err) {
      toast.error('Falha na extração por IA: ' + getErrorMessage(err))
    } finally {
      setIsExtracting(false)
      // reset file input
      e.target.value = ''
    }
  }

  const handleCopyTemplate = () => {
    navigator.clipboard.writeText(templateContent)
    setCopied(true)
    toast.success('Texto do contrato copiado para a área de transferência!')
    setTimeout(() => setCopied(false), 2000)
  }

  // Ações de Faturas Vinculadas
  const handleUnlinkInvoice = async (invoiceId: string) => {
    if (
      !window.confirm(
        'Deseja desvincular esta fatura deste contrato? A fatura continuará existindo no Financeiro.',
      )
    ) {
      return
    }
    try {
      await linkInvoiceToContract(invoiceId, null)
      toast.success('Fatura desvinculada com sucesso!')
      loadAll()
    } catch (err) {
      toast.error('Erro ao desvincular fatura: ' + getErrorMessage(err))
    }
  }

  const handleManualLinkInvoice = async () => {
    if (!selectedInvoiceToLink) {
      toast.warning('Selecione uma fatura para vincular.')
      return
    }
    setLinkingLoading(true)
    try {
      await linkInvoiceToContract(selectedInvoiceToLink, id || '')
      toast.success('Fatura vinculada ao contrato com sucesso!')
      setIsLinkingModalOpen(false)
      setSelectedInvoiceToLink('')
      loadAll()
    } catch (err) {
      toast.error('Erro ao vincular fatura: ' + getErrorMessage(err))
    } finally {
      setLinkingLoading(false)
    }
  }

  // Faturas sugeridas automaticamente
  const suggestedInvoices = useMemo(() => {
    if (!id || !contract) return []
    const cClientId = clientId || contract?.client_id
    if (!cClientId) return []
    const cAmount = Number(grandTotal) || Number(monthlyFee) || 0

    return allInvoices.filter((inv) => {
      // Já está vinculada a este contrato? Ignorar
      if (inv.contract_id === id) return false

      const sameClient = inv.client_id === cClientId
      const invAmount = Number(inv.amount) || 0
      const sameAmount = cAmount > 0 && Math.abs(invAmount - cAmount) < 0.01

      // Sugerir se for do mesmo cliente e (mesmo valor ou sem contrato)
      return sameClient && (sameAmount || !inv.contract_id)
    })
  }, [id, contract, clientId, grandTotal, monthlyFee, allInvoices])

  const handleApplySuggestedLink = async (inv: Invoice) => {
    try {
      await linkInvoiceToContract(inv.id, id || '')
      toast.success(`Fatura #${inv.id.slice(0, 7)} vinculada com sucesso!`)
      loadAll()
    } catch (err) {
      toast.error('Erro ao vincular fatura sugerida: ' + getErrorMessage(err))
    }
  }

  const handleCreateNewInvoiceForContract = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!clientId) {
      toast.error('O contrato precisa ter um cliente selecionado.')
      return
    }
    if (newInvAmount <= 0) {
      toast.error('Informe um valor válido maior que zero.')
      return
    }

    setLinkingLoading(true)
    try {
      await createInvoice({
        client_id: clientId,
        contract_id: id,
        amount: newInvAmount,
        due_date: newInvDueDate,
        items: [
          {
            client_id: clientId,
            name: newInvDesc || 'Honorários Contratuais',
            description: `Contrato: ${title || 'Serviços Contábeis'} (${billingPeriod})`,
            amount: newInvAmount,
          },
        ],
      })
      toast.success('Fatura criada e vinculada ao contrato com sucesso!')
      setIsCreateInvoiceModalOpen(false)
      loadAll()
    } catch (err) {
      toast.error('Erro ao criar fatura para o contrato: ' + getErrorMessage(err))
    } finally {
      setLinkingLoading(false)
    }
  }

  // Gate de render: `baseReady` cobre também os re-disparos do realtime
  // (useRealtime → loadAll), evitando render com contrato/escritório nulos.
  if (loading || !baseReady) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-base font-medium">Carregando detalhes do contrato...</p>
      </div>
    )
  }

  if (notFound || !contract) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-amber-500 mx-auto" />
        <h2 className="text-xl font-bold text-slate-800">Contrato não encontrado</h2>
        <p className="text-sm text-slate-500">O contrato solicitado não existe ou foi removido.</p>
        <Button asChild className="bg-blue-700 hover:bg-blue-800">
          <Link to="/contratos">Voltar para Contratos</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Top Navigation & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            asChild
            className="h-9 w-9 border-slate-300 text-slate-600 hover:text-slate-900"
          >
            <Link to="/contratos">
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 truncate max-w-md">
                {title || 'Contrato de Prestação de Serviços'}
              </h1>
              <Badge
                className={
                  status === 'ativo'
                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100'
                    : status === 'rascunho'
                      ? 'bg-amber-100 text-amber-800 hover:bg-amber-100'
                      : status === 'suspenso'
                        ? 'bg-orange-100 text-orange-800 hover:bg-orange-100'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-100'
                }
              >
                {status}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-slate-400" />
              Cliente:{' '}
              <strong className="text-slate-700">
                {clients.find((c) => c.id === clientId)?.name ||
                  contract.expand?.client_id?.name ||
                  'Não selecionado'}
              </strong>
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsPrintModalOpen(true)}
            className="border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold shadow-xs"
            title="Visualizar documento formatado para envio/impressão"
          >
            <Eye className="w-3.5 h-3.5 mr-1.5 text-slate-600" />
            Visualizar Contrato
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleDirectDownload}
            className="border-blue-200 text-blue-700 hover:bg-blue-50 text-xs font-semibold shadow-xs"
            title="Baixar contrato em arquivo para enviar ao cliente"
          >
            <Download className="w-3.5 h-3.5 mr-1.5" />
            Baixar Contrato
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleDirectPrint}
            className="border-slate-300 text-slate-800 hover:bg-slate-100 text-xs font-semibold shadow-xs"
            title="Imprimir contrato ou Salvar como PDF"
          >
            <Printer className="w-3.5 h-3.5 mr-1.5 text-blue-700" />
            Imprimir Contrato
          </Button>

          <Button
            onClick={handleSaveContract}
            disabled={saving}
            size="sm"
            className="bg-blue-700 hover:bg-blue-800 text-white shadow font-semibold text-xs"
          >
            <Save className={`w-3.5 h-3.5 mr-1.5 ${saving ? 'animate-spin' : ''}`} />
            {saving ? 'Salvando...' : 'Salvar Alterações'}
          </Button>
        </div>
      </div>

      {/* Aviso quando o contrato estiver sem serviços vinculados */}
      {contractServices.length === 0 && (
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 flex items-start gap-3 shadow-xs">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-sm text-amber-950">
              Aviso: Contrato sem serviços vinculados
            </p>
            <p className="text-amber-800">
              Para ativar este contrato e iniciar o faturamento, é obrigatório vincular pelo menos
              um serviço do catálogo. Enquanto não houver serviços, o contrato permanecerá em{' '}
              <strong>Rascunho</strong>.
            </p>
          </div>
        </div>
      )}

      {/* Main Grid: Left column (Dados + Serviços) & Right column (Modelo com IA + Total) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Side: 7 Cols */}
        <div className="lg:col-span-7 space-y-6">
          {/* Seção 1: Dados do Contrato */}
          <Card className="border-slate-200 shadow-sm bg-white">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-700" />
                Dados do Contrato
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Informações gerais, cliente vinculado, mensalidade base e vigência.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="c-title" className="text-xs font-semibold text-slate-700">
                    Título do Contrato *
                  </Label>
                  <Input
                    id="c-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex: Contrato de Prestação de Serviços Contábeis"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="c-client" className="text-xs font-semibold text-slate-700">
                      Cliente Vinculado *
                    </Label>
                    <span className="text-[11px] text-blue-600 font-medium">
                      Atualiza variáveis da minuta automaticamente
                    </span>
                  </div>
                  <Select value={clientId} onValueChange={handleClientChange}>
                    <SelectTrigger id="c-client">
                      <SelectValue placeholder="Selecione o cliente" />
                    </SelectTrigger>
                    <SelectContent className="max-h-56">
                      {clients.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} {c.tax_id ? `(${c.tax_id})` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="c-fee" className="text-xs font-semibold text-slate-700">
                    Valor / Honorário Base (R$)
                  </Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      R$
                    </span>
                    <Input
                      id="c-fee"
                      type="number"
                      step="0.01"
                      min="0"
                      disabled={!canEditFinancial}
                      className="pl-9 font-semibold text-slate-900"
                      value={monthlyFee || ''}
                      onChange={(e) => setMonthlyFee(Number(e.target.value))}
                      placeholder="0,00"
                      title={
                        !canEditFinancial
                          ? 'Assistentes não têm permissão para editar valor de contrato'
                          : ''
                      }
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Valor do contrato cobrado conforme a periodicidade.
                    {!canEditFinancial && ' (Restrito a Gestor e Contador)'}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="c-late-fee" className="text-xs font-semibold text-slate-700">
                    Multa por Atraso (%)
                  </Label>
                  <div className="relative">
                    <Input
                      id="c-late-fee"
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      disabled={!canEditFinancial}
                      className="font-semibold text-slate-900 pr-8"
                      value={lateFeePercent ?? 10}
                      onChange={(e) => setLateFeePercent(Number(e.target.value))}
                      placeholder="10"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      %
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Percentual aplicado sobre faturas em atraso. Padrão: 10%
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="c-periodicity" className="text-xs font-semibold text-slate-700">
                    Periodicidade de Cobrança
                  </Label>
                  <Select
                    value={billingPeriod}
                    onValueChange={(val: BillingPeriod) => setBillingPeriod(val)}
                  >
                    <SelectTrigger id="c-periodicity">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mensal">Mensal (todo mês)</SelectItem>
                      <SelectItem value="trimestral">Trimestral (a cada 3 meses)</SelectItem>
                      <SelectItem value="anual">Anual (1x por ano)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-slate-400">
                    Define a recorrência da fatura e distribuição da receita.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="c-status" className="text-xs font-semibold text-slate-700">
                    Status do Contrato
                  </Label>
                  <Select
                    value={status}
                    onValueChange={(val: ContractStatus) => {
                      if (val === 'ativo' && contractServices.length === 0) {
                        toast.error(
                          'Contrato não pode ser ativado sem nenhum serviço vinculado. Adicione um serviço antes de ativar.',
                        )
                        return
                      }
                      setStatus(val)
                    }}
                  >
                    <SelectTrigger id="c-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="rascunho">Rascunho</SelectItem>
                      <SelectItem value="ativo" disabled={contractServices.length === 0}>
                        Ativo {contractServices.length === 0 ? '(requer serviços)' : ''}
                      </SelectItem>
                      <SelectItem value="suspenso">Suspenso</SelectItem>
                      <SelectItem value="encerrado">Encerrado</SelectItem>
                    </SelectContent>
                  </Select>
                  {contractServices.length === 0 && (
                    <p className="text-[10px] text-amber-600 font-medium">
                      Ativação bloqueada: adicione ao menos um serviço abaixo.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="c-start" className="text-xs font-semibold text-slate-700">
                    Data de Início
                  </Label>
                  <Input
                    id="c-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="c-end" className="text-xs font-semibold text-slate-700">
                    Data de Término
                  </Label>
                  <Input
                    id="c-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="c-clauses" className="text-xs font-semibold text-slate-700">
                    Cláusulas Especiais / Observações
                  </Label>
                  <Textarea
                    id="c-clauses"
                    rows={3}
                    value={clauses}
                    onChange={(e) => setClauses(e.target.value)}
                    placeholder="Ex: Pagamento até dia 10 de cada mês com reajuste anual pelo IGPM/IPCA..."
                    className="text-xs"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Seção Nova: Identificação da CONTRATADA no Contrato */}
          <Card className="border-slate-200 shadow-sm bg-white">
            <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-700" />
                  Identificação da Contratada no Documento
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Escolha livremente quem assina e figura como prestador de serviços neste contrato.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsOfficeModalOpen(true)}
                className="text-blue-700 border-blue-200 hover:bg-blue-50 text-xs font-medium"
              >
                <Settings2 className="w-3.5 h-3.5 mr-1" />
                Configurar Escritório
              </Button>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              {/* Seletor de Opção de Identificação */}
              <div className="space-y-1.5">
                <Label htmlFor="c-contractor-type" className="text-xs font-semibold text-slate-700">
                  Quem é a CONTRATADA neste contrato?
                </Label>
                <Select
                  value={contractorType}
                  onValueChange={(val: ContractorType) => setContractorType(val)}
                >
                  <SelectTrigger id="c-contractor-type" className="bg-white text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="office">
                      🏢 Dados do Escritório ({officeSettings?.nome || 'Escritório Contábil'})
                    </SelectItem>
                    <SelectItem value="user">
                      👤 Usuário Atual ({currentUser?.name || 'Eu'})
                    </SelectItem>
                    <SelectItem value="custom">
                      ✏️ Personalizado (Digitar nome e documento para este contrato)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Preview e campos de acordo com a seleção */}
              {contractorType === 'office' && (
                <div className="p-3.5 bg-blue-50/60 border border-blue-200/80 rounded-lg space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-blue-900 uppercase tracking-wider">
                      Identificação Configurada do Escritório
                    </span>
                    <Badge
                      variant="outline"
                      className="bg-white text-blue-700 border-blue-300 text-[10px]"
                    >
                      Padrão do Sistema
                    </Badge>
                  </div>
                  <p className="font-bold text-slate-900 text-sm">
                    {officeSettings?.nome || 'Escritório Contábil & Financeiro'}
                  </p>
                  <p className="text-slate-600 text-xs">
                    {officeSettings?.doc_type || 'CNPJ'}:{' '}
                    <strong>
                      {getEscritorioTaxId(officeSettings) ||
                        'Não informado (clique em "Configurar Escritório")'}
                    </strong>
                  </p>
                  {officeSettings?.email && (
                    <p className="text-slate-500 text-[11px]">E-mail: {officeSettings.email}</p>
                  )}
                  {officeSettings?.telefone && (
                    <p className="text-slate-500 text-[11px]">
                      Telefone: {officeSettings.telefone}
                    </p>
                  )}
                </div>
              )}

              {contractorType === 'user' && (
                <div className="p-3.5 bg-indigo-50/60 border border-indigo-200/80 rounded-lg space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-indigo-900 uppercase tracking-wider">
                      Identificação do Usuário Logado
                    </span>
                    <Badge
                      variant="outline"
                      className="bg-white text-indigo-700 border-indigo-300 text-[10px]"
                    >
                      Profissional Individual
                    </Badge>
                  </div>
                  <p className="font-bold text-slate-900 text-sm">
                    {currentUser?.name || 'Usuário Atual'}
                  </p>
                  <p className="text-slate-600 text-xs">
                    {currentUser?.tax_id ? (
                      <>
                        CPF/CNPJ: <strong>{currentUser.tax_id}</strong>
                      </>
                    ) : (
                      <span className="text-amber-700 font-medium">
                        (CPF/CNPJ não cadastrado no seu perfil de usuário)
                      </span>
                    )}
                  </p>
                  {currentUser?.email && (
                    <p className="text-slate-500 text-[11px]">E-mail: {currentUser.email}</p>
                  )}
                </div>
              )}

              {contractorType === 'custom' && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="custom-name" className="text-xs font-semibold text-slate-700">
                      Nome / Razão Social da Contratada *
                    </Label>
                    <Input
                      id="custom-name"
                      value={customContractorName}
                      onChange={(e) => setCustomContractorName(e.target.value)}
                      placeholder="Ex: Fulano de Tal Contabilidade ME"
                      className="bg-white text-xs font-medium"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1.5 sm:col-span-1">
                      <Label
                        htmlFor="custom-doctype"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Documento
                      </Label>
                      <Select
                        value={customContractorDocType}
                        onValueChange={(val: 'CNPJ' | 'CPF') => setCustomContractorDocType(val)}
                      >
                        <SelectTrigger id="custom-doctype" className="bg-white text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="CNPJ">CNPJ</SelectItem>
                          <SelectItem value="CPF">CPF</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label
                        htmlFor="custom-taxid"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Número do {customContractorDocType}
                      </Label>
                      <Input
                        id="custom-taxid"
                        value={customContractorTaxId}
                        onChange={(e) => setCustomContractorTaxId(e.target.value)}
                        placeholder={
                          customContractorDocType === 'CNPJ'
                            ? '00.000.000/0001-00'
                            : '000.000.000-00'
                        }
                        className="bg-white text-xs font-medium"
                      />
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Seção 2: Serviços Contratados */}
          <Card className="border-slate-200 shadow-sm bg-white">
            <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-700" />
                  Serviços do Contrato
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Adicione serviços do catálogo global ou cadastre novos na hora.
                </CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsNewServiceModalOpen(true)}
                className="text-blue-700 border-blue-200 hover:bg-blue-50 text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                Cadastrar Novo Serviço
              </Button>
            </CardHeader>

            <CardContent className="p-5 space-y-4">
              {/* Add Service Picker */}
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-3">
                <p className="text-xs font-semibold text-slate-700">
                  Vincular Serviço ao Contrato:
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="flex-1">
                    <Select
                      value={selectedCatalogServiceId}
                      onValueChange={(val) => {
                        setSelectedCatalogServiceId(val)
                        const svc = allServices.find((s) => s.id === val)
                        if (svc && svc.default_price) {
                          setServiceCustomPrice(String(svc.default_price))
                        }
                      }}
                    >
                      <SelectTrigger className="bg-white text-xs">
                        <SelectValue placeholder="Escolha um serviço do catálogo..." />
                      </SelectTrigger>
                      <SelectContent className="max-h-56">
                        {allServices.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name} {s.default_price ? `(${formatCurrency(s.default_price)})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="w-full sm:w-36">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Preço (R$)"
                      value={serviceCustomPrice}
                      onChange={(e) => setServiceCustomPrice(e.target.value)}
                      className="bg-white text-xs font-medium"
                    />
                  </div>

                  <Button
                    onClick={handleAddServiceToContract}
                    disabled={!selectedCatalogServiceId || addingContractService}
                    className="bg-blue-700 hover:bg-blue-800 text-white text-xs whitespace-nowrap font-medium"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    Adicionar
                  </Button>
                </div>
              </div>

              {/* Services Table/List */}
              {contractServices.length === 0 ? (
                <div className="py-8 text-center text-slate-400 border border-dashed border-slate-200 rounded-lg">
                  <Layers className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                  <p className="text-xs font-medium">Nenhum serviço vinculado a este contrato.</p>
                  <p className="text-[11px] text-slate-400">
                    Selecione um serviço acima ou clique em "Cadastrar Novo Serviço".
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-500 px-3 py-1">
                    <span>Serviço</span>
                    <span>Preço no Contrato</span>
                  </div>

                  {contractServices.map((cs) => {
                    const svcName = cs.custom_name || cs.expand?.service_id?.name || 'Serviço'
                    const svcDesc = cs.expand?.service_id?.description
                    const currentPrice =
                      typeof cs.custom_price === 'number' && !isNaN(cs.custom_price)
                        ? cs.custom_price
                        : cs.expand?.service_id?.default_price || 0

                    const isEditing = editingServiceId === cs.id

                    return (
                      <div
                        key={cs.id}
                        className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-3 rounded-lg border border-slate-200 hover:border-slate-300 bg-white shadow-xs gap-2"
                      >
                        <div className="space-y-0.5 max-w-sm">
                          <p className="text-sm font-semibold text-slate-900">{svcName}</p>
                          {svcDesc && (
                            <p className="text-xs text-slate-500 line-clamp-1">{svcDesc}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <Input
                                type="number"
                                step="0.01"
                                className="w-24 h-8 text-xs font-bold"
                                value={editingPriceVal}
                                onChange={(e) => setEditingPriceVal(Number(e.target.value))}
                              />
                              <Button
                                size="sm"
                                onClick={() => handleSaveServicePrice(cs)}
                                className="h-8 px-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setEditingServiceId(null)}
                                className="h-8 px-2 text-xs"
                              >
                                ✕
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 text-sm">
                                {formatCurrency(currentPrice)}
                              </span>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  setEditingServiceId(cs.id)
                                  setEditingPriceVal(currentPrice)
                                }}
                                className="h-7 w-7 text-slate-400 hover:text-slate-700"
                                title="Editar preço customizado"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          )}

                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleRemoveService(cs.id)}
                            className="h-7 w-7 text-slate-400 hover:text-red-600 hover:bg-red-50"
                            title="Remover do contrato"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    )
                  })}

                  <div className="flex justify-between items-center px-3 py-2 bg-slate-50 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200">
                    <span>Subtotal de Serviços ({contractServices.length}):</span>
                    <span className="text-blue-700 font-bold text-sm">
                      {formatCurrency(servicesTotal)}
                    </span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Seção 3: Faturas Vinculadas ao Contrato */}
          <Card className="border-slate-200 shadow-sm bg-white">
            <CardHeader className="pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-blue-700" />
                  Faturas Vinculadas
                  <Badge variant="secondary" className="text-xs font-semibold">
                    {linkedInvoices.length}
                  </Badge>
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Gerencie faturas atreladas a este contrato com vínculo automático ou manual.
                </CardDescription>
              </div>

              <div className="flex items-center flex-wrap gap-2">
                {suggestedInvoices.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setIsAutoSuggestModalOpen(true)}
                    className="border-purple-200 text-purple-700 hover:bg-purple-50 text-xs font-semibold gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                    Encontrar compatíveis ({suggestedInvoices.length})
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelectedInvoiceToLink('')
                    setIsLinkingModalOpen(true)
                  }}
                  className="border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium"
                >
                  <Link2 className="w-3.5 h-3.5 mr-1 text-slate-600" />
                  Vincular Fatura Manualmente
                </Button>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setNewInvAmount(grandTotal || monthlyFee || 0)
                    setIsCreateInvoiceModalOpen(true)
                  }}
                  className="bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Criar Fatura
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-5 space-y-3">
              {linkedInvoices.length === 0 ? (
                <div className="py-8 text-center text-slate-400 border border-dashed border-slate-200 rounded-lg space-y-2">
                  <Receipt className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="text-xs font-medium text-slate-600">
                    Nenhuma fatura vinculada a este contrato.
                  </p>
                  <p className="text-[11px] text-slate-400 max-w-md mx-auto">
                    Você pode selecionar faturas existentes de forma manual para corrigir dados
                    antigos, usar a detecção automática para encontrar faturas compatíveis ou gerar
                    uma nova fatura agora.
                  </p>
                  <div className="pt-2 flex items-center justify-center gap-2">
                    {suggestedInvoices.length > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setIsAutoSuggestModalOpen(true)}
                        className="text-xs border-purple-200 text-purple-700 hover:bg-purple-50"
                      >
                        <Sparkles className="w-3.5 h-3.5 mr-1 text-purple-600" />
                        Ver sugestões ({suggestedInvoices.length})
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setIsLinkingModalOpen(true)}
                      className="text-xs"
                    >
                      <Link2 className="w-3.5 h-3.5 mr-1" />
                      Vincular Manualmente
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                  {linkedInvoices.map((inv) => {
                    const isPaid = inv.status === 'pago'
                    const isOverdue = inv.status === 'em_atraso'
                    const items = parseItems(inv.items)
                    const label =
                      items[0]?.name ||
                      items[0]?.description ||
                      inv.invoice_number ||
                      'Fatura de Honorários'
                    return (
                      <div
                        key={inv.id}
                        className="p-3 bg-white hover:bg-slate-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-xs text-slate-900">{label}</span>
                            <Badge
                              className={
                                isPaid
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]'
                                  : isOverdue
                                    ? 'bg-rose-100 text-rose-800 border-rose-200 text-[10px]'
                                    : 'bg-amber-100 text-amber-800 border-amber-200 text-[10px]'
                              }
                            >
                              {inv.status}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-slate-500">
                            <span>
                              Vencimento:{' '}
                              <strong className="text-slate-700">
                                {formatBRDate(inv.due_date)}
                              </strong>
                            </span>
                            <span>•</span>
                            <span>
                              Valor:{' '}
                              <strong className="text-slate-800">
                                {formatCurrency(inv.amount || 0)}
                              </strong>
                            </span>
                            {inv.paid_date && (
                              <>
                                <span>•</span>
                                <span className="text-emerald-700">
                                  Pago em {formatBRDate(inv.paid_date)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            asChild
                            className="h-8 text-xs text-slate-600 hover:text-blue-700"
                          >
                            <Link to="/financeiro" target="_blank" rel="noopener noreferrer">
                              <ExternalLink className="w-3.5 h-3.5 mr-1" />
                              Ver no Financeiro
                            </Link>
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleUnlinkInvoice(inv.id)}
                            className="h-8 text-xs border-slate-200 text-rose-600 hover:bg-rose-50 hover:border-rose-200"
                            title="Desvincular esta fatura deste contrato"
                          >
                            <Unlink className="w-3.5 h-3.5 mr-1" />
                            Desvincular
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Side: 5 Cols (Modelo com IA + Total Card) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Seção 4: Valor Total Calculado */}
          <Card className="border-blue-200 bg-gradient-to-br from-blue-900 to-indigo-950 text-white shadow-md">
            <CardHeader className="pb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-teal-300">
                Resumo Financeiro do Contrato
              </span>
              <CardTitle className="text-2xl font-bold flex items-center justify-between mt-1">
                <span>{formatCurrency(grandTotal)}</span>
                <Badge className="bg-teal-500/20 text-teal-300 border border-teal-400/30 text-xs capitalize">
                  {billingPeriod}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 pt-2 text-xs">
              <div className="flex justify-between py-1 border-b border-blue-800/60 text-slate-200">
                <span>Valor Base ({billingPeriod}):</span>
                <span className="font-semibold text-white">
                  {formatCurrency(Number(monthlyFee) || 0)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-blue-800/60 text-slate-200">
                <span>Serviços Adicionais ({contractServices.length}):</span>
                <span className="font-semibold text-white">{formatCurrency(servicesTotal)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-blue-800/60 text-slate-200">
                <span>Total por Cobrança ({billingPeriod}):</span>
                <span className="font-semibold text-white">{formatCurrency(grandTotal)}</span>
              </div>
              {billingPeriod === 'anual' && (
                <div className="flex justify-between py-1 border-b border-blue-800/60 text-teal-200">
                  <span>Equivalente Mensal (÷ 12):</span>
                  <span className="font-semibold">{formatCurrency(grandTotal / 12)} / mês</span>
                </div>
              )}
              {billingPeriod === 'trimestral' && (
                <div className="flex justify-between py-1 border-b border-blue-800/60 text-teal-200">
                  <span>Equivalente Mensal (÷ 3):</span>
                  <span className="font-semibold">{formatCurrency(grandTotal / 3)} / mês</span>
                </div>
              )}
              {billingPeriod === 'mensal' && (
                <div className="flex justify-between py-1 border-b border-blue-800/60 text-teal-200">
                  <span>Total Anual Estimado (x 12):</span>
                  <span className="font-semibold">{formatCurrency(grandTotal * 12)} / ano</span>
                </div>
              )}
              <div className="flex justify-between pt-2 text-sm font-bold text-teal-300">
                <span>Valor Final da Cobrança:</span>
                <span>
                  {formatCurrency(grandTotal)} /{' '}
                  {billingPeriod === 'anual'
                    ? 'ano'
                    : billingPeriod === 'trimestral'
                      ? 'trimestre'
                      : 'mês'}
                </span>
              </div>
            </CardContent>
            <CardFooter className="pt-0 pb-3 px-6 flex items-center justify-between border-t border-blue-800/40 mt-1 gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleDirectDownload}
                className="text-xs text-teal-300 hover:text-white hover:bg-blue-800/50 h-8 px-2"
              >
                <Download className="w-3.5 h-3.5 mr-1" />
                Baixar
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDirectPrint}
                className="text-xs bg-blue-800/60 hover:bg-blue-800 text-white border-blue-600 h-8 font-medium"
              >
                <Printer className="w-3.5 h-3.5 mr-1 text-teal-300" />
                Imprimir / PDF
              </Button>
            </CardFooter>
          </Card>
          {/* Seção 3: Modelo de Contrato & Leitura por IA */}
          <Card className="border-slate-200 shadow-sm bg-white flex flex-col">
            <CardHeader className="pb-3 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Bot className="w-4 h-4 text-purple-600" />
                  Modelo de Contrato & IA
                </CardTitle>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setIsPrintModalOpen(true)}
                    className="h-8 w-8 text-slate-500 hover:text-blue-700"
                    title="Pré-visualizar documento pronto"
                  >
                    <Eye className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleCopyTemplate}
                    className="h-8 w-8 text-slate-500 hover:text-slate-800"
                    title="Copiar texto do contrato"
                  >
                    {copied ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </Button>
                </div>
              </div>
              <CardDescription className="text-xs text-slate-500">
                Envie um PDF, DOCX ou TXT de modelo de contrato para extração inteligente com agente
                Skip Cloud AI.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-5 space-y-4 flex-1">
              {/* Upload Box */}
              <div className="border-2 border-dashed border-blue-200 hover:border-blue-400 bg-blue-50/40 rounded-xl p-4 text-center transition-colors relative">
                <input
                  type="file"
                  accept=".pdf,.docx,.doc,.txt,.rtf,.md"
                  onChange={handleFileUpload}
                  disabled={isExtracting}
                  className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed"
                />
                <div className="flex flex-col items-center justify-center space-y-1.5">
                  <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center">
                    {isExtracting ? (
                      <RefreshCw className="w-5 h-5 animate-spin text-purple-600" />
                    ) : (
                      <UploadCloud className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      {isExtracting
                        ? 'Extraindo e formatando minuta com IA...'
                        : 'Clique ou arraste um arquivo de modelo'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Suporta PDF, DOCX, TXT e Markdown (até 15MB)
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className="text-[10px] bg-purple-50 text-purple-700 border-purple-200 gap-1 mt-1"
                  >
                    <Sparkles className="w-3 h-3" /> Agente AI Nativo
                  </Badge>
                </div>
              </div>

              {/* Rich/Markdown Text Editor */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Label htmlFor="template-text" className="text-xs font-semibold text-slate-700">
                      Minuta Editável do Contrato
                    </Label>
                    {isManuallyEdited && (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-amber-50 text-amber-700 border-amber-300"
                      >
                        Editado à mão
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleReapplyClientData()}
                      disabled={isReapplyingVars}
                      className="h-7 text-xs text-blue-700 border-blue-200 hover:bg-blue-50 font-medium"
                      title="Substitui novamente as variáveis com os dados do cliente atual"
                    >
                      <RefreshCw
                        className={`w-3 h-3 mr-1 ${isReapplyingVars ? 'animate-spin' : ''}`}
                      />
                      Reatualizar dados do cliente
                    </Button>
                    <span className="text-[10px] text-slate-400">Markdown suportado</span>
                  </div>
                </div>
                <Textarea
                  id="template-text"
                  rows={14}
                  value={templateContent}
                  onChange={(e) => {
                    setTemplateContent(e.target.value)
                    setIsManuallyEdited(true)
                  }}
                  placeholder="O conteúdo do modelo extraído pela IA ou digitado aparecerá aqui..."
                  className="font-mono text-xs leading-relaxed bg-slate-50/50 border-slate-200 focus:bg-white resize-y"
                />
              </div>
            </CardContent>

            <CardFooter className="p-4 border-t border-slate-100 bg-slate-50/50 rounded-b-xl flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                Você pode editar as cláusulas e serviços livremente.
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-medium h-8"
                >
                  <Eye className="w-3.5 h-3.5 mr-1" />
                  Visualizar Documento
                </Button>
                <Button
                  size="sm"
                  onClick={handleSaveContract}
                  disabled={saving}
                  className="bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium h-8"
                >
                  <Save className="w-3.5 h-3.5 mr-1" />
                  Salvar Minuta
                </Button>
              </div>
            </CardFooter>
          </Card>
        </div>
      </div>

      {/* Modal: Pré-visualização e Impressão do Contrato */}
      <ContractPrintDialog
        open={isPrintModalOpen}
        onOpenChange={setIsPrintModalOpen}
        contractData={documentData}
        officeSettings={officeSettings}
        currentUser={currentUser}
        onOfficeSaved={(updated) => setOfficeSettings(updated)}
        onContractorChange={(c) => {
          if (c.name === officeSettings?.nome) {
            setContractorType('office')
          } else if (c.name === currentUser?.name) {
            setContractorType('user')
          } else {
            setContractorType('custom')
            setCustomContractorName(c.name)
            setCustomContractorDocType((c.docType as any) || 'CNPJ')
            setCustomContractorTaxId(c.taxId || '')
          }
        }}
      />

      {/* Modal: Configurações do Escritório */}
      <OfficeSettingsDialog
        open={isOfficeModalOpen}
        onOpenChange={setIsOfficeModalOpen}
        onSaved={(saved) => {
          setOfficeSettings(saved)
        }}
      />

      {/* Modal: Vinculação Manual de Fatura */}
      <Dialog open={isLinkingModalOpen} onOpenChange={setIsLinkingModalOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-900 font-bold">
              <Link2 className="w-5 h-5 text-blue-700" />
              Vincular Fatura Manualmente ao Contrato
            </DialogTitle>
            <DialogDescription>
              Selecione uma fatura existente para associar diretamente a este contrato. Ideal para
              acertar e corrigir cadastros antigos.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">Selecione a fatura:</Label>
              <Select value={selectedInvoiceToLink} onValueChange={setSelectedInvoiceToLink}>
                <SelectTrigger className="w-full text-xs">
                  <SelectValue placeholder="Escolha uma fatura da lista..." />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <div className="px-2 py-1 text-[11px] font-bold text-slate-400 uppercase">
                    Faturas do mesmo cliente
                  </div>
                  {allInvoices
                    .filter((inv) => inv.client_id === (clientId || contract?.client_id))
                    .map((inv) => {
                      const items = parseItems(inv.items)
                      const label = items[0]?.name || inv.invoice_number || 'Fatura'
                      return (
                        <SelectItem key={inv.id} value={inv.id} className="text-xs">
                          {label} — {formatCurrency(inv.amount || 0)} — Venc:{' '}
                          {formatBRDate(inv.due_date)}{' '}
                          {inv.contract_id
                            ? inv.contract_id === id
                              ? '(já vinculada a este)'
                              : '(já em outro contrato)'
                            : '(sem contrato)'}
                        </SelectItem>
                      )
                    })}

                  <div className="px-2 py-1 text-[11px] font-bold text-amber-600 uppercase border-t mt-1 pt-2">
                    Outras faturas (atenção: outro cliente)
                  </div>
                  {allInvoices
                    .filter((inv) => inv.client_id !== (clientId || contract?.client_id))
                    .slice(0, 30)
                    .map((inv) => {
                      const items = parseItems(inv.items)
                      const label = items[0]?.name || inv.invoice_number || 'Fatura'
                      return (
                        <SelectItem key={inv.id} value={inv.id} className="text-xs">
                          ⚠️ {inv.expand?.client_id?.name || 'Cliente'} — {label} —{' '}
                          {formatCurrency(inv.amount || 0)} ({formatBRDate(inv.due_date)})
                        </SelectItem>
                      )
                    })}
                </SelectContent>
              </Select>
            </div>

            {selectedInvoiceToLink && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs space-y-1 text-slate-700">
                {(() => {
                  const target = allInvoices.find((i) => i.id === selectedInvoiceToLink)
                  if (!target) return null
                  const isDiffClient = target.client_id !== (clientId || contract?.client_id)
                  return (
                    <>
                      <p className="font-semibold text-blue-950">Detalhes da fatura selecionada:</p>
                      <p>
                        • Cliente:{' '}
                        <strong>{target.expand?.client_id?.name || 'Não identificado'}</strong>
                      </p>
                      <p>
                        • Valor: <strong>{formatCurrency(target.amount || 0)}</strong>
                      </p>
                      <p>
                        • Vencimento: <strong>{formatBRDate(target.due_date)}</strong>
                      </p>
                      <p>
                        • Status: <strong>{target.status}</strong>
                      </p>
                      {target.contract_id && target.contract_id !== id && (
                        <p className="text-amber-700 font-semibold pt-1">
                          ⚠️ Atenção: Esta fatura atualmente está vinculada a outro contrato. Ao
                          confirmar, o vínculo anterior será substituído por este contrato.
                        </p>
                      )}
                      {isDiffClient && (
                        <p className="text-rose-700 font-semibold pt-1">
                          ⚠️ Aviso de segurança: O cliente da fatura difere do cliente deste
                          contrato. O vínculo será realizado conforme solicitado manualmente.
                        </p>
                      )}
                    </>
                  )
                })()}
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsLinkingModalOpen(false)}
                disabled={linkingLoading}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={handleManualLinkInvoice}
                disabled={!selectedInvoiceToLink || linkingLoading}
                className="bg-blue-700 hover:bg-blue-800 text-white font-medium"
              >
                {linkingLoading ? 'Vinculando...' : 'Confirmar Vínculo'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: Sugestões Automáticas de Faturas */}
      <Dialog open={isAutoSuggestModalOpen} onOpenChange={setIsAutoSuggestModalOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-900 font-bold">
              <Sparkles className="w-5 h-5 text-purple-600" />
              Faturas Compatíveis Sugeridas
            </DialogTitle>
            <DialogDescription>
              Localizamos faturas do mesmo cliente com valor e características correspondentes a
              este contrato. Você pode revisar e confirmar uma por uma.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 max-h-96 overflow-y-auto">
            {suggestedInvoices.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Nenhuma fatura compatível pendente de vínculo foi encontrada para este cliente.
              </p>
            ) : (
              suggestedInvoices.map((inv) => {
                const cAmount = Number(grandTotal) || Number(monthlyFee) || 0
                const isExactAmount = Math.abs((inv.amount || 0) - cAmount) < 0.01
                const items = parseItems(inv.items)
                const label = items[0]?.name || inv.invoice_number || 'Fatura de Honorários'

                return (
                  <div
                    key={inv.id}
                    className="p-3.5 border rounded-lg bg-purple-50/40 border-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-slate-900">{label}</span>
                        {isExactAmount && (
                          <Badge className="bg-purple-100 text-purple-800 border-purple-300 text-[10px]">
                            Valor Exato
                          </Badge>
                        )}
                        {!inv.contract_id && (
                          <Badge
                            variant="outline"
                            className="text-[10px] bg-slate-100 text-slate-600"
                          >
                            Sem contrato
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        Valor: <strong>{formatCurrency(inv.amount || 0)}</strong> • Vencimento:{' '}
                        <strong>{formatBRDate(inv.due_date)}</strong> • Status: {inv.status}
                      </p>
                    </div>

                    <Button
                      size="sm"
                      onClick={() => handleApplySuggestedLink(inv)}
                      className="bg-purple-700 hover:bg-purple-800 text-white text-xs whitespace-nowrap self-end sm:self-center"
                    >
                      <CheckCheck className="w-3.5 h-3.5 mr-1" />
                      Vincular a este Contrato
                    </Button>
                  </div>
                )
              })
            )}
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsAutoSuggestModalOpen(false)}
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Criar Fatura a partir deste Contrato */}
      <Dialog open={isCreateInvoiceModalOpen} onOpenChange={setIsCreateInvoiceModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-900 font-bold">
              <Receipt className="w-5 h-5 text-blue-700" />
              Criar Nova Fatura do Contrato
            </DialogTitle>
            <DialogDescription>
              Gere uma fatura já vinculada diretamente a este contrato e ao cliente.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateNewInvoiceForContract} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">Descrição da Fatura *</Label>
              <Input
                required
                value={newInvDesc}
                onChange={(e) => setNewInvDesc(e.target.value)}
                placeholder="Ex: Honorários Contratuais - Competência 04/2025"
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Valor (R$) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={newInvAmount || ''}
                  onChange={(e) => setNewInvAmount(Number(e.target.value))}
                  placeholder="0,00"
                  className="text-xs font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Vencimento *</Label>
                <Input
                  type="date"
                  required
                  value={newInvDueDate}
                  onChange={(e) => setNewInvDueDate(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>

            <DialogFooter className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateInvoiceModalOpen(false)}
                disabled={linkingLoading}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={linkingLoading}
                className="bg-blue-700 hover:bg-blue-800 text-white font-medium"
              >
                {linkingLoading ? 'Criando...' : 'Gerar e Vincular'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Cadastrar Novo Serviço no Catálogo Inline */}
      <Dialog open={isNewServiceModalOpen} onOpenChange={setIsNewServiceModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-900 font-bold">
              <Layers className="w-5 h-5 text-blue-700" />
              Cadastrar Novo Serviço
            </DialogTitle>
            <DialogDescription>
              Este serviço será adicionado ao catálogo global e vinculado automaticamente a este
              contrato.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateNewServiceInline} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="s-name" className="text-xs font-semibold text-slate-700">
                Nome do Serviço *
              </Label>
              <Input
                id="s-name"
                required
                value={newServiceName}
                onChange={(e) => setNewServiceName(e.target.value)}
                placeholder="Ex: Auditoria e Perícia Contábil"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="s-desc" className="text-xs font-semibold text-slate-700">
                Descrição
              </Label>
              <Textarea
                id="s-desc"
                rows={2}
                value={newServiceDesc}
                onChange={(e) => setNewServiceDesc(e.target.value)}
                placeholder="Ex: Revisão analítica e perícia técnica de balanços..."
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="s-price" className="text-xs font-semibold text-slate-700">
                Preço Padrão (R$)
              </Label>
              <Input
                id="s-price"
                type="number"
                step="0.01"
                min="0"
                value={newServicePrice || ''}
                onChange={(e) => setNewServicePrice(Number(e.target.value))}
                placeholder="0,00"
              />
            </div>

            <DialogFooter className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsNewServiceModalOpen(false)}
                disabled={creatingService}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={creatingService}
                className="bg-blue-700 hover:bg-blue-800 text-white font-medium"
              >
                {creatingService ? 'Cadastrando...' : 'Salvar e Vincular ao Contrato'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
