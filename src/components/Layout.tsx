import { Outlet, Navigate, Link, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import {
  LayoutDashboard,
  Calendar,
  FileText,
  CheckSquare,
  ClipboardCheck,
  BarChart,
  Users,
  MessageSquare,
  BookOpen,
  Settings,
  Bell,
  LogOut,
  Menu,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  Bot,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useState, useEffect } from 'react'
import { useRealtime } from '@/hooks/use-realtime'
import { api } from '@/services/api'
import { cn } from '@/lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { OfficeSettingsDialog } from '@/components/office-settings-dialog'
import { GlobalSearch } from '@/components/global-search'
import { NotificationBell } from '@/components/notification-bell'
import { Building2, Plug } from 'lucide-react'

const SIDEBAR_COLLAPSED_KEY = 'sidebar-collapsed'

export default function Layout() {
  const { user, isAuthenticated, signOut, loading } = useAuth()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [notifs, setNotifs] = useState(0)
  const [waUnreadCount, setWaUnreadCount] = useState(0)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true'
    } catch {
      return false
    }
  })

  const [officeSettingsOpen, setOfficeSettingsOpen] = useState(false)

  const toggleCollapsed = () => {
    const next = !collapsed
    setCollapsed(next)
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next))
    } catch {
      // ignore
    }
  }

  const loadNotifs = () => {
    if (user)
      api.getNotifications(user.id).then((res) => setNotifs(res.filter((n: any) => !n.read).length))
  }

  const loadWaUnread = () => {
    if (!isAuthenticated)
      return api
        .getAllWhatsAppMessages(300)
        .then((res) => {
          const items = (res?.items as any[]) || []
          const unread = items.filter(
            (m) =>
              m &&
              m.direction === 'inbound' &&
              m.read !== true &&
              m.status !== 'triada' &&
              m.status !== 'respondida',
          ).length
          setWaUnreadCount(unread)
        })
        .catch(() => {})
  }

  useEffect(() => {
    loadNotifs()
  }, [user])
  useRealtime('notifications', loadNotifs)

  useEffect(() => {
    loadWaUnread()
  }, [isAuthenticated, location.pathname])
  useRealtime('whatsapp_messages', loadWaUnread)

  if (loading)
    return <div className="min-h-screen flex items-center justify-center">Carregando...</div>
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />

  if (user?.role === 'client' && location.pathname !== '/portal') {
    return <Navigate to="/portal" replace />
  }

  const nav = [
    {
      name: 'Dashboard',
      href: '/',
      icon: LayoutDashboard,
      roles: ['admin', 'contador', 'assistente', 'staff', 'employee', 'viewer'],
    },
    { name: 'Meu Portal', href: '/portal', icon: LayoutDashboard, roles: ['client'] },
    {
      name: 'Agenda',
      href: '/agenda',
      icon: Calendar,
      roles: ['admin', 'contador', 'assistente', 'staff', 'employee', 'viewer'],
    },
    {
      name: 'Documentos',
      href: '/documentos',
      icon: FileText,
      roles: ['admin', 'contador', 'assistente', 'staff', 'employee', 'viewer'],
    },
    {
      name: 'Tarefas',
      href: '/tarefas',
      icon: CheckSquare,
      roles: ['admin', 'contador', 'assistente', 'staff', 'employee', 'viewer'],
    },
    {
      name: 'Checklist do Gestor',
      href: '/checklist-gestor',
      icon: ClipboardCheck,
      roles: ['admin'],
    },
    { name: 'Resultados', href: '/resultados', icon: BarChart, roles: ['admin', 'contador'] },
    {
      name: 'Clientes & Equipe',
      href: '/usuarios',
      icon: Users,
      roles: ['admin', 'contador', 'assistente', 'staff', 'employee'],
    },
    {
      name: 'Contratos',
      href: '/contratos',
      icon: FileText,
      roles: ['admin', 'contador', 'assistente', 'staff', 'employee'],
    },
    {
      name: 'Financeiro',
      href: '/financeiro',
      icon: DollarSign,
      roles: ['admin', 'contador', 'assistente', 'staff', 'employee'],
    },
    {
      name: 'WhatsApp',
      href: '/whatsapp',
      icon: MessageSquare,
      roles: ['admin', 'contador', 'assistente', 'staff', 'employee'],
    },
    {
      name: 'Ô Vila!',
      href: '/assistente',
      icon: Bot,
      roles: ['admin', 'contador', 'assistente', 'staff', 'employee'],
    },
    { name: 'Integrações', href: '/integracoes', icon: Plug, roles: ['admin'] },
  ]

  const filteredNav = nav.filter((item) => item.roles.includes(user?.role || 'client'))
  const currentName = filteredNav.find((n) => n.href === location.pathname)?.name || ''

  const sidebarWidth = collapsed ? 'w-16' : 'w-64'
  const showText = !collapsed

  const renderNavLink = (item: (typeof nav)[number]) => {
    const isActive =
      location.pathname === item.href ||
      (item.href === '/contratos' && location.pathname.startsWith('/contratos'))
    const isWhatsApp = item.href === '/whatsapp'
    const showWaBadge = isWhatsApp && waUnreadCount > 0

    const linkContent = (
      <Link
        key={item.name}
        to={item.href}
        onClick={() => setMenuOpen(false)}
        className={cn(
          'flex items-center gap-3 p-3 rounded-lg hover:bg-blue-800 transition-colors duration-200 relative',
          'animate-fade-in',
          isActive ? 'bg-blue-800 text-teal-400 font-medium' : 'text-slate-300',
          collapsed && 'justify-center',
        )}
      >
        <div className="relative shrink-0">
          <item.icon size={20} />
          {collapsed && showWaBadge && (
            <span className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-emerald-500 text-white text-[9px] font-black flex items-center justify-center shadow-xs animate-pulse">
              {waUnreadCount > 99 ? '99+' : waUnreadCount}
            </span>
          )}
        </div>
        {showText && (
          <div className="flex items-center justify-between flex-1 min-w-0">
            <span className="truncate">{item.name}</span>
            {showWaBadge && (
              <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center shadow-xs animate-pulse">
                {waUnreadCount > 99 ? '99+' : waUnreadCount}
              </span>
            )}
          </div>
        )}
      </Link>
    )

    if (collapsed) {
      return (
        <Tooltip key={item.name} delayDuration={200}>
          <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
          <TooltipContent
            side="right"
            className="bg-blue-950 text-white border-blue-800 flex items-center gap-2"
          >
            <span>{item.name}</span>
            {showWaBadge && (
              <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-white text-[10px] font-bold">
                {waUnreadCount} não lida{waUnreadCount > 1 ? 's' : ''}
              </span>
            )}
          </TooltipContent>
        </Tooltip>
      )
    }

    return linkContent
  }

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden">
      {/* Sidebar Desktop */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 bg-blue-900 text-white transform transition-all duration-300 md:relative md:translate-x-0',
          sidebarWidth,
          menuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div
          className={cn(
            'flex items-center border-b border-blue-800 h-16 shrink-0',
            collapsed ? 'justify-center p-2' : 'justify-between p-4',
          )}
        >
          {!collapsed && <span className="text-xl font-bold tracking-tight">Gestor Office</span>}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden text-white"
            onClick={() => setMenuOpen(false)}
          >
            ✕
          </Button>
        </div>
        <nav
          className={cn(
            'space-y-1 overflow-y-auto overflow-x-hidden h-[calc(100vh-8rem)]',
            collapsed ? 'p-2' : 'p-4',
          )}
        >
          {filteredNav.map(renderNavLink)}
        </nav>
        {/* Escritório Settings Button in Sidebar & Collapse Toggle */}
        <div
          className={cn(
            'absolute bottom-0 left-0 right-0 border-t border-blue-800 h-16 flex items-center',
            collapsed ? 'justify-center p-2' : 'justify-between px-3',
          )}
        >
          {(user?.role === 'admin' || user?.role === 'employee') && (
            <>
              {collapsed ? (
                <Tooltip delayDuration={200}>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setOfficeSettingsOpen(true)}
                      className="text-slate-300 hover:text-white hover:bg-blue-800 transition-colors"
                      title="Dados do Escritório"
                    >
                      <Building2 size={18} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="bg-blue-950 text-white border-blue-800">
                    Dados do Escritório
                  </TooltipContent>
                </Tooltip>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setOfficeSettingsOpen(true)}
                  className="text-slate-300 hover:text-white hover:bg-blue-800 transition-colors text-xs font-medium px-2 h-8 flex items-center gap-1.5"
                >
                  <Building2 size={15} />
                  <span>Dados Escritório</span>
                </Button>
              )}
            </>
          )}

          <Button
            variant="ghost"
            size="icon"
            onClick={toggleCollapsed}
            className="text-slate-300 hover:text-white hover:bg-blue-800 transition-colors shrink-0"
          >
            {collapsed ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 md:px-8 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMenuOpen(true)}
          >
            <Menu className="w-5 h-5 text-slate-700" />
          </Button>
          <div className="hidden md:flex items-center gap-4 flex-1 max-w-xl mx-4">
            <GlobalSearch />
          </div>
          <div className="flex items-center gap-4 ml-auto">
            <div className="relative">
              <NotificationBell />
            </div>
            <div className="h-8 w-px bg-slate-200 hidden md:block"></div>
            <span className="text-sm font-medium text-slate-700 hidden md:block">{user?.name}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={signOut}
              className="text-slate-600 hover:text-red-600"
            >
              <LogOut className="w-4 h-4 md:mr-2" /> <span className="hidden md:inline">Sair</span>
            </Button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 md:p-8 bg-slate-50">
          <Outlet />
        </main>
      </div>

      <OfficeSettingsDialog open={officeSettingsOpen} onOpenChange={setOfficeSettingsOpen} />
    </div>
  )
}
