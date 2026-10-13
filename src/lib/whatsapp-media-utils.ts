// Validador de formatos e arquivos aceitos pelo WhatsApp / Evolution API
// Limite oficial recomendado da Evolution API / WhatsApp: ~16MB (16 * 1024 * 1024 bytes)
export const WHATSAPP_MAX_MEDIA_BYTES = 16 * 1024 * 1024 // 16 MB

export type WhatsAppMediaType = 'document' | 'image' | 'video' | 'audio' | 'voice'

export interface WhatsAppMediaValidationResult {
  valid: boolean
  error?: string
  mediaType: WhatsAppMediaType
  extension: string
  mimeType: string
  sizeBytes: number
  fileName: string
}

// Extensões permitidas conforme pedido do usuário:
// Documentos: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, CSV, ZIP
// Imagens: JPG, JPEG, PNG, WEBP
// Vídeos: MP4, 3GP, MOV
// Áudios: OGG, MP3, AMR, AAC, WAV (e webm para voice notes de navegadores)
export const WHATSAPP_DOCUMENT_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
  'csv',
  'zip',
] as const

export const WHATSAPP_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const

export const WHATSAPP_VIDEO_EXTENSIONS = ['mp4', '3gp', 'mov'] as const

export const WHATSAPP_AUDIO_EXTENSIONS = [
  'ogg',
  'mp3',
  'amr',
  'aac',
  'wav',
  'webm',
  'm4a',
  'opus',
] as const

export const ALL_WHATSAPP_ACCEPTED_EXTENSIONS = [
  ...WHATSAPP_DOCUMENT_EXTENSIONS,
  ...WHATSAPP_IMAGE_EXTENSIONS,
  ...WHATSAPP_VIDEO_EXTENSIONS,
  ...WHATSAPP_AUDIO_EXTENSIONS,
]

// String de accept para o input file HTML
export const WHATSAPP_INPUT_ACCEPT = [
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.txt',
  '.csv',
  '.zip',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.mp4',
  '.3gp',
  '.mov',
  '.ogg',
  '.mp3',
  '.amr',
  '.aac',
  '.wav',
  '.webm',
  '.m4a',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/zip',
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/3gpp',
  'video/quicktime',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp3',
  'audio/amr',
  'audio/aac',
  'audio/wav',
  'audio/webm',
].join(',')

export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`
}

export function detectMediaTypeFromExtension(ext: string): WhatsAppMediaType {
  const cleanExt = ext.toLowerCase().replace(/^\./, '')
  if (WHATSAPP_IMAGE_EXTENSIONS.includes(cleanExt as any)) return 'image'
  if (WHATSAPP_VIDEO_EXTENSIONS.includes(cleanExt as any)) return 'video'
  if (WHATSAPP_AUDIO_EXTENSIONS.includes(cleanExt as any)) return 'audio'
  return 'document'
}

export function validateWhatsAppFile(file: File): WhatsAppMediaValidationResult {
  const fileName = file.name || 'arquivo'
  const parts = fileName.split('.')
  const ext = (parts.length > 1 ? parts.pop() || '' : '').toLowerCase()
  const sizeBytes = file.size || 0

  // 1. Validar tamanho
  if (sizeBytes > WHATSAPP_MAX_MEDIA_BYTES) {
    return {
      valid: false,
      error: `O arquivo selecionado (${formatBytes(sizeBytes)}) ultrapassa o limite máximo permitido pelo WhatsApp/Evolution API de 16MB.`,
      mediaType: 'document',
      extension: ext,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes,
      fileName,
    }
  }

  // 2. Validar extensão
  const isAllowedExt = ALL_WHATSAPP_ACCEPTED_EXTENSIONS.includes(ext as any)
  if (!isAllowedExt) {
    return {
      valid: false,
      error: `Formato ".${ext || 'desconhecido'}" não aceito pelo WhatsApp. Formatos suportados: PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, CSV, ZIP, imagens (JPG, PNG, WEBP), vídeos (MP4, 3GP, MOV) e áudios (OGG, MP3, AMR, AAC, WAV).`,
      mediaType: 'document',
      extension: ext,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes,
      fileName,
    }
  }

  const mediaType = detectMediaTypeFromExtension(ext)
  const mimeType = file.type || getDefaultMimeType(ext)

  return {
    valid: true,
    mediaType,
    extension: ext,
    mimeType,
    sizeBytes,
    fileName,
  }
}

export function getDefaultMimeType(ext: string): string {
  const map: Record<string, string> = {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    txt: 'text/plain',
    csv: 'text/csv',
    zip: 'application/zip',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    mp4: 'video/mp4',
    '3gp': 'video/3gpp',
    mov: 'video/quicktime',
    ogg: 'audio/ogg',
    opus: 'audio/opus',
    mp3: 'audio/mpeg',
    amr: 'audio/amr',
    aac: 'audio/aac',
    wav: 'audio/wav',
    webm: 'audio/webm',
    m4a: 'audio/mp4',
  }
  return map[ext.toLowerCase()] || 'application/octet-stream'
}

// Converte File ou Blob em base64 puro (ou data URL)
export function fileToBase64(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const res = reader.result as string
      resolve(res)
    }
    reader.onerror = (err) => reject(err)
    reader.readAsDataURL(file)
  })
}
