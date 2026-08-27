import pb from '@/lib/pocketbase/client'
import { withRetry, dedupeRequest } from '@/lib/pocketbase/retry'

export interface ContractTemplateItem {
  id: string
  contract_id: string
  file?: string
  extracted_content?: string
  created: string
  updated: string
}

export const getContractTemplates = (contractId: string) =>
  dedupeRequest(`contract_templates:${contractId}`, () =>
    withRetry(() =>
      pb.collection('contract_templates').getFullList<ContractTemplateItem>({
        filter: `contract_id = "${contractId}"`,
        sort: '-created',
      }),
    ),
  )

export const createContractTemplate = (data: FormData | Record<string, any>) =>
  pb.collection('contract_templates').create<ContractTemplateItem>(data)

export const updateContractTemplate = (id: string, data: FormData | Record<string, any>) =>
  pb.collection('contract_templates').update<ContractTemplateItem>(id, data)

export const deleteContractTemplate = (id: string) => pb.collection('contract_templates').delete(id)

export interface ExtractContractResponse {
  success: boolean
  extracted_content?: string
  file_name?: string
  file_size?: number
  error?: string
}

export const extractContractWithAI = async (file: File): Promise<ExtractContractResponse> => {
  const formData = new FormData()
  formData.append('file', file)

  const url = `${import.meta.env.VITE_POCKETBASE_URL || ''}/backend/v1/extract-contract-template`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: pb.authStore.token,
    },
    body: formData,
  })

  if (!res.ok) {
    const errText = await res.text()
    let msg = 'Erro ao processar o arquivo com IA'
    try {
      const errJson = JSON.parse(errText)
      if (errJson.message || errJson.error) msg = errJson.message || errJson.error
    } catch {
      /* intentionally ignored */
    }
    throw new Error(msg)
  }

  return res.json()
}
