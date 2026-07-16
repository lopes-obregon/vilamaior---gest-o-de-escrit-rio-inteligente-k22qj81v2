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

export const extractInvoiceFromPdf = (file: File): Promise<ExtractInvoiceResponse> => {
  const formData = new FormData()
  formData.append('file', file)
  return pb.send('/backend/v1/extract-invoice', {
    method: 'POST',
    body: formData,
  })
}
