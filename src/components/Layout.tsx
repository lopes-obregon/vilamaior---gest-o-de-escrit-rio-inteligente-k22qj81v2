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
import { useRealtimeSafe } from '@/hooks/use-realtime-safe'
import { api } from '@/services/api'
import { cn } from '@/lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { OfficeSettingsDialog } from '@/components/office-settings-dialog'
import { GlobalSearch } from '@/components/global-search'
import { NotificationBell } from '@/components/notification-bell'
import { Building2, Plug, ShieldCheck } from 'lucide-react'
import { ErrorBoundary } from '@/components/error-boundary'

const SIDEBAR_COLLAPSED_KEY = 'sidebar-collapsed'

export default function Layout() {
  const {
    user,
    isAuthenticated,
    signOut,
    loading,
    canViewClients,
    canViewFinancial,
    canViewIntegrations,
    isMarketing,
    isOperacional,
  } = useAuth()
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
    if (user?.id) {
      api
        .getNotifications(user.id)
        .then((res) => {
          const list = Array.isArray(res) ? res : []
          setNotifs(list.filter((n: any) => n && !n.read).length)
        })
        .catch(() => setNotifs(0))
    }
  }

  const loadWaUnread = () => {
    if (!isAuthenticated) {
      setWaUnreadCount(0)
      return
    }
    api
      .getAllWhatsAppMessages(300)
      .then((res) => {
        try {
          const items = Array.isArray(res?.items) ? (res.items as any[]) : []
          const unread = items.filter(
            (m: any) =>
              m &&
              typeof m === 'object' &&
              String(m.direction || '').toLowerCase() === 'inbound' &&
              m.read !== true &&
              m.status !== 'triada' &&
              m.status !== 'respondida',
          ).length
          setWaUnreadCount(unread)
        } catch {
          setWaUnreadCount(0)
        }
      })
      .catch(() => {
        setWaUnreadCount(0)
      })
  }

  useEffect(() => {
    loadNotifs()
  }, [user])
  useRealtimeSafe('notifications', loadNotifs)

  useEffect(() => {
    loadWaUnread()
  }, [isAuthenticated, location.pathname])
  useRealtimeSafe('whatsapp_messages', loadWaUnread)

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
      roles: ['admin', 'desenvolvedor', 'contador', 'assistente', 'staff', 'employee', 'viewer'],
    },
    { name: 'Meu Portal', href: '/portal', icon: LayoutDashboard, roles: ['client'] },
    {
      name: 'Agenda',
      href: '/agenda',
      icon: Calendar,
      roles: ['admin', 'desenvolvedor', 'contador', 'assistente', 'staff', 'employee', 'viewer'],
    },
    {
      name: 'Documentos',
      href: '/documentos',
      icon: FileText,
      // Desenvolvedor NÃO vê documentos de clientes; Marketing não vê clientes/documentos
      roles: ['admin', 'contador', 'assistente', 'staff', 'employee', 'viewer'],
    },
    {
      name: 'Tarefas',
      href: '/tarefas',
      icon: CheckSquare,
      // Ô Vila Operacional tem acesso a Tarefas/Obrigações
      roles: [
        'admin',
        'desenvolvedor',
        'ovila_operacional',
        'contador',
        'assistente',
        'staff',
        'employee',
        'viewer',
      ],
    },
    {
      name: 'Checklist do Gestor',
      href: '/checklist-gestor',
      icon: ClipboardCheck,
      roles: ['admin'],
    },
    { name: 'Resultados', href: '/resultados', icon: BarChart, roles: ['admin', 'contador'] },
    {
      name: 'Auditoria & IA',
      href: '/auditoria',
      icon: ShieldCheck,
      roles: ['admin', 'desenvolvedor', 'contador'],
    },
    {
      name: 'Clientes & Equipe',
      href: '/usuarios',
      icon: Users,
      // Marketing e Operacional NÃO acessam módulo de clientes (Operacional vê pendências só por código)
      roles: ['admin', 'desenvolvedor', 'contador', 'assistente', 'staff', 'employee'],
    },
    {
      name: 'Ordens de Serviço',
      href: '/ordens-servico',
      icon: ClipboardCheck,
      roles: ['admin', 'desenvolvedor', 'contador', 'assistente', 'staff', 'employee'],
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
      // Desenvolvedor, Marketing e Operacional NÃO acessam Financeiro
      roles: ['admin', 'contador', 'assistente', 'staff', 'employee'],
    },
    {
      name: 'WhatsApp',
      href: '/whatsapp',
      icon: MessageSquare,
      // WhatsApp / Atendimento
      roles: ['admin', 'desenvolvedor', 'contador', 'assistente', 'staff', 'employee'],
    },
    {
      name: isMarketing ? 'Módulo Marketing (Ô Vila!)' : 'Ô Vila!',
      href: '/assistente',
      icon: Bot,
      // Marketing e Operacional acessam a IA Ô Vila
      roles: [
        'admin',
        'desenvolvedor',
        'ovila_marketing',
        'ovila_operacional',
        'contador',
        'assistente',
        'staff',
        'employee',
      ],
    },
    {
      name: 'Integrações',
      href: '/integracoes',
      icon: Plug,
      // Desenvolvedor configura módulos e integrações; Marketing e Operacional NÃO têm acesso
      roles: ['admin', 'desenvolvedor'],
    },
  ]

  const filteredNav = nav.filter((item) => {
    if (!item.roles.includes(user?.role || 'client')) return false
    // Regra explícita: Marketing não vê clientes nem documentos nem financeiro
    if (
      isMarketing &&
      (item.href === '/usuarios' ||
        item.href === '/financeiro' ||
        item.href === '/documentos' ||
        item.href === '/contratos' ||
        item.href === '/integracoes')
    ) {
      return false
    }
    // Regra explícita: Operacional não vê financeiro nem clientes nem integrações
    if (
      isOperacional &&
      (item.href === '/financeiro' ||
        item.href === '/usuarios' ||
        item.href === '/integracoes' ||
        item.href === '/contratos')
    ) {
      return false
    }
    return true
  })
  const currentName = filteredNav.find((n) => n.href === location.pathname)?.name || ''

  const sidebarWidth = collapsed ? 'w-16' : 'w-64'
  const showText = !collapsed
  const isWhatsAppRoute = location.pathname === '/whatsapp'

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
      {/* Backdrop mobile quando a barra lateral está aberta */}
      {menuOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 bg-slate-950/60 z-40 md:hidden backdrop-blur-xs transition-opacity"
        />
      )}

      {/* Sidebar Desktop e Drawer Mobile */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 bg-blue-900 text-white transform transition-all duration-300 md:relative md:translate-x-0 shrink-0 flex flex-col',
          sidebarWidth,
          menuOpen ? 'w-64 translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0',
        )}
      >
        <div
          className={cn(
            'flex items-center border-b border-blue-800 h-16 shrink-0',
            collapsed ? 'md:justify-center p-2' : 'justify-between p-4',
            menuOpen && 'justify-between p-4',
          )}
        >
          {(!collapsed || menuOpen) && (
            <span className="text-xl font-bold tracking-tight">Gestor Office</span>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden text-white hover:bg-blue-800"
            onClick={() => setMenuOpen(false)}
            aria-label="Fechar menu"
          >
            ✕
          </Button>
        </div>
        <nav
          className={cn(
            'space-y-1 overflow-y-auto overflow-x-hidden flex-1 py-3',
            collapsed ? 'p-2' : 'p-3 md:p-4',
          )}
        >
          {filteredNav.map(renderNavLink)}
        </nav>
        {/* Escritório Settings Button in Sidebar & Collapse Toggle */}
        <div
          className={cn(
            'border-t border-blue-800 h-16 shrink-0 flex items-center bg-blue-900',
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
            <ErrorBoundary inline fallbackTitle="Busca global indisponível">
              <GlobalSearch />
            </ErrorBoundary>
          </div>
          <div className="flex items-center gap-4 ml-auto">
            <div className="relative">
              <ErrorBoundary inline fallbackTitle="Notificações indisponíveis">
                <NotificationBell />
              </ErrorBoundary>
            </div>
            <div className="h-8 w-px bg-slate-200 hidden md:block"></div>
            <span className="text-sm font-medium text-slate-700 hidden md:block">
              {user?.name || user?.email || 'Usuário'}
            </span>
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
        <main
          className={cn(
            'flex-1 min-h-0 bg-slate-50',
            isWhatsAppRoute
              ? 'p-2 sm:p-3 md:p-4 lg:p-6 overflow-hidden flex flex-col'
              : 'overflow-y-auto p-4 md:p-8',
          )}
        >
          <Outlet />
        </main>
      </div>
      <OfficeSettingsDialog open={officeSettingsOpen} onOpenChange={setOfficeSettingsOpen} />
    </div>
  )
}
