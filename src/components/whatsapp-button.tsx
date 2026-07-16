import { MessageCircle } from 'lucide-react'
import { useWhatsApp } from '@/hooks/use-whatsapp-config'
import { cn } from '@/lib/utils'

interface WhatsAppButtonProps {
  client: any
  variant?: 'text' | 'icon'
  className?: string
}

export function WhatsAppButton({ client, variant = 'text', className }: WhatsAppButtonProps) {
  const { handleWhatsApp } = useWhatsApp()

  if (!client?.phone) {
    if (variant === 'icon') return null
    return (
      <span className="inline-flex items-center gap-1 text-xs text-slate-400">
        <MessageCircle size={14} className="opacity-40" /> Sem telefone
      </span>
    )
  }

  if (variant === 'icon') {
    return (
      <button
        onClick={() => handleWhatsApp(client)}
        title={`Enviar WhatsApp para ${client.name || client.phone}`}
        className={cn('text-green-600 hover:text-green-700 transition-colors', className)}
      >
        <MessageCircle size={16} />
      </button>
    )
  }

  return (
    <button
      onClick={() => handleWhatsApp(client)}
      title={`Enviar WhatsApp para ${client.name || client.phone}`}
      className={cn(
        'inline-flex items-center gap-1 text-green-600 hover:text-green-700 text-sm font-medium transition-colors',
        className,
      )}
    >
      <MessageCircle size={16} /> WhatsApp
    </button>
  )
}
