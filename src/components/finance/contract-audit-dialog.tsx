import { useState, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatBRDate, toYearMonth } from '@/lib/date-utils'
import { Search, Info, CheckCircle2, XCircle, FileText, Receipt } from 'lucide-react'
import type { Transaction } from '@/services/transactions'
import type { Invoice } from '@/services/invoices'
import type { Contract } from '@/services/contracts'
import type { ContractServiceItem } from '@/services/contract-services'

export type ContractAuditModalKind = 'ativos' | 'prevista' | 'registradas'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: ContractAuditModalKind | null
  users: any[]
  contracts?: Contract[]
  contractServices?: ContractServiceItem[]
  transactions?: Transaction[]
  invoices?: Invoice[]
  activeMonth?: string
}

export function ContractAuditDialog({
  open,
  onOpenChange,
  kind,
  users = [],
  contracts = [],
  contractServices = [],
  transactions = [],
  invoices = [],
  activeMonth,
}: Props) {
  const [search, setSearch] = useState('')
  const [filterPeriod, setFilterPeriod] = useState<string>('all')
  const [selectedCompMonth, setSelectedCompMonth] = useState<string>('all')
  const [originFilter, setOriginFilter] = useState<'all' | 'fatura' | 'manual'>('all')

  const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  // Mapa de serviços vinculados por contrato
  const servicesByContract = useMemo(() => {
    const map = new Map<string, Array<{ id: string; name: string; price: number }>>()
    for (const cs of contractServices || []) {
      if (!cs?.contract_id) continue
      const list = map.get(cs.contract_id) || []
      const serviceName = cs.custom_name || cs.expand?.service_id?.name || 'Serviço Contratado'
      const price =
        typeof cs.custom_price === 'number' && !isNaN(cs.custom_price)
          ? cs.custom_price
          : Number(cs.expand?.service_id?.default_price) || 0
      list.push({ id: cs.id, name: serviceName, price })
      map.set(cs.contract_id, list)
    }
    return map
  }, [contractServices])

  // Mapa de contratos por client_id (prioriza contrato ativo, mas registra o mais recente se não ativo)
  const contractByClientId = useMemo(() => {
    const map = new Map<string, Contract>()
    for (const c of contracts || []) {
      if (!c?.client_id) continue
      const existing = map.get(c.client_id)
      if (!existing || c.status === 'ativo' || existing.status !== 'ativo') {
        map.set(c.client_id, c)
      }
    }
    return map
  }, [contracts])

  // Contratos de clientes normalizados a partir de users (base canônica dos cards do ContractRevenues)
  const clientContractsList = useMemo(() => {
    const safeUsers = Array.isArray(users) ? users : []
    const now = new Date()
    return safeUsers
      .filter((u) => u && u.role === 'client')
      .map((u) => {
        const val = Number(u.contract_value) || 0
        const period = u.billing_period || 'mensal'
        const linkedContract = contractByClientId.get(u.id)

        // Se o cliente tem contrato formal vinculado, o status oficial é o do contrato formal
        const effectiveStatus = linkedContract
          ? linkedContract.status || 'rascunho'
          : u.contract_status || 'ativo'

        const billingDay = Number(u.contract_billing_day) || 5
        const services = linkedContract ? servicesByContract.get(linkedContract.id) || [] : []
        const servicesSum = services.reduce((acc, s) => acc + (s.price || 0), 0)

        // Se houver contrato formal com valor, usa o valor do contrato ou o do cliente se val > 0
        const contractBaseVal =
          Number(linkedContract?.value) || Number(linkedContract?.monthly_fee) || 0
        const finalValue =
          val > 0 ? val + servicesSum : contractBaseVal > 0 ? contractBaseVal + servicesSum : 0

        // Ajuste pela periodicidade
        let monthlyEquiv = finalValue
        if (period === 'anual') monthlyEquiv = finalValue / 12
        else if (period === 'trimestral') monthlyEquiv = finalValue / 3

        // Validação segura de vigência expirada
        let isExpired = false
        const endDateRaw = u.contract_end_date || linkedContract?.end_date
        if (endDateRaw && typeof endDateRaw === 'string' && endDateRaw.trim()) {
          const parsedEnd = new Date(endDateRaw)
          if (!isNaN(parsedEnd.getTime()) && parsedEnd < now) {
            isExpired = true
          }
        }

        const isActive = effectiveStatus === 'ativo' && finalValue > 0 && !isExpired

        let motivoExclusao = ''
        if (effectiveStatus === 'rascunho') {
          motivoExclusao = 'Contrato em rascunho (não vigente)'
        } else if (effectiveStatus !== 'ativo') {
          motivoExclusao = `Status ${effectiveStatus}`
        } else if (finalValue <= 0) {
          motivoExclusao = 'Valor zerado ou não informado'
        } else if (isExpired) {
          motivoExclusao = 'Vigência expirada'
        }

        return {
          id: u.id,
          name: u.name || 'Sem nome cadastrado',
          taxId: u.tax_id || '—',
          contractTitle: linkedContract?.title || `Contrato de Honorários`,
          contractId: linkedContract?.id || null,
          baseValue: val > 0 ? val : contractBaseVal,
          services,
          servicesSum,
          finalValue,
          monthlyEquiv,
          period,
          billingDay,
          status: effectiveStatus,
          isActive,
          motivoExclusao,
          startDate: u.contract_start_date || linkedContract?.start_date || '',
          endDate: u.contract_end_date || linkedContract?.end_date || '',
        }
      })
  }, [users, contractByClientId, servicesByContract])

  // Contratos Ativos (para a lista de Contratos Ativos e busca)
  const activeContracts = useMemo(
    () => clientContractsList.filter((c) => c.isActive),
    [clientContractsList],
  )

  // Contratos Filtrados para "Contratos Ativos"
  const filteredActiveContracts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return activeContracts.filter((c) => {
      if (filterPeriod !== 'all' && c.period !== filterPeriod) return false
      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        c.taxId.toLowerCase().includes(q) ||
        c.contractTitle.toLowerCase().includes(q) ||
        (c.contractId && c.contractId.toLowerCase().includes(q))
      )
    })
  }, [activeContracts, search, filterPeriod])

  // Itens para "Receita Mensal Prevista": divididos em incluídos e excluídos
  const forecastAuditData = useMemo(() => {
    const q = search.trim().toLowerCase()
    const all = clientContractsList.filter((c) => {
      if (filterPeriod !== 'all' && c.period !== filterPeriod) return false
      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        c.contractTitle.toLowerCase().includes(q) ||
        (c.contractId && c.contractId.toLowerCase().includes(q))
      )
    })

    const included = all.filter((c) => c.isActive)
    const excluded = all.filter((c) => !c.isActive)
    return { included, excluded }
  }, [clientContractsList, search, filterPeriod])

  // Dados para "Receita Registrada": cruzamento de faturas pagas e lançamentos manuais
  const registeredRevenues = useMemo(() => {
    const list: Array<{
      id: string
      date: string
      compMonth: string
      description: string
      origin: 'fatura' | 'manual'
      clientName: string
      docOrInvoice: string
      account: string
      category: string
      amount: number
    }> = []

    const safeTx = (transactions || []).filter(
      (t) => t && t.category_group === 'contract_revenue' && t.is_active !== false,
    )

    // Mapa de faturas para associar detalhes da fatura paga
    const invoiceByTxId = new Map<string, Invoice>()
    for (const inv of invoices || []) {
      if (inv?.transaction_id) {
        invoiceByTxId.set(inv.transaction_id, inv)
      }
    }

    for (const t of safeTx) {
      const inv = invoiceByTxId.get(t.id)
      const cleanDate = typeof t.date === 'string' ? t.date.trim() : ''
      const compMonth = cleanDate.length >= 7 ? toYearMonth(cleanDate) : '—'
      const amt = Number(t.amount) || 0

      if (inv) {
        list.push({
          id: t.id,
          date: cleanDate,
          compMonth,
          description: t.description || `Recebimento - Fatura ${inv.invoice_number || inv.id}`,
          origin: 'fatura',
          clientName: inv.expand?.client_id?.name || inv.expand?.group_id?.name || 'Cliente',
          docOrInvoice: inv.invoice_number || (inv.id ? `#${inv.id.slice(0, 8)}` : '—'),
          account: t.account_type === 'pj' ? 'PJ (Empresa)' : 'PF / Outra',
          category: t.category || 'Honorários',
          amount: amt,
        })
      } else {
        list.push({
          id: t.id,
          date: cleanDate,
          compMonth,
          description: t.description || 'Lançamento manual de receita',
          origin: 'manual',
          clientName: '—',
          docOrInvoice: 'Lançamento Manual',
          account:
            t.account_type === 'pj'
              ? 'PJ (Empresa)'
              : t.account_type === 'pessoal'
                ? 'PF (Pessoal)'
                : 'Padrão',
          category: t.category || 'Receita de Contrato',
          amount: amt,
        })
      }
    }

    return list
  }, [transactions, invoices])

  // Meses disponíveis para o filtro de competência
  const availableCompMonths = useMemo(() => {
    const set = new Set<string>()
    for (const r of registeredRevenues) {
      if (r.compMonth && r.compMonth !== '—') set.add(r.compMonth)
    }
    return Array.from(set).sort().reverse()
  }, [registeredRevenues])

  // Receitas registradas filtradas
  const filteredRegisteredRevenues = useMemo(() => {
    const q = search.trim().toLowerCase()
    return registeredRevenues.filter((r) => {
      if (originFilter !== 'all' && r.origin !== originFilter) return false
      if (selectedCompMonth !== 'all' && r.compMonth !== selectedCompMonth) return false
      if (!q) return true
      return (
        r.description.toLowerCase().includes(q) ||
        r.clientName.toLowerCase().includes(q) ||
        r.docOrInvoice.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      )
    })
  }, [registeredRevenues, originFilter, selectedCompMonth, search])

  // Totais
  const totalMonthlyActive = activeContracts.reduce((s, c) => s + c.monthlyEquiv, 0)
  const totalForecastIncluded = forecastAuditData.included.reduce((s, c) => s + c.monthlyEquiv, 0)
  const totalRegisteredFiltered = filteredRegisteredRevenues.reduce((s, r) => s + r.amount, 0)

  if (!kind) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-6 overflow-hidden">
        <DialogHeader className="pb-3 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2">
            {kind === 'ativos' && <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
            {kind === 'prevista' && <Info className="w-5 h-5 text-blue-600" />}
            {kind === 'registradas' && <Receipt className="w-5 h-5 text-teal-600" />}
            <DialogTitle className="text-lg font-bold text-slate-800">
              {kind === 'ativos' && 'Auditoria: Contratos de Clientes Ativos'}
              {kind === 'prevista' && 'Auditoria: Base de Cálculo da Receita Mensal Prevista'}
              {kind === 'registradas' && 'Auditoria: Detalhamento das Receitas Registradas'}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-slate-500">
            {kind === 'ativos' &&
              'Visão analítica dos contratos ativos que compõem a carteira do escritório, com serviços vinculados e valor mensal equivalente.'}
            {kind === 'prevista' &&
              'Demonstração transparente dos contratos considerados na projeção mensal (com periodicidade e serviços) e dos contratos excluídos com os motivos.'}
            {kind === 'registradas' &&
              'Lançamentos e faturas liquidadas que somaram o realizado, identificando a origem (fatura bancária paga ou lançamento manual).'}
          </DialogDescription>
        </DialogHeader>

        {/* Barra de Filtros */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-slate-100 shrink-0">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder={
                kind === 'registradas'
                  ? 'Buscar por cliente, descrição, fatura...'
                  : 'Buscar por cliente, CNPJ/CPF, contrato...'
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-8 text-xs"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {kind !== 'registradas' && (
              <Select value={filterPeriod} onValueChange={setFilterPeriod}>
                <SelectTrigger className="w-36 h-8 text-xs">
                  <SelectValue placeholder="Periodicidade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as Periodicidades</SelectItem>
                  <SelectItem value="mensal">Mensal</SelectItem>
                  <SelectItem value="trimestral">Trimestral</SelectItem>
                  <SelectItem value="anual">Anual</SelectItem>
                </SelectContent>
              </Select>
            )}

            {kind === 'registradas' && (
              <>
                <Select value={selectedCompMonth} onValueChange={setSelectedCompMonth}>
                  <SelectTrigger className="w-40 h-8 text-xs">
                    <SelectValue placeholder="Competência" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as Competências</SelectItem>
                    {availableCompMonths.map((m) => (
                      <SelectItem key={m} value={m}>
                        Mês {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={originFilter}
                  onValueChange={(v) => setOriginFilter(v as 'all' | 'fatura' | 'manual')}
                >
                  <SelectTrigger className="w-36 h-8 text-xs">
                    <SelectValue placeholder="Origem" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as Origens</SelectItem>
                    <SelectItem value="fatura">Faturas Pagas</SelectItem>
                    <SelectItem value="manual">Lançamento Manual</SelectItem>
                  </SelectContent>
                </Select>
              </>
            )}
          </div>
        </div>

        {/* Conteúdo scrollável */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1 py-2">
          {/* CASO 1: CONTRATOS ATIVOS */}
          {kind === 'ativos' && (
            <div className="rounded-lg border border-slate-200 overflow-hidden">
              <Table>
                <TableHeader className="bg-slate-50 sticky top-0">
                  <TableRow>
                    <TableHead className="font-semibold text-slate-700">Cliente</TableHead>
                    <TableHead className="font-semibold text-slate-700">Valor Base</TableHead>
                    <TableHead className="font-semibold text-slate-700">
                      Serviços Vinculados
                    </TableHead>
                    <TableHead className="font-semibold text-slate-700">Periodicidade</TableHead>
                    <TableHead className="font-semibold text-slate-700 text-right">
                      Mensal Equiv.
                    </TableHead>
                    <TableHead className="font-semibold text-slate-700 text-center">
                      Dia Cobrança
                    </TableHead>
                    <TableHead className="font-semibold text-slate-700 text-center">
                      Status
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredActiveContracts.map((c) => (
                    <TableRow key={c.id} className="hover:bg-slate-50/60">
                      <TableCell>
                        <div className="font-medium text-slate-800">{c.name}</div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {c.taxId || 'Sem CPF/CNPJ'} • {c.contractTitle}
                        </div>
                      </TableCell>
                      <TableCell className="text-slate-600 font-medium">
                        {fmt(c.baseValue)}
                      </TableCell>
                      <TableCell>
                        {c.services.length > 0 ? (
                          <div className="space-y-1">
                            {c.services.map((s) => (
                              <div
                                key={s.id}
                                className="text-xs text-slate-600 flex items-center justify-between gap-2 bg-slate-50 px-2 py-0.5 rounded border border-slate-200"
                              >
                                <span className="truncate max-w-[150px]">{s.name}</span>
                                <span className="font-semibold text-slate-700">{fmt(s.price)}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Padrão do contrato</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            c.period === 'anual'
                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                              : c.period === 'trimestral'
                                ? 'bg-sky-50 text-sky-700 border-sky-200'
                                : 'bg-blue-50 text-blue-700 border-blue-200'
                          }
                        >
                          {c.period.charAt(0).toUpperCase() + c.period.slice(1)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-bold text-emerald-700">
                        {fmt(c.monthlyEquiv)}
                      </TableCell>
                      <TableCell className="text-center text-slate-600 text-xs">
                        Dia {c.billingDay}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300">
                          Ativo
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredActiveContracts.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-slate-400 py-10">
                        Nenhum contrato ativo encontrado com os filtros aplicados.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {/* CASO 2: RECEITA MENSAL PREVISTA (INCLUÍDOS + EXCLUÍDOS) */}
          {kind === 'prevista' && (
            <div className="space-y-6">
              {/* Tabela de Contratos Considerados */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <h4 className="text-sm font-bold text-slate-800">
                      Contratos Considerados no Cálculo ({forecastAuditData.included.length})
                    </h4>
                  </div>
                  <span className="text-xs font-semibold text-emerald-700">
                    Soma: {fmt(totalForecastIncluded)}
                  </span>
                </div>

                <div className="rounded-lg border border-slate-200 overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead className="font-semibold text-slate-700">Cliente</TableHead>
                        <TableHead className="font-semibold text-slate-700">Valor Base</TableHead>
                        <TableHead className="font-semibold text-slate-700">
                          Serviços Adicionais
                        </TableHead>
                        <TableHead className="font-semibold text-slate-700">
                          Periodicidade / Ajuste
                        </TableHead>
                        <TableHead className="font-semibold text-slate-700 text-right">
                          Impacto Mensal
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {forecastAuditData.included.map((c) => {
                        const formula =
                          c.period === 'anual'
                            ? `${fmt(c.finalValue)} ÷ 12`
                            : c.period === 'trimestral'
                              ? `${fmt(c.finalValue)} ÷ 3`
                              : `${fmt(c.finalValue)} integral`
                        return (
                          <TableRow key={c.id} className="hover:bg-slate-50/60">
                            <TableCell>
                              <div className="font-medium text-slate-800">{c.name}</div>
                              <div className="text-[11px] text-slate-400 font-mono">
                                {c.contractTitle}
                              </div>
                            </TableCell>
                            <TableCell className="text-slate-600 font-medium">
                              {fmt(c.baseValue)}
                            </TableCell>
                            <TableCell>
                              {c.servicesSum > 0 ? (
                                <span className="font-semibold text-slate-700">
                                  +{fmt(c.servicesSum)} ({c.services.length} serv.)
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs">R$ 0,00</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="text-xs font-medium text-slate-700">
                                {c.period.charAt(0).toUpperCase() + c.period.slice(1)}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono">{formula}</div>
                            </TableCell>
                            <TableCell className="text-right font-bold text-blue-700">
                              {fmt(c.monthlyEquiv)}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                      {forecastAuditData.included.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center text-slate-400 py-6">
                            Nenhum contrato ativo alimentando a previsão.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Tabela de Contratos Excluídos com Motivo */}
              {forecastAuditData.excluded.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <div className="flex items-center gap-2">
                    <XCircle className="w-4 h-4 text-amber-600" />
                    <h4 className="text-sm font-bold text-slate-800">
                      Contratos Não Computados na Previsão ({forecastAuditData.excluded.length})
                    </h4>
                  </div>
                  <p className="text-xs text-slate-500">
                    Estes clientes/contratos estão cadastrados no sistema, mas não somam na receita
                    prevista pelo motivo indicado.
                  </p>

                  <div className="rounded-lg border border-amber-200 bg-amber-50/20 overflow-hidden">
                    <Table>
                      <TableHeader className="bg-amber-50/60">
                        <TableRow>
                          <TableHead className="font-semibold text-slate-700">Cliente</TableHead>
                          <TableHead className="font-semibold text-slate-700">
                            Valor Cadastrado
                          </TableHead>
                          <TableHead className="font-semibold text-slate-700">Status</TableHead>
                          <TableHead className="font-semibold text-slate-700">
                            Motivo da Exclusão
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {forecastAuditData.excluded.map((c) => (
                          <TableRow key={c.id}>
                            <TableCell className="font-medium text-slate-800">{c.name}</TableCell>
                            <TableCell className="text-slate-600">{fmt(c.finalValue)}</TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className="bg-slate-100 text-slate-600 border-slate-300"
                              >
                                {c.status || 'sem status'}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className="bg-amber-100 text-amber-800 border-amber-300 text-xs font-semibold"
                              >
                                {c.motivoExclusao || 'Inativo no sistema'}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CASO 3: RECEITAS REGISTRADAS */}
          {kind === 'registradas' && (
            <div className="rounded-lg border border-slate-200 overflow-hidden">
              <Table>
                <TableHeader className="bg-slate-50 sticky top-0">
                  <TableRow>
                    <TableHead className="font-semibold text-slate-700">Data / Quitação</TableHead>
                    <TableHead className="font-semibold text-slate-700">Descrição</TableHead>
                    <TableHead className="font-semibold text-slate-700">Origem</TableHead>
                    <TableHead className="font-semibold text-slate-700">
                      Cliente / Beneficiário
                    </TableHead>
                    <TableHead className="font-semibold text-slate-700">Conta / Contexto</TableHead>
                    <TableHead className="font-semibold text-slate-700 text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRegisteredRevenues.map((r) => (
                    <TableRow key={r.id} className="hover:bg-slate-50/60">
                      <TableCell className="text-slate-600 font-medium whitespace-nowrap">
                        {formatBRDate(r.date) || '—'}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-slate-800">{r.description}</div>
                        <div className="text-[11px] text-slate-400">Doc: {r.docOrInvoice}</div>
                      </TableCell>
                      <TableCell>
                        {r.origin === 'fatura' ? (
                          <Badge
                            variant="outline"
                            className="bg-emerald-50 text-emerald-800 border-emerald-300 gap-1 font-semibold"
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Fatura Paga
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="bg-blue-50 text-blue-800 border-blue-300 gap-1"
                          >
                            <FileText className="w-3 h-3 text-blue-600" /> Lançamento Manual
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-slate-700 font-medium">{r.clientName}</TableCell>
                      <TableCell className="text-xs text-slate-500">{r.account}</TableCell>
                      <TableCell className="text-right font-bold text-teal-700">
                        {fmt(r.amount)}
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredRegisteredRevenues.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-slate-400 py-10">
                        Nenhuma receita registrada encontrada para os critérios selecionados.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {/* Rodapé com Totalizador Idêntico ao Card */}
        <div className="pt-3 border-t border-slate-200 shrink-0 flex items-center justify-between bg-slate-50 px-4 py-3 rounded-lg mt-2">
          <div className="text-xs text-slate-500">
            {kind === 'ativos' && (
              <span>
                Total de <strong>{filteredActiveContracts.length}</strong> contratos ativos listados
              </span>
            )}
            {kind === 'prevista' && (
              <span>
                Total de <strong>{forecastAuditData.included.length}</strong> contratos considerados
              </span>
            )}
            {kind === 'registradas' && (
              <span>
                Total de <strong>{filteredRegisteredRevenues.length}</strong> receitas registradas
                exibidas
              </span>
            )}
          </div>

          <div className="text-right">
            <span className="text-xs text-slate-500 mr-2 font-medium">Total Consolidado:</span>
            <span
              className={`text-lg font-bold ${
                kind === 'ativos'
                  ? 'text-emerald-700'
                  : kind === 'prevista'
                    ? 'text-blue-700'
                    : 'text-teal-700'
              }`}
            >
              {kind === 'ativos' && fmt(totalMonthlyActive)}
              {kind === 'prevista' && fmt(totalForecastIncluded)}
              {kind === 'registradas' && fmt(totalRegisteredFiltered)}
            </span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
