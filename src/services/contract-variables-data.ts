import { getOfficeSettings, saveOfficeSettings } from './office-settings'

export interface ContractVariableItem {
  id: string
  name: string // Ex: "cliente_nome" (sem {{ }})
  label: string // Ex: "Nome do Cliente"
  description?: string
  default_value?: string
  is_system: boolean
  category?: string
}

export const SYSTEM_CONTRACT_VARIABLES: ContractVariableItem[] = [
  // 1. Dados do Cliente
  {
    id: 'sys_cliente_nome',
    name: 'cliente_nome',
    label: 'Razão Social / Nome do Cliente',
    description: 'Nome completo ou Razão Social do cliente cadastrado',
    is_system: true,
    category: 'Cliente',
  },
  {
    id: 'sys_cliente_cpf_cnpj',
    name: 'cliente_cpf_cnpj',
    label: 'CPF ou CNPJ do Cliente',
    description: 'Documento formatado do cliente contratante',
    is_system: true,
    category: 'Cliente',
  },
  {
    id: 'sys_cliente_email',
    name: 'cliente_email',
    label: 'E-mail do Cliente',
    description: 'E-mail principal para contato',
    is_system: true,
    category: 'Cliente',
  },
  {
    id: 'sys_cliente_telefone',
    name: 'cliente_telefone',
    label: 'Telefone do Cliente',
    description: 'Telefone ou WhatsApp de contato',
    is_system: true,
    category: 'Cliente',
  },
  {
    id: 'sys_cliente_endereco',
    name: 'cliente_endereco',
    label: 'Endereço Completo do Cliente',
    description: 'Logradouro, número, bairro, cidade e estado',
    is_system: true,
    category: 'Cliente',
  },

  // 1.1 Dados do Representante da Empresa (Opcional)
  {
    id: 'sys_representante_nome',
    name: 'representante_nome',
    label: 'Nome do Representante Legal',
    description: 'Nome completo do sócio, administrador ou procurador da empresa',
    is_system: true,
    category: 'Representante',
  },
  {
    id: 'sys_representante_cpf',
    name: 'representante_cpf',
    label: 'CPF do Representante Legal',
    description: 'CPF formatado (000.000.000-00) exclusivo do representante',
    is_system: true,
    category: 'Representante',
  },
  {
    id: 'sys_representante_cargo',
    name: 'representante_cargo',
    label: 'Cargo / Qualificação do Representante',
    description: 'Ex: Sócio-Administrador, Titular, Diretor ou Procurador',
    is_system: true,
    category: 'Representante',
  },
  {
    id: 'sys_representante_endereco',
    name: 'representante_endereco',
    label: 'Endereço do Representante (Opcional)',
    description: 'Endereço residencial do representante (próprio ou mesmo da empresa)',
    is_system: true,
    category: 'Representante',
  },
  {
    id: 'sys_representante_endereco_completo',
    name: 'representante_endereco_completo',
    label: 'Endereço Completo do Representante (Opcional)',
    description: 'Endereço completo estruturado do representante legal',
    is_system: true,
    category: 'Representante',
  },

  // 2. Dados do Escritório / Contratada
  {
    id: 'sys_escritorio_nome',
    name: 'escritorio_nome',
    label: 'Nome da Contratada / Escritório',
    description: 'Razão Social ou Nome Fantasia configurado em Dados do Escritório',
    is_system: true,
    category: 'Escritório',
  },
  {
    id: 'sys_escritorio_cnpj',
    name: 'escritorio_cnpj',
    label: 'CNPJ/CPF do Escritório',
    description: 'Documento fiscal do escritório contábil',
    is_system: true,
    category: 'Escritório',
  },
  {
    id: 'sys_escritorio_endereco',
    name: 'escritorio_endereco',
    label: 'Endereço da Sede do Escritório',
    description: 'Endereço completo configurado para a sede do escritório contábil',
    is_system: true,
    category: 'Escritório',
  },
  {
    id: 'sys_escritorio_responsavel',
    name: 'escritorio_responsavel',
    label: 'Contador / Responsável Técnico',
    description: 'Nome do representante legal ou contador responsável',
    is_system: true,
    category: 'Escritório',
  },
  {
    id: 'sys_escritorio_cidade_uf',
    name: 'escritorio_cidade_uf',
    label: 'Cidade e UF do Escritório (Foro)',
    description: 'Comarca/cidade onde o escritório está sediado',
    is_system: true,
    category: 'Escritório',
  },

  // 3. Honorários e Prazos Financeiros
  {
    id: 'sys_valor_mensal',
    name: 'valor_mensal',
    label: 'Valor da Mensalidade (R$)',
    description: 'Honorário mensal formatado em moeda brasileira (Ex: R$ 850,00)',
    is_system: true,
    category: 'Financeiro',
  },
  {
    id: 'sys_valor_extenso',
    name: 'valor_extenso',
    label: 'Valor por Extenso',
    description: 'Descrição nominal dos honorários mensais',
    is_system: true,
    category: 'Financeiro',
  },
  {
    id: 'sys_multa_atraso',
    name: 'multa_atraso',
    label: 'Multa por Atraso (%)',
    description: 'Percentual de multa por atraso por extenso (Ex: 10% (DEZ POR CENTO))',
    is_system: true,
    category: 'Financeiro',
  },
  {
    id: 'sys_dia_vencimento',
    name: 'dia_vencimento',
    label: 'Dia de Vencimento',
    description: 'Dia do mês para liquidação das faturas (Ex: 10)',
    is_system: true,
    category: 'Financeiro',
  },
  {
    id: 'sys_periodicidade',
    name: 'periodicidade',
    label: 'Periodicidade de Cobrança',
    description: 'Mensal, trimestral ou anual',
    is_system: true,
    category: 'Financeiro',
  },

  // 4. Vigência e Datas
  {
    id: 'sys_data_inicio',
    name: 'data_inicio',
    label: 'Data de Início da Vigência',
    description: 'Data inicial de vigência formatada (dd/mm/aaaa)',
    is_system: true,
    category: 'Vigência',
  },
  {
    id: 'sys_data_fim',
    name: 'data_fim',
    label: 'Data de Término',
    description: 'Data de encerramento prevista ou "Prazo Indeterminado"',
    is_system: true,
    category: 'Vigência',
  },
  {
    id: 'sys_data_atual',
    name: 'data_atual',
    label: 'Data Atual por Extenso',
    description: 'Data de hoje para assinatura (Ex: 15 de maio de 2025)',
    is_system: true,
    category: 'Vigência',
  },
]

/**
 * Normaliza o identificador da variável (remove chaves se o usuário digitou {{nome}}, converte espaços em underline, minúsculo)
 */
export function sanitizeVariableName(name: string): string {
  return name
    .trim()
    .replace(/^\{\{+|\}\}+$/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_{2,}/g, '_')
}

/**
 * Carrega a lista de variáveis personalizadas persistidas em office_settings.contract_variables
 */
export async function getCustomContractVariables(): Promise<ContractVariableItem[]> {
  try {
    const office = await getOfficeSettings()
    if (!office || !office.contract_variables) return []

    const stored = office.contract_variables
    if (Array.isArray(stored)) {
      return stored.map((v) => ({
        id: v.id || `custom_${v.name}`,
        name: sanitizeVariableName(v.name),
        label: v.label || v.name,
        description: v.description || '',
        default_value: v.default_value || '',
        is_system: false,
        category: v.category || 'Personalizada',
      }))
    }
    return []
  } catch (err) {
    console.error('Erro ao buscar variáveis de contrato personalizadas:', err)
    return []
  }
}

/**
 * Retorna a lista unificada de todas as variáveis: Padrão do Sistema + Personalizadas
 */
export async function getAllContractVariables(): Promise<ContractVariableItem[]> {
  const custom = await getCustomContractVariables()
  return [...SYSTEM_CONTRACT_VARIABLES, ...custom]
}

/**
 * Salva a lista de variáveis personalizadas em office_settings
 */
export async function saveCustomContractVariables(
  customVars: ContractVariableItem[],
): Promise<ContractVariableItem[]> {
  const cleaned: ContractVariableItem[] = customVars.map((v) => ({
    id: v.id || `custom_${v.name}_${Date.now()}`,
    name: sanitizeVariableName(v.name),
    label: v.label.trim(),
    description: v.description?.trim() || '',
    default_value: v.default_value?.trim() || '',
    is_system: false,
    category: v.category?.trim() || 'Personalizada',
  }))

  await saveOfficeSettings({
    contract_variables: cleaned,
  })

  return cleaned
}

/**
 * Adiciona uma nova variável personalizada
 */
export async function createCustomContractVariable(
  item: Omit<ContractVariableItem, 'id' | 'is_system'>,
): Promise<ContractVariableItem> {
  const cleanName = sanitizeVariableName(item.name)
  if (!cleanName) {
    throw new Error('O identificador da variável é obrigatório.')
  }

  // Verifica se colide com sistema
  const isSys = SYSTEM_CONTRACT_VARIABLES.some((s) => s.name === cleanName)
  if (isSys) {
    throw new Error(
      `A variável "${cleanName}" é reservada pelo sistema e não pode ser sobrescrita.`,
    )
  }

  const existing = await getCustomContractVariables()
  if (existing.some((e) => e.name === cleanName)) {
    throw new Error(`Já existe uma variável personalizada cadastrada com o nome "${cleanName}".`)
  }

  const newItem: ContractVariableItem = {
    id: `custom_${cleanName}_${Date.now()}`,
    name: cleanName,
    label: item.label.trim() || cleanName,
    description: item.description?.trim() || '',
    default_value: item.default_value?.trim() || '',
    is_system: false,
    category: item.category?.trim() || 'Personalizada',
  }

  await saveCustomContractVariables([...existing, newItem])
  return newItem
}

/**
 * Atualiza rótulo, descrição ou valor padrão de uma variável personalizada
 */
export async function updateCustomContractVariable(
  id: string,
  updates: Partial<
    Pick<ContractVariableItem, 'label' | 'description' | 'default_value' | 'category'>
  >,
): Promise<void> {
  const existing = await getCustomContractVariables()
  const idx = existing.findIndex((e) => e.id === id)
  if (idx === -1) {
    throw new Error('Variável personalizada não encontrada.')
  }

  const item = existing[idx]
  existing[idx] = {
    ...item,
    label: updates.label !== undefined ? updates.label.trim() : item.label,
    description: updates.description !== undefined ? updates.description.trim() : item.description,
    default_value:
      updates.default_value !== undefined ? updates.default_value.trim() : item.default_value,
    category: updates.category !== undefined ? updates.category.trim() : item.category,
  }

  await saveCustomContractVariables(existing)
}

/**
 * Remove uma variável personalizada
 */
export async function deleteCustomContractVariable(id: string): Promise<void> {
  const existing = await getCustomContractVariables()
  const filtered = existing.filter((e) => e.id !== id)
  await saveCustomContractVariables(filtered)
}
