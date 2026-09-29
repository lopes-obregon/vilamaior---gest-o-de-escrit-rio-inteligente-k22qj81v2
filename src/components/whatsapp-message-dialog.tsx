import { useEffect, useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { api } from '@/services/api'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { useRealtime } from '@/hooks/use-realtime'
import { useAuth } from '@/hooks/use-auth'
import { Send, Phone, User, Clock, CheckCircle, XCircle, Loader2 } from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface WhatsAppMessageDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  client: any | null
}

const statusConfig: Record<string, { label: string; icon: typeof CheckCircle; color: string }> = {
  pending: { label: 'Pendente', icon: Loader2, color: 'bg-yellow-100 text-yellow-700' },
  sent: { label: 'Enviada', icon: CheckCircle, color: 'bg-green-100 text-green-700' },
  failed: { label: 'Falhou', icon: XCircle, color: 'bg-red-100 text-red-700' },
}

export function WhatsAppMessageDialog({ open, onOpenChange, client }: WhatsAppMessageDialogProps) {
  const [content, setContent] = useState('')
  const [sending, setSending] = useState(false)
  const [messages, setMessages] = useState<any[]>([])

  const loadMessages = useCallback(() => {
    if (!client)
      return api
        .getWhatsAppMessages(client.id)
        .then(setMessages)
        .catch(() => {})
  }, [client])

  useEffect(() => {
    if (open && client) loadMessages()
  }, [open, client, loadMessages])

  const { isAuthenticated } = useAuth()

  // Só subscrever realtime se o modal estiver aberto e o usuário autenticado
  useRealtime(
    'whatsapp_messages',
    () => {
      if (open) loadMessages()
    },
    open && isAuthenticated,
  )

  const handleSend = async () => {
    if (!content.trim() || !client) return
    setSending(true)
    try {
      const res = await api.sendWhatsAppMessage(client.id, content.trim())
      if (res.success) {
        toast.success('Mensagem enviada com sucesso!')
        setContent('')
        loadMessages()
      } else {
        toast.error(res.error || 'Falha ao enviar mensagem')
        loadMessages()
      }
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send size={18} className="text-green-600" />
            Enviar WhatsApp
          </DialogTitle>
        </DialogHeader>

        {client && (
          <div className="space-y-3 flex-1 overflow-hidden flex flex-col">
            <div className="bg-slate-50 rounded-lg p-3 space-y-1.5 border border-slate-100">
              <div className="flex items-center gap-2 text-sm text-slate-700">
                <User size={14} className="text-slate-400" />
                <span className="font-medium">{client.name || 'Sem nome'}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Phone size={14} className="text-slate-400" />
                <span>{client.phone || 'Sem telefone'}</span>
              </div>
            </div>

            <div className="space-y-2">
              <Textarea
                placeholder="Digite sua mensagem..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={4}
                className="resize-none"
              />
              <Button
                onClick={handleSend}
                disabled={sending || !content.trim()}
                className="w-full bg-green-600 hover:bg-green-700 text-white"
              >
                {sending ? (
                  <>
                    <Loader2 size={16} className="mr-2 animate-spin" /> Enviando...
                  </>
                ) : (
                  <>
                    <Send size={16} className="mr-2" /> Enviar Mensagem
                  </>
                )}
              </Button>
            </div>

            <div className="border-t border-slate-100 pt-3 flex-1 overflow-hidden flex flex-col">
              <h4 className="text-sm font-semibold text-slate-700 mb-2">Histórico de Mensagens</h4>
              <ScrollArea className="flex-1 max-h-[200px] pr-2">
                {messages.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-4">
                    Nenhuma mensagem enviada ainda.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {messages.map((msg) => {
                      const st = statusConfig[msg.status] || statusConfig.pending
                      const Icon = st.icon
                      return (
                        <div
                          key={msg.id}
                          className="bg-white border border-slate-100 rounded-lg p-2.5 text-sm"
                        >
                          <p className="text-slate-700 break-words">{msg.content}</p>
                          <div className="flex items-center justify-between mt-1.5">
                            <Badge
                              variant="secondary"
                              className={`text-[10px] ${st.color} border-0`}
                            >
                              <Icon size={10} className="mr-1" />
                              {st.label}
                            </Badge>
                            <span className="text-[10px] text-slate-400 flex items-center gap-1">
                              <Clock size={10} />
                              {msg.created
                                ? format(new Date(msg.created), "dd/MM/yyyy 'às' HH:mm", {
                                    locale: ptBR,
                                  })
                                : ''}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </ScrollArea>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
