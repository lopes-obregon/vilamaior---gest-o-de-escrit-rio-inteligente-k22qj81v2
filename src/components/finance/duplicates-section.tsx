import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ListLoading, ListError, ListEmpty } from '@/components/list-state'
import {
  getPendingDuplicateGroups,
  discardDuplicateTransactions,
  formatCompetencyLabel,
  type DuplicateGroup,
} from '@/services/duplicate-transactions'
import type { Transaction } from '@/services/transactions'
import { formatBRDate } from '@/lib/date-utils'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { useAuth } from '@/hooks/use-auth'
import { exportToCsv, type ExportColumn } from '@/lib/export-utils'
import { toast } from 'sonner'
import {
  Copy,
  Download,
  Trash2,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const fmtBRL = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

interface Props {
  transactions: Transaction[]
  onReload: () => void
}

const backupColumns: ExportColumn<Transaction>[] = [
  { header: 'ID', key: 'id' },
  { header: 'Descrição', key: 'description' },
  {
    header: 'Valor',
    format: (t) =>
      new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(t.amount),
  },
  { header: 'Vencimento', format: (t) => formatBRDate(t.date) },
  {
    header: 'Conta',
    format: (t) =>
      t.account_type === 'pessoal'
        ? 'Pessoal'
        : t.account_type === 'pj'
          ? 'PJ'
          : 'Sem classificação',
  },
  { header: 'Tipo', format: (t) => (t.type === 'entrada' ? 'Entrada' : 'Saída') },
  { header: 'Status', format: (t) => (t.is_active === false ? 'Desativada' : 'Ativa') },
  { header: 'Criado em', format: (t) => formatBRDate(t.created) },
]

export function DuplicatesSection({ transactions, onReload }: Props) {
  const { canEditFinancial, user } = useAuth()
  const [groups, setGroups] = useState<DuplicateGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** selected[groupId] = Set de ids marcados para descarte */
  const [selected, setSelected] = useState<Record<string, Set<string>>>({})
  const [discarding, setDiscarding] = useState(false)
  const [confirmGroup, setConfirmGroup] = useState<DuplicateGroup | null>(null)
  const [confirmAllOpen, setConfirmAllOpen] = useState(false)
  const [confirmAllText, setConfirmAllText] = useState('')
  /** ids já exportados em backup nesta sessão */
  const [backedUpIds, setBackedUpIds] = useState<Set<string>>(new Set())
  /** Filtro opcional de competência (YYYY-MM); vazio = todas. */
  const [competencyFilter, setCompetencyFilter] = useState('')
  /** U5: paginação de grupos (a tela chegou a ter 140+ grupos e travava) */
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 20

  // Regra M0: apenas Proprietário (admin) e Contador executam descartes;
  // Operacional e demais perfis só visualizam.
  const canDiscard = canEditFinancial

  useEffect(() => {
    refresh()
  }, [])

  const refresh = async () => {
    setLoading(true)
    setError(null)
    try {
      const gs = await getPendingDuplicateGroups()
      setGroups(gs)
      // Mantém apenas seleções ainda válidas (registro deixou de existir/pendurar)
      const validIds = new Set(gs.flatMap((g) => g.records.map((r) => r.id)))
      setSelected((prev) => {
        const next: Record<string, Set<string>> = {}
        for (const [gid, ids] of Object.entries(prev)) {
          const filtered = new Set(Array.from(ids).filter((id) => validIds.has(id)))
          if (filtered.size > 0) next[gid] = filtered
        }
        return next
      })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const toggle = (groupId: string, id: string) => {
    setSelected((prev) => {
      const cur = new Set(prev[groupId] || [])
      if (cur.has(id)) cur.delete(id)
      else cur.add(id)
      return { ...prev, [groupId]: cur }
    })
  }

  const applySuggestion = (g: DuplicateGroup) => {
    setSelected((prev) => ({ ...prev, [g.key]: new Set(g.suggestedDiscardIds) }))
  }

  const clearSelection = (groupId: string) => {
    setSelected((prev) => ({ ...prev, [groupId]: new Set() }))
  }

  const selectedIdsIn = (g: DuplicateGroup): string[] => Array.from(selected[g.key] || [])
  const totalSelected = useMemo(
    () => Object.values(selected).reduce((acc, s) => acc + s.size, 0),
    [selected],
  )
  const groupsWithSelection = useMemo(
    () => groups.filter((g) => (selected[g.key]?.size || 0) > 0),
    [groups, selected],
  )
  const availableCompetencies = useMemo(
    () =>
      Array.from(new Set(groups.map((g) => g.competency)))
        .sort()
        .reverse(),
    [groups],
  )
  const filteredGroups = useMemo(
    () => (competencyFilter ? groups.filter((g) => g.competency === competencyFilter) : groups),
    [groups, competencyFilter],
  )
  const totalGroupPages = Math.max(1, Math.ceil(filteredGroups.length / PAGE_SIZE))
  const safePage = Math.min(page, totalGroupPages)
  const visibleGroups = useMemo(
    () => filteredGroups.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredGroups, safePage],
  )
  const totalSelectedAmount = useMemo(() => {
    let sum = 0
    for (const g of groupsWithSelection) {
      for (const id of selected[g.key]) {
        const rec = g.records.find((r) => r.id === id)
        if (rec) sum += Math.abs(Number(rec.amount) || 0)
      }
    }
    return sum
  }, [groupsWithSelection, selected])

  /** Exporta backup CSV das selecionadas (e marca como "backup feito" na sessão). */
  const exportBackup = (ids: string[]) => {
    if (ids.length === 0) {
      toast.error('Nada selecionado para exportar.')
      return
    }
    const rows: Transaction[] = []
    for (const g of groups) {
      for (const r of g.records) {
        if (ids.includes(r.id)) rows.push(r)
      }
    }
    exportToCsv(`backup_duplicatas_${new Date().toISOString().slice(0, 10)}`, backupColumns, rows)
    setBackedUpIds((prev) => new Set([...prev, ...ids]))
    toast.success(`Backup CSV baixado: ${rows.length} registro(s).`)
  }

  const exportAllSelectedBackup = () => {
    const ids = groupsWithSelection.flatMap((g) => selectedIdsIn(g))
    exportBackup(ids)
  }

  const handleDiscardGroup = (g: DuplicateGroup) => {
    const ids = selectedIdsIn(g)
    if (ids.length === 0) {
      toast.error('Marque pelo menos uma cópia para descartar.')
      return
    }
    if (!backedUpIds.has(g.key)) {
      // Exige backup antes do descarte quando o grupo tem seleção e ainda não foi baixado.
      if (
        !window.confirm(
          'Baixar backup primeiro: exporte o CSV das selecionadas antes de descartar.',
        )
      ) {
        return
      }
      exportBackup(ids)
      return
    }
    setConfirmGroup(g)
  }

  const runDiscardGroup = async () => {
    if (!confirmGroup) return
    setDiscarding(true)
    try {
      const ids = selectedIdsIn(confirmGroup)
      const res = await discardDuplicateTransactions(ids, 'Duplicata pendente')
      if (res.errors.length > 0) {
        toast.error(
          `${res.discarded} descartada(s), ${res.errors.length} falha(s): ${res.errors[0].error}`,
        )
      } else {
        toast.success(`${res.discarded} transação(ões) descartada(s).`)
      }
      setConfirmGroup(null)
      setBackedUpIds((prev) => {
        const next = new Set(prev)
        for (const id of ids) next.delete(id)
        return next
      })
      clearSelection(confirmGroup.key)
      await refresh()
      onReload() // dashboard e pendências reagem imediatamente
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setDiscarding(false)
    }
  }

  const handleDiscardAll = async () => {
    if (!canDiscard) {
      toast.error('Seu perfil não tem permissão para executar descartes.')
      return
    }
    const all = groupsWithSelection.flatMap((g) => selectedIdsIn(g))
    const res = await discardDuplicateTransactions(all, 'Duplicata pendente (lote revisado)')
    if (res.errors.length > 0) {
      toast.error(`${res.discarded} descartada(s), ${res.errors.length} falha(s).`)
    } else {
      toast.success(`${res.discarded} transação(ões) descartada(s) em lote.`)
    }
    setConfirmAllOpen(false)
    setConfirmAllText('')
    setBackedUpIds(new Set())
    setSelected({})
    await refresh()
    onReload()
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <ListLoading />
      </div>
    )
  }
  if (error) {
    return <ListError message={error} onRetry={refresh} />
  }
  if (groups.length === 0) {
    return <ListEmpty message="Nenhum grupo de duplicatas pendentes encontrado. Tudo limpo!" />
  }

  const competenciesWithSelection = new Set(groupsWithSelection.map((g) => g.competency))

  // Paginação: reinicia para a última página válida se o filtro mudar o total
  const handlePageChange = (next: number) => {
    setPage(Math.min(Math.max(1, next), totalGroupPages))
  }
  const startItem = filteredGroups.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1
  const endItem = Math.min(safePage * PAGE_SIZE, filteredGroups.length)

  const allSelectedIds = groupsWithSelection.flatMap((g) => selectedIdsIn(g))
  const totalBackupPending = allSelectedIds.filter((id) => !backedUpIds.has(id)).length

  return (
    <div className="space-y-4">
      {/* Barra de ações */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="text-sm text-slate-700">
          <p className="font-semibold">
            {filteredGroups.length} grupo(s) de duplicatas
            {totalGroupPages > 1 && filteredGroups.length !== visibleGroups.length
              ? ` (exibindo ${startItem}–${endItem})`
              : ''}
            {competencyFilter ? ` (competência ${formatCompetencyLabel(competencyFilter)})` : ''}
            {' • '}
            {totalSelected} selecionada(s) para descarte
          </p>
          <p className="text-xs text-slate-500">
            Grupos agrupados por conta + competência (mês de referência) — nenhum grupo mistura
            meses diferentes. Nada é excluído: os registros ficam apenas desativados e saem do
            quadro de pendências.
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={competencyFilter}
            onChange={(e) => setCompetencyFilter(e.target.value)}
            className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm"
            aria-label="Filtrar por competência"
          >
            <option value="">Todas as competências</option>
            {availableCompetencies.map((c) => (
              <option key={c} value={c}>
                {formatCompetencyLabel(c)}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
            <RefreshCw className="w-4 h-4 mr-1" /> Atualizar
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={exportAllSelectedBackup}
            disabled={totalSelected === 0}
          >
            <Download className="w-4 h-4 mr-1" /> Exportar backup (CSV)
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={!canDiscard || totalSelected === 0 || totalBackupPending > 0}
            onClick={() => setConfirmAllOpen(true)}
            title={
              !canDiscard
                ? 'Seu perfil não pode executar descartes'
                : totalBackupPending > 0
                  ? 'Baixe o backup CSV antes de descartar'
                  : 'Descartar todas as selecionadas'
            }
          >
            <Trash2 className="w-4 h-4 mr-1" /> Descartar selecionadas de todos os grupos
          </Button>
        </div>
      </div>

      {!canDiscard && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
          <ShieldCheck className="inline w-3 h-3 mr-1" />
          Seu perfil pode visualizar, mas não executar descartes.
        </p>
      )}

      {/* Lista de grupos */}
      <div className="space-y-3">
        {visibleGroups.map((g) => {
          const sel = selectedIdsIn(g)
          const hasBackup = backedUpIds.has(g.key)
          return (
            <Card key={g.key} className="overflow-hidden">
              <CardContent className="p-0">
                <div className="p-4 border-b border-slate-100 bg-slate-50/60">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Copy className="w-4 h-4 text-slate-400 shrink-0" />
                        <h3 className="font-semibold text-slate-800 truncate">{g.description}</h3>
                        <Badge variant={g.accountLabel === 'PJ' ? 'default' : 'secondary'}>
                          {g.accountLabel}
                        </Badge>
                        <Badge variant={g.type === 'saida' ? 'destructive' : 'outline'}>
                          {g.type === 'saida' ? 'Saída' : 'Entrada'}
                        </Badge>
                        <Badge variant="outline">{g.records.length} cópias</Badge>
                        <Badge
                          variant="outline"
                          className={
                            competenciesWithSelection.has(g.competency)
                              ? 'border-sky-300 text-sky-700'
                              : ''
                          }
                        >
                          Competência: {formatCompetencyLabel(g.competency)}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Valor unitário: <strong>{fmtBRL(g.amount)}</strong> • Soma do grupo:{' '}
                        <strong>{fmtBRL(g.totalAmount)}</strong>
                        {' • '}
                        Sugestão: manter{' '}
                        <strong>
                          {formatBRDate(g.records.find((r) => r.id === g.keepId)?.created)}
                        </strong>
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      {g.suggestedDiscardIds.length > 0 && (
                        <Button variant="outline" size="sm" onClick={() => applySuggestion(g)}>
                          Aplicar sugestão
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={!canDiscard || sel.length === 0}
                        onClick={() => handleDiscardGroup(g)}
                      >
                        <Trash2 className="w-4 h-4 mr-1" /> Descartar
                      </Button>
                    </div>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {g.records.map((r) => {
                    const isKeep = r.id === g.keepId
                    const isSel = sel.includes(r.id)
                    return (
                      <div
                        key={r.id}
                        className={cn(
                          'flex items-center gap-3 px-4 py-2.5 text-sm',
                          isSel && 'bg-red-50/60',
                          isKeep && !isSel && 'bg-emerald-50/50',
                        )}
                      >
                        <Checkbox
                          checked={isSel}
                          onCheckedChange={() => toggle(g.key, r.id)}
                          disabled={isKeep || !canDiscard}
                          aria-label="Selecionar para descarte"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-slate-700 truncate">{r.description}</p>
                          <p className="text-xs text-slate-500">
                            Venc: {formatBRDate(r.date)} • Criado em: {formatBRDate(r.created)}
                            {r.expand?.created_by ? ` • por ${r.expand.created_by.name}` : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-semibold text-slate-700">
                            {fmtBRL(Math.abs(Number(r.amount) || 0))}
                          </p>
                          <Badge
                            variant={
                              isKeep ? 'default' : r.is_active === false ? 'secondary' : 'outline'
                            }
                            className="text-xs"
                          >
                            {isKeep
                              ? 'Manter (mais antiga)'
                              : r.is_active === false
                                ? 'Desativada'
                                : 'Ativa'}
                          </Badge>
                        </div>
                      </div>
                    )
                  })}
                </div>
                {sel.length > 0 && (
                  <div className="flex items-center justify-between gap-3 px-4 py-2 bg-slate-50 border-t border-slate-100 text-xs">
                    <span className="text-slate-600">
                      {sel.length} selecionada(s) •{' '}
                      {hasBackup ? 'backup já baixado ✓' : 'backup pendente'}
                    </span>
                    <div className="flex gap-2">
                      {!hasBackup && (
                        <Button variant="outline" size="sm" onClick={() => exportBackup(sel)}>
                          <Download className="w-3 h-3 mr-1" /> Baixar backup
                        </Button>
                      )}
                      <Button variant="ghost" size="sm" onClick={() => clearSelection(g.key)}>
                        Limpar seleção
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Paginação (U5): anterior / próxima + 'página X de Y' */}
      {totalGroupPages > 1 && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
          <p className="text-sm text-slate-600" aria-live="polite">
            Página <strong>{safePage}</strong> de <strong>{totalGroupPages}</strong> — {startItem}–
            {endItem} de {filteredGroups.length} grupo(s)
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handlePageChange(safePage - 1)}
              disabled={safePage <= 1}
              aria-label="Página anterior"
            >
              ← Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handlePageChange(safePage + 1)}
              disabled={safePage >= totalGroupPages}
              aria-label="Próxima página"
            >
              Próxima →
            </Button>
          </div>
        </div>
      )}

      {/* Confirmação de descarte do grupo */}
      <Dialog open={!!confirmGroup} onOpenChange={(v) => !v && setConfirmGroup(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" /> Confirmar descarte
            </DialogTitle>
            <DialogDescription>
              {confirmGroup && (
                <>
                  Competência <strong>{formatCompetencyLabel(confirmGroup.competency)}</strong> —
                  serão marcadas como <strong>inativas</strong> {selectedIdsIn(confirmGroup).length}{' '}
                  cópia(s) de <strong>{confirmGroup.description}</strong> (
                  {fmtBRL(confirmGroup.amount)} cada). Total liberado do quadro de pendências:{' '}
                  <strong>
                    {fmtBRL(
                      selectedIdsIn(confirmGroup).reduce((acc, id) => {
                        const r = confirmGroup.records.find((x) => x.id === id)
                        return acc + (Math.abs(Number(r?.amount)) || 0)
                      }, 0),
                    )}
                  </strong>
                  . Nada é excluído do banco — as cópias continuam consultáveis (desativadas) e a
                  ação será registrada na auditoria com seu usuário ({user?.email || 'autenticado'}
                  ).
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmGroup(null)} disabled={discarding}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={runDiscardGroup} disabled={discarding}>
              {discarding ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1 animate-spin" /> Descartando...
                </>
              ) : (
                'Descartar selecionadas'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Descarte em lote de todos os grupos */}
      <Dialog
        open={confirmAllOpen}
        onOpenChange={(v) => {
          if (!v) {
            setConfirmAllOpen(false)
            setConfirmAllText('')
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-500" /> Descarte em lote
            </DialogTitle>
            <DialogDescription>
              {allSelectedIds.length} registro(s) • {fmtBRL(totalSelectedAmount)}. Digite{' '}
              <strong>DESCARTAR</strong> para confirmar. Backup CSV já exportado nesta sessão.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Label htmlFor="confirm-bulk" className="text-sm text-slate-600">
              Confirmação
            </Label>
            <Input
              id="confirm-bulk"
              value={confirmAllText}
              onChange={(e) => setConfirmAllText(e.target.value)}
              placeholder="DESCARTAR"
              disabled={discarding}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setConfirmAllOpen(false)
                setConfirmAllText('')
              }}
              disabled={discarding}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={handleDiscardAll}
              disabled={discarding || confirmAllText.trim().toUpperCase() !== 'DESCARTAR'}
            >
              {discarding ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1 animate-spin" /> Descartando...
                </>
              ) : (
                'Descartar todas'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
