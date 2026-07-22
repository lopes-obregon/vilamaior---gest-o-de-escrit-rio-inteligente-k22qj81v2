import pb from '@/lib/pocketbase/client'

export const ALLOWED_EXTENSIONS = ['pdf', 'xml', 'csv']
export const MAX_FILE_SIZE = 52_428_800

export function getFileExtension(filename: string): string {
  const parts = filename.split('.')
  return parts.length > 1 ? parts.pop()!.toLowerCase() : ''
}

export function getFileUrl(recordId: string, filename: string): string {
  const base = import.meta.env.VITE_POCKETBASE_URL
  return `${base}/api/files/documents/${recordId}/${filename}`
}

export function getRecordFileUrl(record: { id: string; file: string | { file: string } }): string {
  const filename = typeof record.file === 'string' ? record.file : record.file?.file || ''
  return getFileUrl(record.id, filename)
}

export function isPreviewable(filename: string): boolean {
  return getFileExtension(filename) === 'pdf'
}

export function getFileIconColor(filename: string): string {
  const ext = getFileExtension(filename)
  if (ext === 'pdf') return 'text-red-500'
  if (ext === 'xml') return 'text-orange-500'
  if (ext === 'csv') return 'text-green-500'
  return 'text-slate-500'
}

export function validateFile(file: File): { valid: boolean; error?: string } {
  if (!file) return { valid: false, error: 'Nenhum arquivo selecionado.' }
  if (file.size === 0) return { valid: false, error: 'O arquivo está vazio.' }
  if (file.size > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `O arquivo excede o tamanho máximo de ${Math.round(MAX_FILE_SIZE / 1048576)}MB.`,
    }
  }
  const ext = getFileExtension(file.name)
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return {
      valid: false,
      error: `Formato .${ext} não suportado. Formatos aceitos: ${ALLOWED_EXTENSIONS.map((e) => e.toUpperCase()).join(', ')}.`,
    }
  }
  return { valid: true }
}

export async function downloadFile(recordId: string, filename: string, displayName?: string) {
  try {
    const url = getFileUrl(recordId, filename)
    const res = await fetch(url)
    if (!res.ok) throw new Error('Falha no download')
    const blob = await res.blob()
    const downloadUrl = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = downloadUrl
    a.download = displayName || filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(downloadUrl)
  } catch {
    window.open(url, '_blank')
  }
}

export { pb }
