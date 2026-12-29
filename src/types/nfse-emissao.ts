/**
 * Tipos do formulário de emissão de NFS-e (multi-empresa).
 *
 * ClientRecord espelha os campos de cadastro de cliente na coleção `users`
 * usados pelo formulário (endereço do tomador etc.). Os demais tipos do
 * formulário (NfseFormState, valores, pré-voo) vivem no hook
 * src/hooks/use-nfse-emissao.ts e em src/lib/nfse-emissao-utils.ts.
 */

/** Cliente cadastrado (users, role = 'client') para seleção do tomador. */
export interface ClientRecord {
  id: string
  name: string
  tax_id: string
  email: string
  phone: string
  classification: string
  address_street: string
  address_number: string
  address_complement: string
  address_neighborhood: string
  address_city: string
  address_uf: string
  address_zip: string
}

/** Snapshot completo do formulário persistido em form_data (json). */
export interface NfseFormDataSnapshot {
  emitente: {
    nome: string
    tax_id: string
    uf: string
    municipio_ibge: string
    ie: string
    im: string
    crt: string
  } | null
  tomador: {
    doc: string
    nome: string
    email: string
    cep: string
    logradouro: string
    numero: string
    complemento: string
    bairro: string
    municipio_ibge: string
    municipio_nome: string
    uf: string
    indicador_ie: '1' | '2' | '9'
    ie: string
  }
  servico: {
    modelo_id: string
    descricao: string
    codigo_lc116: string
    codigo_municipal: string
    cnae: string
    local_prestacao_ibge: string
    local_prestacao_uf: string
  }
  valores: Record<string, unknown>
  rodape: {
    forma_pagamento: string
    valor_pagamento: string
    info_complementares: string
    enviar_email: boolean
  }
}
