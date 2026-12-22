import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { maskTaxId, revealTaxId } from '@/lib/tax-id-mask'
import { toast } from 'sonner'

interface TaxIdCellProps {
  /** Documento fiscal cru gravado na base (pode vir sujo/incompleto). */
  value?: string | null
  entityType: 'cliente' | 'contrato' | 'escritorio'
  entityId: string
  entityName?: string
  className?: string
}

/**
 * Célula LGPD (item 10 do mapa): CPF/CNPJ SEMPRE mascarado por padrão.
 * O botão "Revelar" mostra o documento completo e grava em audit_logs
 * (action='view') quem revelou, de qual registro e quando — se a auditoria
 * falhar, o documento NÃO é revelado (regra LGPD do projeto).
 */
export function TaxIdCell({ value, entityType, entityId, entityName, className }: TaxIdCellProps) {
  const [revealed, setRevealed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [full, setFull] = useState<string | null>(null)

  if (!value || !String(value).trim()) return null

  const handleReveal = async () => {
    if (revealed) {
      setRevealed(false)
      setFull(null)
      return
    }
    setLoading(true)
    try {
      const formatted = await revealTaxId(value, { entityType, entityId, entityName })
      setFull(formatted)
      setRevealed(true)
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível revelar o documento — auditoria falhou.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <span className={`inline-flex items-center gap-1 ${className || ''}`}>
      <span className="font-mono text-[11px] text-slate-600">
        {revealed && full ? full : maskTaxId(value)}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={handleReveal}
        disabled={loading}
        className="h-5 w-5 p-0 text-slate-400 hover:text-slate-700"
        aria-label={
          revealed
            ? 'Ocultar documento fiscal'
            : 'Revelar documento fiscal (registrado em auditoria)'
        }
        title={
          revealed
            ? 'Ocultar documento fiscal'
            : 'Revelar documento fiscal (registrado em auditoria)'
        }
      >
        {revealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
      </Button>
    </span>
  )
}
