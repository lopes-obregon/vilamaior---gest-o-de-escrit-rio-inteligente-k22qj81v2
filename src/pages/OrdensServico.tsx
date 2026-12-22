import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { getMeuEscritorio } from '@/services/escritorios'
import { getUsers } from '@/services/users'
import {
  createOrdemServico,
  getOrdensServico,
  type OrdemServico,
  type OrdemServicoFormData,
} from '@/services/ordens-servico'

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

const STATUS_LABEL: Record<string, string> = {
  aberta: 'Aberta',
  em_andamento: 'Em andamento',
  aguardando_1a_conferencia: 'Aguardando 1ª conferência',
  aguardando_2a_conferencia: 'Aguardando 2ª conferência',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
}

function CustoColumn({ os }: { os: OrdemServico }) {
  // Ordem correta: PREVISTO × REAL (o bug do teste mostrava o real antes).
  const previsto = typeof os.valor_previsto === 'number' ? os.valor_previsto : null
  const real = typeof os.valor_real === 'number' ? os.valor_real : null
  return (
    <span className="whitespace-nowrap tabular-nums">
      {previsto === null ? '—' : BRL.format(previsto)}
      {' × '}
      {real === null ? '—' : BRL.format(real)}
    </span>
  )
}

export default function OrdensServico() {
  const { user } = useAuth()
  const { toast } = useToast()

  const [ordens, setOrdens] = useState<OrdemServico[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)

  // Form
  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [clienteId, setClienteId] = useState('')
  const [tecnicoId, setTecnicoId] = useState('') // '' = "Definir depois"
  const [valorPrevisto, setValorPrevisto] = useState('')
  const [valorReal, setValorReal] = useState('')
  const [clientes, setClientes] = useState<Array<{ id: string; name: string }>>([])
  const [tecnicos, setTecnicos] = useState<Array<{ id: string; name: string }>>([])
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Cliente bloqueado: aviso + botão de confirmação para prosseguir
  const [clienteBloqueado, setClienteBloqueado] = useState(false)
  const [bloqueioConfirmado, setBloqueioConfirmado] = useState(false)

  const escritorioId = (user as unknown as { escritorio_id?: string } | null)?.escritorio_id || ''

  useEffect(() => {
    let alive = true
    getUsers({ role: 'client' })
      .then((rows) => {
        if (alive)
          setClientes(rows.map((r: { id: string; name: string }) => ({ id: r.id, name: r.name })))
      })
      .catch(() => {})
    getUsers({ role: 'contador' })
      .then((rows) => {
        if (alive)
          setTecnicos(rows.map((r: { id: string; name: string }) => ({ id: r.id, name: r.name })))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const loadOrdens = async () => {
    try {
      const rows = await getOrdensServico()
      setOrdens(rows)
    } catch {
      toast({
        title: 'Erro',
        description: 'Não foi possível carregar as Ordens de Serviço.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadOrdens()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Regra: cliente com crédito bloqueado trava o fluxo até confirmação explícita.
  // O aviso sozinho (bug do teste 16/12) deixava o usuário sem saída.
  const isClienteBloqueado = useMemo(
    () => clienteBloqueado && !bloqueioConfirmado,
    [clienteBloqueado, bloqueioConfirmado],
  )

  const resetForm = () => {
    setTitulo('')
    setDescricao('')
    setClienteId('')
    setTecnicoId('')
    setValorPrevisto('')
    setValorReal('')
    setClienteBloqueado(false)
    setBloqueioConfirmado(false)
    setFormError(null)
  }

  const handleSalvar = async () => {
    setFormError(null)

    if (!titulo.trim()) {
      setFormError('Informe o título da OS.')
      return
    }
    if (!clienteId) {
      setFormError('Informe o cliente.')
      return
    }
    if (isClienteBloqueado) {
      setFormError('Cliente com crédito bloqueado — confirme antes de salvar.')
      return
    }

    const meuEscritorio = await getMeuEscritorio()
    const empresaId = meuEscritorio?.id || escritorioId
    if (!empresaId) {
      setFormError('Não foi possível identificar a empresa (escritório) do usuário.')
      return
    }

    const payload: OrdemServicoFormData = {
      empresa_id: empresaId,
      escritorio_id: empresaId,
      cliente_id: clienteId,
      // '' = "Definir depois" — grava sem técnico
      tecnico_id: tecnicoId || undefined,
      titulo: titulo.trim(),
      descricao: descricao.trim() || undefined,
      status: 'aberta',
      valor_previsto: valorPrevisto ? Number(valorPrevisto.replace(',', '.')) : undefined,
      valor_real: valorReal ? Number(valorReal.replace(',', '.')) : undefined,
      credito_bloqueado_confirmado: bloqueioConfirmado,
    }

    setSaving(true)
    try {
      await createOrdemServico(payload)
      toast({ title: 'Ordem de Serviço criada' })
      setDialogOpen(false)
      resetForm()
      await loadOrdens()
    } catch (err) {
      // A causa verdadeira, em português — nunca "Failed to create record".
      const msg = err instanceof Error ? err.message : 'Falha ao criar a Ordem de Serviço.'
      setFormError(msg)
      toast({ title: 'Erro ao criar OS', description: msg, variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Ordens de Serviço</h1>
          <p className="text-sm text-slate-500">
            Controle de ordens de serviço por empresa — o número da OS é gerado automaticamente pelo
            servidor.
          </p>
        </div>
        <Button onClick={() => setDialogOpen(true)}>Nova OS</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lista de OS</CardTitle>
          <CardDescription>Custo exibido como previsto × real.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500" role="status">
              Carregando...
            </p>
          ) : ordens.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Nenhuma Ordem de Serviço registrada.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Número</TableHead>
                    <TableHead>Título</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Técnico</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Custo (prev. × real)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ordens.map((os) => (
                    <TableRow key={os.id}>
                      <TableCell className="font-medium">{os.numero_os}</TableCell>
                      <TableCell>{os.titulo}</TableCell>
                      <TableCell>{os.expand?.cliente_id?.name || '—'}</TableCell>
                      <TableCell>{os.expand?.tecnico_id?.name || 'Definir depois'}</TableCell>
                      <TableCell>{STATUS_LABEL[os.status] || os.status}</TableCell>
                      <TableCell>
                        <CustoColumn os={os} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Nova Ordem de Serviço</DialogTitle>
            <DialogDescription>
              O número da OS é gerado automaticamente pelo servidor a partir do maior número já
              usado na empresa.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="os-titulo">Título</Label>
              <Input
                id="os-titulo"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex.: Instalação de sistema de irrigação"
                autoComplete="off"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="os-cliente">Cliente</Label>
              <Select
                value={clienteId}
                onValueChange={(v) => {
                  setClienteId(v)
                  // Detecção de bloqueio de crédito: flag no registro do cliente.
                  // Enquanto NÃO confirmar, o botão de salvar fica travado.
                  const c = clientes.find((cl) => cl.id === v)
                  const bloqueado = Boolean((c as { bloqueado?: boolean } | undefined)?.bloqueado)
                  setClienteBloqueado(bloqueado)
                  setBloqueioConfirmado(false)
                }}
              >
                <SelectTrigger id="os-cliente">
                  <SelectValue placeholder="Selecione o cliente" />
                </SelectTrigger>
                <SelectContent>
                  {clientes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {clienteBloqueado && !bloqueioConfirmado && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
                <p className="font-medium">
                  Cliente com crédito bloqueado — confirme antes de salvar
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() => setBloqueioConfirmado(true)}
                >
                  Confirmar e prosseguir
                </Button>
              </div>
            )}

            <div className="grid gap-2">
              <Label htmlFor="os-tecnico">Técnico</Label>
              <Select value={tecnicoId} onValueChange={setTecnicoId}>
                <SelectTrigger id="os-tecnico">
                  <SelectValue placeholder="Definir depois" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="definir-depois">Definir depois</SelectItem>
                  {tecnicos.map((t) =>
                    t.id === 'definir-depois' ? null : (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="os-previsto">Valor previsto (R$)</Label>
                <Input
                  id="os-previsto"
                  inputMode="decimal"
                  value={valorPrevisto}
                  onChange={(e) => setValorPrevisto(e.target.value)}
                  placeholder="0,00"
                  autoComplete="off"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="os-real">Valor real (R$)</Label>
                <Input
                  id="os-real"
                  inputMode="decimal"
                  value={valorReal}
                  onChange={(e) => setValorReal(e.target.value)}
                  placeholder="0,00"
                  autoComplete="off"
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="os-descricao">Descrição</Label>
              <Textarea
                id="os-descricao"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                rows={3}
              />
            </div>

            {formError && (
              <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive" role="alert">
                {formError}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={handleSalvar} disabled={saving || isClienteBloqueado}>
              {saving ? 'Salvando...' : 'Salvar OS'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <p className="text-xs text-slate-400">
        Precisa de ajuda?{' '}
        <Link to="/assistente" className="underline">
          Fale com o Ô Vila!
        </Link>
      </p>
    </div>
  )
}
