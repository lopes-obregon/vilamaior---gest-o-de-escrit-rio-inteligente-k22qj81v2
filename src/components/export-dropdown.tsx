import { Download, Printer, FileSpreadsheet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface ExportDropdownProps {
  onExportCsv: () => void
  onExportPrint: () => void
  disabled?: boolean
  label?: string
}

export function ExportDropdown({
  onExportCsv,
  onExportPrint,
  disabled = false,
  label = 'Exportar',
}: ExportDropdownProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          className="h-9 text-xs border-slate-300 text-slate-700 hover:bg-slate-50 gap-1.5 shadow-xs"
        >
          <Download className="w-3.5 h-3.5 text-slate-600" />
          <span>{label}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={onExportCsv} className="text-xs cursor-pointer gap-2">
          <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
          <span>Exportar Planilha (CSV)</span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onExportPrint} className="text-xs cursor-pointer gap-2">
          <Printer className="w-4 h-4 text-blue-600" />
          <span>Imprimir / Salvar em PDF</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
