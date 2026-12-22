import pb from '@/lib/pocketbase/client'
import { getErrorMessage, isUniqueViolation } from '@/lib/pocketbase/errors'

export type OrdemStatus =
  | 'aberta'
  | 'em_andamento'
  | 'aguardando_1a_conferencia'
  | 'aguardando_2a_conferencia'
  | 'concluida'
  | 'cancelada'

export interface OrdemServico {
  id: string
  numero_os: string
  empresa_id: string
  escritorio_id: string
  cliente_id?: string
  tecnico_id?: string
  titulo: string
  descricao?: string
  status: OrdemStatus
  valor_previsto?: number
  valor_real?: number
  credito_bloqueado_confirmado?: boolean
  created?: string
  updated?: string
  expand?: {
    cliente_id?: { id: string; name: string }
    tecnico_id?: { id: string; name: string }
    empresa_id?: { id: string; nome: string }
  }
}

export interface OrdemServicoFormData {
  empresa_id: string
  escritorio_id: string
  cliente_id?: string
  tecnico_id?: string
  titulo: string
  descricao?: string
  status?: OrdemStatus
  valor_previsto?: number
  valor_real?: number
  credito_bloqueado_confirmado?: boolean
}

const MSG_NUMERO_EXISTE = 'Número de OS já existe'

/** Detecta o erro de unicidade (numero_os ou empresa_id) e devolve mensagem PT-BR. */
function traduzErroUnicidade(err: unknown): string | null {
  return isUniqueViolation(err) ? MSG_NUMERO_EXISTE : null
}

export const getOrdensServico = () =>
  pb.collection('ordens_servico').getFullList<OrdemServico>({
    sort: '-created',
    expand: 'cliente_id,tecnico_id,empresa_id',
  })

export const getOrdemServicoById = (id: string) =>
  pb.collection('ordens_servico').getOne<OrdemServico>(id, {
    expand: 'cliente_id,tecnico_id,empresa_id',
  })

export async function createOrdemServico(data: OrdemServicoFormData): Promise<OrdemServico> {
  // numero_os NUNCA é enviado — quem gera é o hook do servidor
  // (pocketbase/hooks/ordem_servico_numeracao.js), que parte do MAIOR
  // número já usado na empresa + 1 e retenta o número seguinte em conflito.
  const { ...payload } = data
  delete (payload as { numero_os?: string }).numero_os
  try {
    return await pb.collection('ordens_servico').create<OrdemServico>(payload)
  } catch (err) {
    const traduzida = traduzErroUnicidade(err)
    if (traduzida) throw new Error(traduzida)
    throw new Error(getErrorMessage(err))
  }
}

export async function updateOrdemServico(
  id: string,
  data: Partial<OrdemServicoFormData>,
): Promise<OrdemServico> {
  try {
    return await pb.collection('ordens_servico').update<OrdemServico>(id, data)
  } catch (err) {
    const traduzida = traduzErroUnicidade(err)
    if (traduzida) throw new Error(traduzida)
    throw new Error(getErrorMessage(err))
  }
}

export const deleteOrdemServico = (id: string) => pb.collection('ordens_servico').delete(id)
