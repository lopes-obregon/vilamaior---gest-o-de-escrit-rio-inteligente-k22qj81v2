/**
 * Exportação de documentos a partir das respostas do agente Ô Vila (ITEM 2).
 *
 * 4 botões: MD (markdown puro), TXT (texto limpo sem marcação), DOC (.doc via
 * HTML wrapper que o Word abre — sem dependência pesada) e PDF (janela de
 * impressão do navegador com cabeçalho do escritório + data).
 *
 * Tocável em mobile: alvos de toque ≥ 44px. Frontend puro: nada vai ao
 * servidor.
 */

import { Download, FileText, FileType, Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  exportAssistantMarkdown,
  exportAssistantTxt,
  exportAssistantDoc,
  printAssistantPdf,
} from '@/lib/assistant-document-export'

interface AssistantExportButtonsProps {
  /** Conteúdo markdown da resposta do assistente a ser exportado. */
  content: string
  className?: string
}

export function AssistantExportButtons({ content, className }: AssistantExportButtonsProps) {
  if (!content || !content.trim()) return null

  const trimmed = content.trim()

  const handleMd = () => {
    try {
      exportAssistantMarkdown(trimmed)
    } catch (err) {
      console.error('[assistant-export] falha ao exportar MD:', err)
    }
  }

  const handleTxt = () => {
    try {
      exportAssistantTxt(trimmed)
    } catch (err) {
      console.error('[assistant-export] falha ao exportar TXT:', err)
    }
  }

  const handleDoc = () => {
    try {
      exportAssistantDoc(trimmed)
    } catch (err) {
      ;+console.error('[assistant-export] falha ao exportar DOC:', err)
    }
  }

  const handlePdf = () => {
    try {
      printAssistantPdf(trimmed)
    } catch (err) {
      console.error('[assistant-export] falha ao abrir impressão/PDF:', err)
    }
  }

  return (
    <div
      className={cn('flex flex-wrap items-center gap-1.5', className)}
      aria-label="Baixar resposta do assistente"
    >
      <span className="mr-0.5 hidden items-center gap-1 text-[11px] text-muted-foreground sm:inline-flex">
        <Download className="h-3 w-3" aria-hidden="true" />
        Baixar:
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleMd}
        title="Baixar resposta em Markdown (.md)"
        aria-label="Baixar em Markdown (.md)"
        className="min-h-[44px] min-w-[44px] px-3"
      >
        <FileText className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
        MD
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleTxt}
        title="Baixar resposta em texto (.txt)"
        aria-label="Baixar em texto (.txt)"
        className="min-h-[44px] min-w-[44px] px-3"
      >
        <FileText className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
        TXT
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleDoc}
        title="Baixar resposta em Word (.doc)"
        aria-label="Baixar em Word (.doc)"
        className="min-h-[44px] min-w-[44px] px-3"
      >
        <FileType className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
        DOC
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handlePdf}
        title="Imprimir / salvar em PDF (com cabeçalho do escritório)"
        aria-label="Imprimir ou salvar em PDF"
        className="min-h-[44px] min-w-[44px] px-3"
      >
        <Printer className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
        PDF
      </Button>
    </div>
  )
}
