import pb from '@/lib/pocketbase/client'

export interface ExtractedInvoiceData {
  description: string
  amount: number
  type: 'entrada' | 'saida'
  date: string
  category: string
}

export interface ExtractInvoiceResponse {
  success: boolean
  data?: ExtractedInvoiceData
  error?: string
}

const PDF_READ_ERROR_MESSAGE =
  'Não foi possível extrair os dados deste PDF. Certifique-se de que o arquivo possui texto selecionável e não é apenas uma imagem digitalizada.'

export const extractInvoiceFromPdf = async (file: File): Promise<ExtractInvoiceResponse> => {
  const formData = new FormData()
  formData.append('file', file)

  const res = await fetch(`${import.meta.env.VITE_POCKETBASE_URL}/backend/v1/extract-invoice`, {
    method: 'POST',
    headers: {
      Authorization: pb.authStore.token || '',
    },
    body: formData,
  })

  if (!res.ok) {
    let serverMessage = 'Erro ao processar a fatura'
    try {
      const errorData = await res.json()
      serverMessage = errorData?.message || serverMessage
    } catch {
      // Response body is not JSON — keep default message
    }

    if (res.status === 400 && serverMessage.includes('Não foi possível ler o arquivo')) {
      return { success: false, error: PDF_READ_ERROR_MESSAGE }
    }

    return { success: false, error: serverMessage }
  }

  return res.json()
}
