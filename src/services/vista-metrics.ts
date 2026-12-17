import { pb } from '@/lib/pocketbase/client'
import { todayInOfficeTZ } from '@/lib/timezone'

/**
 * Números REAIS do escritório para as camadas da Vista Explodida.
 * Busca nas coleções existentes (faturas, contratos, compromissos,
 * documentos, tarefas) — nada de dado fake.
 */

export interface VistaMetrics {
  faturasPendentes: number
  faturasPendentesValor: number
  faturasVencidas: number
  faturasVencidasValor: number
  contratosAtivos: number
  compromissosHoje: number
  documentosVencendo: number
  tarefasAbertas: number
}

export function formatBRL(v: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0)
}

const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0)

export async function loadVistaMetrics(): Promise<VistaMetrics> {
  const hoje = todayInOfficeTZ()

  const [pendentes, vencidas, contratos, eventos, documentos, tarefas] = await Promise.all([
    // Faturas pendentes (não pagas) — qualquer status "em aberto".
    pb.collection('invoices').getFullList({
      filter: "paid_date = '' && value > 0",
      fields: 'id,value,due_date',
      requestKey: 'vista-pendentes',
    }),
    // Contratos ativos.
    pb.collection('contracts').getFullList({
      filter: "status = 'ativo'",
      fields: 'id',
      requestKey: 'vista-contratos',
    }),
    // Compromissos de hoje (agenda).
    pb.collection('appointments').getFullList({
      filter: `date = '${hoje}'`,
      fields: 'id',
      requestKey: 'vista-agenda',
    }),
    // Documentos com vencimento futuro (vencendo em até 30 dias).
    pb.collection('documents').getFullList({
      fields: 'id,due_date',
      requestKey: 'vista-documentos',
    }),
    // Tarefas em aberto.
    pb.collection('tasks').getFullList({
      filter: "status != 'concluida'",
      fields: 'id',
      requestKey: 'vista-tarefas',
    }),
    Promise.resolve([] as Array<{ id: string }>),
  ])

  const hojeMs = new Date(`${hoje}T00:00:00`).getTime()
  const em30dias = hojeMs + 30 * 24 * 60 * 60 * 1000

  const docsVencendo = documentos.filter((d) => {
    const due = String((d as { due_date?: string }).due_date ?? '')
    if (!due) return false
    const t = new Date(`${due.slice(0, 10)}T00:00:00`).getTime()
    return t >= hojeMs && t <= em30dias
  }).length

  const pendentesQtd = pendentes.length
  const pendentesValor = pendentes.reduce((acc, f) => acc + num(f.value), 0)
  const vencidasQtd = pendentes.filter((f) => {
    const due = String((f as { due_date?: string }).due_date ?? '')
    if (!due) return false
    return new Date(`${due.slice(0, 10)}T23:59:59`).getTime() < Date.now()
  })
  const vencidasValor = vencidasQtd.reduce((acc, f) => acc + num(f.value), 0)

  return {
    faturasPendentes: pendentesQtd,
    faturasPendentesValor: pendentesValor,
    faturasVencidas: vencidasQtd.length,
    faturasVencidasValor: vencidasValor,
    contratosAtivos: contratos.length,
    compromissosHoje: eventos.length,
    documentosVencendo: docsVencendo,
    tarefasAbertas: tarefas.length,
  }
}
