import { useState, useEffect, useCallback, useRef } from 'react'
import {
  Bell,
  Check,
  CheckCheck,
  Clock,
  FileText,
  CheckSquare,
  AlertCircle,
  ExternalLink,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/hooks/use-auth'
import { useRealtimeSafe } from '@/hooks/use-realtime-safe'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { OFFICE_TIMEZONE } from '@/lib/timezone'

export interface NotificationItem {
  id: string
  user_id: string
  title?: string
  body?: string
  message?: string
  type?: string
  entity_id?: string
  read: boolean
  created: string
}

export function NotificationBell() {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [open, setOpen] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const loadNotifications = useCallback(async () => {
    if (!user?.id) return
    try {
      const records = await pb.collection('notifications').getList(1, 30, {
        filter: `user_id = '${user.id}'`,
        sort: '-created',
      })
      const items = (Array.isArray(records?.items)
        ? records.items
        : []) as unknown as NotificationItem[]
      setNotifications(items)
      const unread = items.filter((n) => n && !n.read).length
      setUnreadCount(unread)
    } catch (err) {
      console.error('Erro ao buscar notificações:', err)
      setNotifications([])
      setUnreadCount(0)
    }
  }, [user?.id])

  useEffect(() => {
    loadNotifications()
  }, [loadNotifications])

  const debouncedReload = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      loadNotifications()
    }, 300)
  }, [loadNotifications])

  useRealtimeSafe('notifications', debouncedReload)

  const markAsRead = async (id: string) => {
    try {
      await pb.collection('notifications').update(id, { read: true })
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
      setUnreadCount((prev) => Math.max(0, prev - 1))
    } catch (err) {
      console.error('Erro ao marcar notificação como lida:', err)
    }
  }

  const markAllAsRead = async () => {
    try {
      const unreadItems = notifications.filter((n) => !n.read)
      await Promise.all(
        unreadItems.map((n) => pb.collection('notifications').update(n.id, { read: true })),
      )
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
      setUnreadCount(0)
      toast.success('Todas as notificações foram marcadas como lidas.')
    } catch {
      toast.error('Erro ao atualizar notificações.')
    }
  }

  const getTargetLink = (item: NotificationItem) => {
    if (item.type === 'fatura_vencida') return '/financeiro'
    if (
      item.type === 'documento_expirando' ||
      item.type === 'expiry' ||
      item.type === 'document_expiry'
    )
      return '/documentos'
    if (item.type === 'tarefa_atrasada') return '/tarefas'
    return null
  }

  const getIcon = (type?: string) => {
    if (type === 'fatura_vencida') return <AlertCircle className="w-4 h-4 text-rose-600" />
    if (type === 'documento_expirando' || type === 'expiry')
      return <FileText className="w-4 h-4 text-amber-600" />
    if (type === 'tarefa_atrasada') return <CheckSquare className="w-4 h-4 text-blue-600" />
    return <Clock className="w-4 h-4 text-slate-500" />
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative text-slate-500 hover:text-slate-800 focus-visible:ring-0"
          title="Notificações"
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 bg-red-600 text-white text-[10px] font-black w-4 h-4 flex items-center justify-center rounded-full animate-pulse shadow-sm">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-80 sm:w-96 p-0 shadow-lg border border-slate-200 rounded-xl bg-white overflow-hidden"
      >
        <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-slate-900">Notificações</span>
            {unreadCount > 0 && (
              <Badge className="bg-red-100 text-red-800 hover:bg-red-100 border-red-200 text-[10px] px-1.5 py-0">
                {unreadCount} nova{unreadCount > 1 ? 's' : ''}
              </Badge>
            )}
          </div>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={markAllAsRead}
              className="text-xs text-blue-700 hover:text-blue-900 h-7 px-2 font-medium"
            >
              <CheckCheck className="w-3.5 h-3.5 mr-1" />
              Marcar todas
            </Button>
          )}
        </div>

        <ScrollArea className="max-h-[380px] divide-y divide-slate-100 overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs px-4">
              <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              Você não possui nenhuma notificação recente.
            </div>
          ) : (
            notifications.map((item) => {
              const link = getTargetLink(item)
              return (
                <div
                  key={item.id}
                  onClick={() => !item.read && markAsRead(item.id)}
                  className={`p-3 text-xs transition-colors cursor-pointer flex gap-3 items-start ${
                    !item.read
                      ? 'bg-blue-50/40 hover:bg-blue-50/70 border-l-2 border-l-blue-600'
                      : 'hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <div className="p-1.5 rounded-md bg-white border border-slate-200/80 shrink-0 shadow-xs mt-0.5">
                    {getIcon(item.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <p
                        className={`text-xs truncate ${
                          !item.read ? 'font-bold text-slate-900' : 'font-medium text-slate-700'
                        }`}
                      >
                        {item.title ||
                          (typeof item.message === 'string'
                            ? item.message.split('-')[0]?.trim()
                            : '') ||
                          'Aviso do Sistema'}
                      </p>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {(() => {
                          if (!item?.created) return '-'
                          try {
                            const d = new Date(item.created)
                            if (isNaN(d.getTime())) return '-'
                            return d.toLocaleDateString('pt-BR', {
                              timeZone: OFFICE_TIMEZONE,
                              day: '2-digit',
                              month: '2-digit',
                            })
                          } catch {
                            return '-'
                          }
                        })()}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">
                      {item.body || item.message || ''}
                    </p>
                    <div className="flex items-center justify-between mt-2 pt-1 border-t border-slate-100/80">
                      {link ? (
                        <Link
                          to={link}
                          onClick={() => {
                            if (!item.read) markAsRead(item.id)
                            setOpen(false)
                          }}
                          className="text-[11px] text-blue-700 hover:text-blue-900 font-semibold flex items-center gap-0.5"
                        >
                          Ver detalhes <ExternalLink className="w-3 h-3 ml-0.5" />
                        </Link>
                      ) : (
                        <span />
                      )}
                      {!item.read && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            markAsRead(item.id)
                          }}
                          className="text-[10px] text-slate-400 hover:text-blue-700 font-medium flex items-center gap-0.5"
                        >
                          <Check className="w-3 h-3" /> Lida
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
