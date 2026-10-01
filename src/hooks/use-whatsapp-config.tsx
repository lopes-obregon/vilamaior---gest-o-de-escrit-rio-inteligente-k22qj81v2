import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react'
import { api } from '@/services/api'
import { buildWhatsAppUrl } from '@/lib/whatsapp'
import { useRealtime } from '@/hooks/use-realtime'
import { useAuth } from '@/hooks/use-auth'
import { WhatsAppMessageDialog } from '@/components/whatsapp-message-dialog'
import { toast } from 'sonner'

interface WhatsAppContextType {
  isConnected: boolean
  handleWhatsApp: (client: any) => void
}

const WhatsAppContext = createContext<WhatsAppContextType | undefined>(undefined)

export const useWhatsApp = () => {
  const context = useContext(WhatsAppContext)
  if (!context) throw new Error('useWhatsApp must be used within a WhatsAppProvider')
  return context
}

export const WhatsAppProvider = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated } = useAuth()
  const [isConnected, setIsConnected] = useState(false)
  const [waClient, setWaClient] = useState<any | null>(null)
  const [waOpen, setWaOpen] = useState(false)

  const checkConfig = useCallback(() => {
    api
      .getWhatsAppConfig()
      .then((list) => {
        setIsConnected(list.some((c: any) => c.is_active))
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (isAuthenticated) checkConfig()
  }, [isAuthenticated, checkConfig])

  useRealtime('whatsapp_config', checkConfig, isAuthenticated)

  const handleWhatsApp = useCallback(
    (client: any) => {
      try {
        if (!client?.phone) {
          toast.error('Cliente não possui telefone cadastrado')
          return
        }
        if (isConnected) {
          setWaClient(client)
          setWaOpen(true)
        } else {
          const url = buildWhatsAppUrl(client.phone)
          if (url) {
            window.open(url, '_blank')
          } else {
            toast.error('Telefone inválido')
          }
        }
      } catch (err) {
        console.error('Erro ao acionar WhatsApp:', err)
        toast.error('Não foi possível abrir o WhatsApp para este cliente.')
      }
    },
    [isConnected],
  )

  return (
    <WhatsAppContext.Provider value={{ isConnected, handleWhatsApp }}>
      {children}
      <WhatsAppMessageDialog open={waOpen} onOpenChange={setWaOpen} client={waClient} />
    </WhatsAppContext.Provider>
  )
}
