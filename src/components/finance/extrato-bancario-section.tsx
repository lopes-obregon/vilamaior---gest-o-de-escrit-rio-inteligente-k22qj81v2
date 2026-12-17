/**
 * FASE 2 — Aba "Extrato Bancário" do Financeiro.
 * Importa OFX/CSV, dedupe por source_hash (migration 0132), conciliação manual
 * com transações existentes (coleção transactions). Não toca na Fase 1.
 */
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { parseStatementFile } from '@/lib/ofx-parser'
import {
  getBankMovements,
  importBankMovements,
  reconcileBankMovement,
  discardBankMovement,
  reopenBankMovement,
  findTransactionCandidates,
  type BankMovement,
} from '@/services/bank-movements'
import type { Transaction } from '@/services/transactions'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { ListEmpty, ListError, ListLoading } from '@/components/list-state'
import { Upload, XCircle, RotateCcw, Link2 } from 'lucide-react'

interface Props {
  onReload: () => void
}

interface Candidate {
  id: string
  description: string
  amount: number
  type: string
  date: string
}

const formatBRL = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

const formatDate = (d: string) => {
  const iso = d.slice(0, 10)
  const [y, m, day] = iso.split('-')
  return day ? `${day}/${m}/${y}` : d
}

export function ExtratoBancarioSection({ onReload }: Props) {
  const { user } = useAuth()
  const [movements, setMovements] = useState<BankMovement[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [importFeedback, setImportFeedback] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [reconcileTarget, setReconcileTarget] = useState<BankMovement | null>(null)
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [candidatesLoading, setCandidatesLoading] = useState(false)
  const [candidatesError, setCandidatesError] = useState<string | null>(null)
  const [reconciling, setReconciling] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const pending = movements.filter((m) => m.status === 'pendente')
  const done = movements.filter((m) => m.status !== 'pendente')

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      setMovements(await getBankMovements())
    } catch {
      setLoadError('Não foi possível carregar as movimentações do extrato.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleFile = async (file: File) => {
    setImporting(true)
    setImportError(null)
    setImportFeedback(null)
    setActionError(null)
    try {
      const content = await file.text()
      const parsed = parseStatementFile(file.name, content)
      if (parsed.movements.length === 0) {
        setImportError(
          'Nenhuma movimentação reconhecida no arquivo. Verifique se é um OFX ou CSV com colunas data/histórico/valor.',
        )
        return
      }
      const summary = await importBankMovements(parsed.movements, {
        bankName: '',
        fileName: file.name,
        userId: user?.id,
      })
      setImportFeedback(
        `${summary.imported} movimentação(ões) importada(s), ${summary.duplicates} já existia(m) (dedupe). Total lido: ${summary.total}.`,
      )
      await load()
      onReload()
    } catch (err) {
      console.error('[extrato] erro na importação:', err)
      setImportError('Falha ao importar o extrato. Tente novamente.')
    } finally {
      setImporting(false)
    }
  }

  const openReconcile = async (mv: BankMovement) => {
    setReconcileTarget(mv)
    setCandidates([])
    setCandidatesError(null)
    setCandidatesLoading(true)
    try {
      setCandidates(await findTransactionCandidates(mv))
    } catch {
      setCandidatesError('Falha ao buscar transações compatíveis.')
    } finally {
      setCandidatesLoading(false)
    }
  }

  const doReconcile = async (transactionId: string) => {
    if (!reconcileTarget) return
    setReconciling(true)
    setActionError(null)
    try {
      await reconcileBankMovement(reconcileTarget.id, transactionId)
      setReconcileTarget(null)
      await load()
      onReload()
    } catch {
      setActionError('Falha ao conciliar. Tente novamente.')
    } finally {
      setReconciling(false)
    }
  }

  const doDiscard = async (mv: BankMovement) => {
    setActionError(null)
    try {
      await discardBankMovement(mv.id)
      await load()
      onReload()
    } catch {
      setActionError('Falha ao descartar a movimentação.')
    }
  }

  const doReopen = async (mv: BankMovement) => {
    setActionError(null)
    try {
      await reopenBankMovement(mv.id)
      await load()
      onReload()
    } catch {
      setActionError('Falha ao reabrir a movimentação.')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="extrato-file">Importar extrato (OFX ou CSV)</Label>
          <Input
            id="extrato-file"
            type="file"
            accept=".ofx,.csv,.txt,text/csv"
            disabled={importing}
            className="w-80 cursor-pointer"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) handleFile(f)
              e.target.value = ''
            }}
          />
        </div>
        {importing && <span className="text-sm text-muted-foreground">Importando…</span>}
      </div>
      <p className="text-xs text-muted-foreground">
        O mesmo arquivo pode ser importado mais de uma vez sem criar duplicatas. Concilie cada
        movimentação pendente com a transação correspondente (data, valor e tipo compatíveis).
      </p>

      {importFeedback && (
        <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-200">
          {importFeedback}
        </div>
      )}
      {importError && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {importError}
        </div>
      )}
      {actionError && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {actionError}
        </div>
      )}

      {loading ? (
        <div aria-live="polite">
          <span className="sr-only">Carregando movimentações do extrato…</span>
          <ListLoading rows={4} />
        </div>
      ) : loadError ? (
        <ListError message={loadError} onRetry={load} />
      ) : movements.length === 0 ? (
        <ListEmpty message="Nenhuma movimentação importada ainda. Envie um arquivo OFX ou CSV acima." />
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left">
                <th className="px-3 py-2 font-medium">Data</th>
                <th className="px-3 py-2 font-medium">Descrição</th>
                <th className="px-3 py-2 text-right font-medium">Valor</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((mv) => (
                <tr key={mv.id} className="border-b last:border-b-0">
                  <td className="px-3 py-2 whitespace-nowrap">{formatDate(mv.movement_date)}</td>
                  <td className="max-w-xs truncate px-3 py-2" title={mv.description}>
                    {mv.description}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <span className={mv.direction === 'saida' ? 'text-red-600' : 'text-green-700'}>
                      {mv.direction === 'saida' ? '−' : '+'} {formatBRL(mv.amount)}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant="outline">Pendente</Badge>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" onClick={() => openReconcile(mv)}>
                        <Link2 className="mr-1 h-3.5 w-3.5" aria-hidden /> Conciliar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => doDiscard(mv)}
                        aria-label={`Descartar movimentação de ${formatDate(mv.movement_date)}`}
                      >
                        <XCircle className="h-4 w-4" aria-hidden />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {done.map((mv) => (
                <tr key={mv.id} className="border-b bg-muted/30 last:border-b-0 opacity-75">
                  <td className="px-3 py-2 whitespace-nowrap">{formatDate(mv.movement_date)}</td>
                  <td className="max-w-xs truncate px-3 py-2" title={mv.description}>
                    {mv.description}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">{formatBRL(mv.amount)}</td>
                  <td className="px-3 py-2">
                    {mv.status === 'conciliada' ? (
                      <Badge variant="default">Conciliada</Badge>
                    ) : (
                      <Badge variant="secondary">Descartada</Badge>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <Button size="sm" variant="ghost" onClick={() => doReopen(mv)}>
                      <RotateCcw className="mr-1 h-3.5 w-3.5" aria-hidden /> Reabrir
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog
        open={reconcileTarget !== null}
        onOpenChange={(o) => {
          if (!o) setReconcileTarget(null)
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Conciliar movimentação</DialogTitle>
            <DialogDescription>
              {reconcileTarget &&
                `${formatDate(reconcileTarget.movement_date)} — ${reconcileTarget.description} — ${formatBRL(reconcileTarget.amount)} (${reconcileTarget.direction})`}
            </DialogDescription>
          </DialogHeader>

          {candidatesLoading ? (
            <div aria-live="polite">
              <p className="mb-2 text-sm text-muted-foreground">Buscando transações compatíveis…</p>
              <ListLoading rows={3} />
            </div>
          ) : candidatesError ? (
            <ListError message={candidatesError} onRetry={() => openReconcile(reconcileTarget!)} />
          ) : candidates.length === 0 ? (
            <ListEmpty message="Nenhuma transação com valor igual (±1 centavo) e data até 7 dias de diferença." />
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {candidates.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  disabled={reconciling}
                  onClick={() => doReconcile(c.id)}
                  className="w-full rounded-md border px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-50"
                >
                  <span className="font-medium">{formatDate(c.date)}</span> — {c.description}{' '}
                  <span className="float-right font-medium">{formatBRL(c.amount)}</span>
                </button>
              ))}
            </div>
          )}
          {reconciling && <p className="text-sm text-muted-foreground">Conciliando…</p>}
        </DialogContent>
      </Dialog>
    </div>
  )
}
