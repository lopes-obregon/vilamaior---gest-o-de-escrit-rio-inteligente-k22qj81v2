// Leitura de arquivos de certificado (.crt/.pem/.key/.pfx/.p12) para os campos
// de configuração mTLS do Banco Inter. Os certificados continuam sendo gravados
// nos MESMOS campos de texto PEM usados hoje (cert_pem / key_pem em office_settings,
// persistidos pelo hook inter_config.js) — apenas a entrada muda: colar OU anexar arquivo.

export const INTER_CERTIFICATE_ACCEPT = '.crt,.pem,.key,.cer,.pfx,.p12'

export interface InterCertificateFileReadResult {
  /** Conteúdo textual (PEM) quando o arquivo é texto; base64 (data URL) quando .pfx/.p12. */
  content: string
  /** 'text' = PEM legível; 'binary' = certificado binário (PFX/P12) guardado como base64. */
  kind: 'text' | 'binary'
  fileName: string
}

const TEXT_EXTENSIONS = ['crt', 'pem', 'key', 'cer']
const BINARY_EXTENSIONS = ['pfx', 'p12']

function extensionOf(fileName: string): string {
  const parts = (fileName || '').toLowerCase().split('.')
  return parts.length > 1 ? parts[parts.length - 1] : ''
}

/**
 * Lê o arquivo anexado pelo usuário. Arquivos de texto (PEM) retornam o conteúdo
 * cru; .pfx/.p12 retornam base64 (a JSVM do PocketBase não importa PFX hoje — o
 * campo aceita o conteúdo para registro/uso futuro, com a senha informada à parte).
 */
export async function readInterCertificateFile(
  file: File,
): Promise<InterCertificateFileReadResult> {
  const ext = extensionOf(file.name)

  if (TEXT_EXTENSIONS.includes(ext)) {
    const content = await file.text()
    const trimmed = (content || '').trim()
    if (!trimmed) {
      throw new Error(`O arquivo "${file.name}" está vazio.`)
    }
    return { content: trimmed, kind: 'text', fileName: file.name }
  }

  if (BINARY_EXTENSIONS.includes(ext)) {
    const buffer = await file.arrayBuffer()
    if (!buffer || buffer.byteLength === 0) {
      throw new Error(`O arquivo "${file.name}" está vazio.`)
    }
    const bytes = new Uint8Array(buffer)
    let binary = ''
    const chunkSize = 0x8000
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)))
    }
    const base64 = btoa(binary)
    return {
      content: `-----BEGIN CERTIFICATE (PFX/P12, base64)-----\n${base64}\n-----END CERTIFICATE (PFX/P12, base64)-----`,
      kind: 'binary',
      fileName: file.name,
    }
  }

  throw new Error(
    `Formato de arquivo não suportado: "${file.name}". Utilize .crt, .pem, .key, .cer, .pfx ou .p12.`,
  )
}
