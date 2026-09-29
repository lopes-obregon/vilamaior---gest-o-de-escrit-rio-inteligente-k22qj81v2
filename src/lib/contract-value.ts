export interface ContractValueSource {
  value?: number | null
  monthly_fee?: number | null
  [key: string]: any
}

/**
 * Retorna o valor final do contrato.
 * Dá prioridade a `value` (valor total/final do contrato se > 0).
 * Caso contrário, utiliza `monthly_fee` (honorário base mensal).
 * Blindado contra valores nulos/indefinidos ou strings não numéricas.
 */
export function getContractFinalValue(contract?: ContractValueSource | null): number {
  if (!contract) return 0

  const valueNum = Number(contract.value)
  if (!Number.isNaN(valueNum) && valueNum > 0) {
    return valueNum
  }

  const feeNum = Number(contract.monthly_fee)
  if (!Number.isNaN(feeNum) && feeNum > 0) {
    return feeNum
  }

  return 0
}
