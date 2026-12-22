import { useState } from 'react'
import { Printer, Download, FileText, Building2, User, Settings2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  type ContractDocumentData,
  type ContractorInfo,
  markdownToContractHtml,
  printContractDocument,
  downloadContractDocument,
} from '@/lib/contract-document'
import { toast } from 'sonner'
import { OFFICE_TIMEZONE } from '@/lib/timezone'
import { OfficeSettingsDialog } from '@/components/office-settings-dialog'
import { getEscritorioTaxId, type Escritorio } from '@/services/escritorios'
import { detectUnfilledPlaceholders } from '@/services/contract-templates'

interface ContractPrintDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  contractData: ContractDocumentData
  onContractorChange?: (contractor: ContractorInfo) => void
  officeSettings?: Escritorio | null
  currentUser?: { name: string; tax_id?: string; email?: string } | null
  onOfficeSaved?: (settings: Escritorio) => void
}

export function ContractPrintDialog({
  open,
  onOpenChange,
  contractData,
  onContractorChange,
  officeSettings,
  currentUser,
  onOfficeSaved,
}: ContractPrintDialogProps) {
  const [downloading, setDownloading] = useState(false)
  const [isOfficeModalOpen, setIsOfficeModalOpen] = useState(false)

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(val || 0)

  const formatDateBR = (dateStr?: string) => {
    if (!dateStr) return 'A definir'
    try {
      const parts = dateStr.slice(0, 10).split('-')
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`
      }
      return new Date(dateStr).toLocaleDateString('pt-BR', { timeZone: OFFICE_TIMEZONE })
    } catch {
      return dateStr
    }
  }

  // Bloqueio P10 (item 2 do mapa): minuta com {{placeholders}} não preenchidos
  // NUNCA sai do sistema — avisa em português QUAL variável falta.
  const unfilled = detectUnfilledPlaceholders(contractData.templateContent || '')
  const checkPlaceholdersBeforeDocument = (): boolean => {
    if (unfilled.length === 0) return true
    toast.error(
      `Impressão/download bloqueado: a minuta contém variável(veis) não preenchida(s): ${unfilled
        .map((p) => `{{${p}}}`)
        .join(', ')}. Preencha os dados faltantes antes de gerar o documento.`,
    )
    return false
  }

  const handlePrint = () => {
    if (!checkPlaceholdersBeforeDocument()) return
    try {
      printContractDocument(contractData)
      toast.success('Janela de impressão aberta! Você pode imprimir ou "Salvar como PDF".')
    } catch (err) {
      toast.error('Erro ao abrir diálogo de impressão')
    }
  }

  const handleDownload = () => {
    if (!checkPlaceholdersBeforeDocument()) return
    try {
      setDownloading(true)
      downloadContractDocument(contractData)
      toast.success(
        'Documento do contrato baixado com sucesso! Você também pode imprimir/salvar em PDF.',
      )
    } catch (err) {
      toast.error('Erro ao baixar documento')
    } finally {
      setTimeout(() => setDownloading(false), 500)
    }
  }

  const hasMinuta = Boolean(
    contractData.templateContent && contractData.templateContent.trim().length > 15,
  )

  const renderedMinuta = hasMinuta ? markdownToContractHtml(contractData.templateContent || '') : ''

  const todayBR = new Date().toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: OFFICE_TIMEZONE,
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-slate-100 border-slate-300">
        <DialogHeader className="p-4 sm:p-5 bg-white border-b border-slate-200 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-700" />
                Pré-visualização do Contrato para Impressão / Envio
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-0.5">
                Verifique o layout pronto para impressão em papel A4 ou download do documento para
                seu cliente.
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownload}
                disabled={downloading}
                className="text-slate-700 border-slate-300 hover:bg-slate-100 text-xs font-semibold shadow-xs"
              >
                <Download className="w-3.5 h-3.5 mr-1.5 text-blue-700" />
                Baixar Arquivo
              </Button>
              <Button
                size="sm"
                onClick={handlePrint}
                className="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold shadow-xs"
              >
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                Imprimir / Salvar em PDF
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Quick Selection Toolbar for Identification */}
        {(onContractorChange || officeSettings || currentUser) && (
          <div className="px-5 py-2.5 bg-blue-50/80 border-b border-blue-100 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-blue-700" />
              <span className="font-semibold text-blue-950">
                Identificação da CONTRATADA no documento:
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {onContractorChange && (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (officeSettings) {
                        onContractorChange({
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
                        })
                        toast.success('Identificação alterada para: Dados do Escritório')
                      }
                    }}
                    className="h-7 text-[11px] bg-white border-blue-200 text-blue-800 hover:bg-blue-100 font-medium"
                  >
                    <Building2 className="w-3 h-3 mr-1 text-blue-600" />
                    Usar Escritório
                  </Button>

                  {currentUser?.name && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        onContractorChange({
                          name: currentUser.name,
                          docType: currentUser.tax_id?.length === 18 ? 'CNPJ' : 'CPF',
                          taxId: currentUser.tax_id || '',
                          email: currentUser.email,
                        })
                        toast.success(`Identificação alterada para: ${currentUser.name}`)
                      }}
                      className="h-7 text-[11px] bg-white border-blue-200 text-blue-800 hover:bg-blue-100 font-medium"
                    >
                      <User className="w-3 h-3 mr-1 text-blue-600" />
                      Usar Meu Usuário ({currentUser.name.split(' ')[0]})
                    </Button>
                  )}
                </div>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsOfficeModalOpen(true)}
                className="h-7 text-[11px] text-blue-700 hover:text-blue-900 hover:bg-blue-100/70 underline p-1 font-medium"
              >
                Editar Dados do Escritório
              </Button>
            </div>
          </div>
        )}

        {/* Scrollable Document Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex justify-center bg-slate-200/60">
          <div className="w-full max-w-[800px] bg-white rounded-lg shadow-md border border-slate-300/80 p-8 sm:p-10 text-slate-900 space-y-6">
            {/* Header / Topo */}
            <div className="border-b-2 border-blue-900 pb-4 flex justify-between items-start gap-4">
              <div className="space-y-1">
                <span className="text-[10px] font-bold tracking-wider text-blue-800 uppercase block">
                  Documento Contratual • Gestor Office
                </span>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight">
                  {contractData.title || 'Contrato de Prestação de Serviços'}
                </h1>
                <p className="text-xs text-slate-600 flex items-center gap-1">
                  Cliente: <strong className="text-slate-900">{contractData.clientName}</strong>
                  {contractData.clientTaxId && (
                    <span className="text-slate-500"> • CPF/CNPJ: {contractData.clientTaxId}</span>
                  )}
                </p>
              </div>
              <Badge
                variant="outline"
                className="capitalize bg-blue-50 text-blue-800 border-blue-200 font-bold text-xs"
              >
                Status: {contractData.status}
              </Badge>
            </div>

            {/* 1. Dados e Vigência */}
            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-blue-900 border-b border-slate-200 pb-1">
                1. Dados do Contrato e Vigência
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs">
                <div>
                  <span className="text-[10px] font-semibold text-slate-500 uppercase block">
                    Contratante (Cliente)
                  </span>
                  <span className="font-bold text-slate-900">{contractData.clientName}</span>
                  {contractData.clientTaxId && (
                    <p className="text-[11px] text-slate-600">
                      CPF/CNPJ: {contractData.clientTaxId}
                    </p>
                  )}
                  {contractData.clientEmail && (
                    <p className="text-[11px] text-slate-600">E-mail: {contractData.clientEmail}</p>
                  )}
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-500 uppercase block">
                    Periodicidade da Cobrança
                  </span>
                  <span className="font-bold text-slate-900 capitalize">
                    {contractData.billingPeriod}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-500 uppercase block">
                    Início da Vigência
                  </span>
                  <span className="font-medium text-slate-800">
                    {formatDateBR(contractData.startDate)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-500 uppercase block">
                    Término da Vigência
                  </span>
                  <span className="font-medium text-slate-800">
                    {contractData.endDate
                      ? formatDateBR(contractData.endDate)
                      : 'Indeterminado (Renovação Automática)'}
                  </span>
                </div>
              </div>
            </div>

            {/* 2. Serviços Contratados */}
            {contractData.services.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-blue-900 border-b border-slate-200 pb-1">
                  2. Serviços Contratados e Escopo
                </h2>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold text-[11px] uppercase">
                        <th className="py-2 px-3 text-center w-10">#</th>
                        <th className="py-2 px-3 text-left">Descrição do Serviço</th>
                        <th className="py-2 px-3 text-right w-32">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {contractData.services.map((s, idx) => (
                        <tr key={s.id || idx} className="hover:bg-slate-50/50">
                          <td className="py-2 px-3 text-center text-slate-500">{idx + 1}</td>
                          <td className="py-2 px-3">
                            <span className="font-semibold text-slate-900 block">{s.name}</span>
                            {s.description && (
                              <span className="text-[11px] text-slate-500 block">
                                {s.description}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-slate-900">
                            {formatCurrency(s.price)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 3. Resumo Financeiro / Honorários */}
            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-blue-900 border-b border-slate-200 pb-1">
                {contractData.services.length > 0 ? '3' : '2'}. Honorários e Condições de Pagamento
              </h2>
              <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs space-y-1.5">
                <div className="flex justify-between py-1 border-b border-slate-200 text-slate-700">
                  <span>Honorário Base ({contractData.billingPeriod}):</span>
                  <span className="font-semibold">{formatCurrency(contractData.monthlyFee)}</span>
                </div>
                {contractData.services.length > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200 text-slate-700">
                    <span>Serviços Adicionais ({contractData.services.length}):</span>
                    <span className="font-semibold">
                      {formatCurrency(contractData.servicesTotal)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-2 text-sm font-black text-blue-900">
                  <span>VALOR TOTAL DO CONTRATO ({contractData.billingPeriod.toUpperCase()}):</span>
                  <span>{formatCurrency(contractData.grandTotal)}</span>
                </div>
              </div>
            </div>

            {/* 4. Minuta Completa ou Cláusulas */}
            {hasMinuta ? (
              <div className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-blue-900 border-b border-slate-200 pb-1 flex items-center justify-between">
                  <span>
                    {contractData.services.length > 0 ? '4' : '3'}. Termos e Cláusulas Contratuais
                  </span>
                  <span className="text-[10px] font-normal text-slate-400 lowercase">
                    (modelo estruturado)
                  </span>
                </h2>
                <div
                  className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-xs leading-relaxed text-slate-800 space-y-2"
                  dangerouslySetInnerHTML={{ __html: renderedMinuta }}
                />
              </div>
            ) : contractData.clauses ? (
              <div className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-blue-900 border-b border-slate-200 pb-1">
                  {contractData.services.length > 0 ? '4' : '3'}. Cláusulas Especiais e Disposições
                </h2>
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                  {contractData.clauses}
                </div>
              </div>
            ) : null}

            {/* 5. Assinaturas */}
            <div className="pt-8 space-y-8">
              <p className="text-[11px] text-center text-slate-500">
                E, por estarem assim justos e contratados, as partes formalizam o presente
                instrumento.
              </p>
              <div className="grid grid-cols-2 gap-8 pt-4">
                <div className="text-center">
                  <div className="border-t border-slate-900 mb-1.5 w-4/5 mx-auto"></div>
                  <p className="text-xs font-bold text-slate-900">
                    {contractData.contractor?.name || 'Escritório Contábil & Financeiro'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    CONTRATADA
                    {contractData.contractor?.taxId
                      ? ` • ${contractData.contractor.docType || 'DOC'}: ${contractData.contractor.taxId}`
                      : ''}
                  </p>
                </div>
                <div className="text-center">
                  <div className="border-t border-slate-900 mb-1.5 w-4/5 mx-auto"></div>
                  <p className="text-xs font-bold text-slate-900">{contractData.clientName}</p>
                  <p className="text-[11px] text-slate-500">
                    CONTRATANTE {contractData.clientTaxId ? `(${contractData.clientTaxId})` : ''}
                  </p>
                </div>
              </div>
            </div>

            {/* Rodapé da folha */}
            <div className="border-t border-slate-200 pt-3 flex justify-between items-center text-[10px] text-slate-400">
              <span>Emitido em: {todayBR} • Gestor Office</span>
              <span>Documento Oficial de Contrato</span>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <DialogFooter className="p-4 bg-white border-t border-slate-200 flex flex-row items-center justify-between shrink-0">
          <span className="text-xs text-slate-500 hidden sm:inline">
            Dica: Ao clicar em "Imprimir / Salvar em PDF", escolha o destino "Salvar como PDF" no
            navegador.
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownload}
              disabled={downloading}
              className="text-slate-700"
            >
              <Download className="w-3.5 h-3.5 mr-1 text-blue-700" />
              Baixar Contrato
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handlePrint}
              className="bg-blue-700 hover:bg-blue-800 text-white"
            >
              <Printer className="w-3.5 h-3.5 mr-1" />
              Imprimir Contrato
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>

      <OfficeSettingsDialog
        open={isOfficeModalOpen}
        onOpenChange={setIsOfficeModalOpen}
        onSaved={(newSettings) => {
          onOfficeSaved?.(newSettings)
          if (onContractorChange) {
            onContractorChange({
              name: newSettings?.nome || 'Escritório Contábil & Financeiro',
              docType: newSettings?.doc_type || 'CNPJ',
              taxId: getEscritorioTaxId(newSettings),
              email: newSettings?.email,
              phone: newSettings?.telefone,
              address: newSettings?.endereco_logradouro,
              cityState:
                [newSettings?.endereco_cidade, newSettings?.endereco_uf]
                  .filter(Boolean)
                  .join(' - ') || undefined,
              representativeName: newSettings?.representante_nome,
              representativeRole: newSettings?.representante_cargo,
            })
          }
        }}
      />
    </Dialog>
  )
}
