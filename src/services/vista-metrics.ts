import pb from '@/lib/pocketbase/client'
import { todayInOfficeTZ, endOfCurrentOfficeMonth } from '@/lib/timezone'

/**
 * Números REAIS do escritório para as camadas da Vista Explodida.
 * Busca nas coleções existentes (faturas, contratos, compromissos,
 * documentos, tarefas) — nada de dado fake. Campos conferidos contra o
 * schema espelhado (src/lib/pocketbase/schema.json):
 *  - invoices: amount, due_date, paid_date, status
 *  - contracts: status ('ativo' existe no select)
 *  - appointments: start_date (não existe campo "date")
 *  - documents: expiry_date (não existe "due_date")
 *  - tasks: status ('concluido', não 'concluida')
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

  const [pendentes, contratos, eventos, documentos, tarefas] = await Promise.all([
    // Faturas em aberto (não pagas) — paid_date vazio ou inexistente.
    pb
      .collection('invoices')
      .getFullList({
        filter:
          "(paid_date = '' || paid_date = null) && (status = 'pendente' || status = 'em_atraso' || status = 'parcial')",
        fields: 'id,amount,due_date',
      })
      .catch(() => {
        // Fallback sem filtro de status (base sem 'em_atraso' aplicado).
        return pb
          .collection('invoices')
          .getFullList({
            filter: "paid_date = '' || paid_date = null",
            fields: 'id,amount,due_date',
          })
      }),
    // Contratos ativos.
    pb.collection('contracts').getFullList({
      filter: "status = 'ativo'",
      fields: 'id',
    }),
    // Compromissos de hoje (agenda) — campo start_date, não "date".
    pb.collection('appointments').getFullList({
      filter: `start_date >= '${hoje} 00:00:00' && start_date <= '${hoje} 23:59:59'`,
      fields: 'id',
    }),
    // Documentos com vencimento futuro — campo expiry_date, não "due_date".
    pb.collection('documents').getFullList({
      filter: `expiry_date >= '${hoje}' && expiry_date <= '${endOfCurrentOfficeMonth()}'`,
      fields: 'id,expiry_date',
    }),
    // Tarefas em aberto — status 'concluido', não 'concluida'.
    pb.collection('tasks').getFullList({
      filter: "status != 'concluido'",
      fields: 'id',
    }),
  ])

  const em30dias = endOfCurrentOfficeMonth()

  const docsVencendo = documentos.filter((d) => {
    const due = String((d as { expiry_date?: string }).expiry_date ?? '')
    if (!due) return false
    return due.slice(0, 10) >= hoje && due.slice(0, 10) <= em30dias
  }).length

  const pendentesQtd = pendentes.length
  const pendentesValor = pendentes.reduce((acc, f) => acc + num(f.amount), 0)
  const vencidasQtd = pendentes.filter((f) => {
    const due = String((f as { due_date?: string }).due_date ?? '')
    if (!due) return false
    return new Date(`${due.slice(0, 10)}T23:59:59`).getTime() < Date.now()
  })
  const vencidasValor = vencidasQtd.reduce((acc, f) => acc + num(f.amount), 0)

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
