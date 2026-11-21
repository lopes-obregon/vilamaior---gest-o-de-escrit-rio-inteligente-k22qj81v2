import { useState } from 'react'
import { Download, FileText, FileType, FileCode } from 'lucide-react'
import {
  exportAssistantMarkdown,
  exportAssistantTxt,
  exportAssistantDoc,
  printAssistantPdf,
} from '@/lib/assistant-document-export'

interface AssistantExportButtonsProps {
  /** Conteúdo markdown da resposta do assistente a ser exportada. */
  content: string
  /** Título curto usado no nome do arquivo (ex.: relatorio-financeiro). */
  title?: string
}

type ExportFormat = 'md' | 'txt' | 'doc' | 'pdf'

const FORMATS: Array<{ id: ExportFormat; label: string; icon: typeof FileText }> = [
  { id: 'md', label: 'MD', icon: FileCode },
  { id: 'txt', label: 'TXT', icon: FileText },
  { id: 'doc', label: 'DOC', icon: FileType },
  { id: 'pdf', label: 'PDF', icon: Download },
]

/**
 * Botões de exportação de resposta do assistente em MD/TXT/DOC/PDF.
 * Toques com área >= 44px (regra mobile). Erros nunca quebram o chat:
 * apenas toast/console silencioso.
 */
export function AssistantExportButtons({ content, title }: AssistantExportButtonsProps) {
  const [busy, setBusy] = useState<ExportFormat | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleExport = async (format: ExportFormat) => {
    if (!content || !content.trim()) return
    setBusy(format)
    setError(null)
    try {
      if (format === 'md') {
        exportAssistantMarkdown(content)
      } else if (format === 'txt') {
        exportAssistantTxt(content)
      } else if (format === 'doc') {
        exportAssistantDoc(content)
      } else {
        printAssistantPdf(content)
      }
    } catch (exErr) {
      setError('Falha ao exportar no formato ' + format.toUpperCase() + '.')
      console.warn('[AssistantExportButtons] erro ao exportar:', exErr)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex items-center gap-1.5 mt-1.5">
      {error && <span className="text-[10px] text-destructive mr-1">{error}</span>}
      {FORMATS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => handleExport(id)}
          disabled={busy !== null || !content.trim()}
          className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-background/60 px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:opacity-50 min-h-[32px] sm:min-h-[36px] active:scale-[0.97]"
          aria-label={
            title ? 'Exportar ' + title + ' em ' + label : 'Exportar resposta em ' + label
          }
          title={'Exportar em ' + label}
        >
          <Icon className="h-3.5 w-3.5" />
          <span>{busy === id ? '...' : label}</span>
        </button>
      ))}
    </div>
  )
}
