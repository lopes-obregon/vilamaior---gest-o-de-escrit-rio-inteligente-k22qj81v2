import { Outlet, Navigate, Link, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import {
  LayoutDashboard,
  Calendar,
  FileText,
  CheckSquare,
  BarChart,
  Users,
  MessageSquare,
  BookOpen,
  Settings,
  Bell,
  LogOut,
  Menu,
  DollarSign,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useState, useEffect } from 'react'
import { useRealtime } from '@/hooks/use-realtime'
import { api } from '@/services/api'

export default function Layout() {
  const { user, isAuthenticated, signOut, loading } = useAuth()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [notifs, setNotifs] = useState(0)

  const loadNotifs = () => {
    if (user)
      api.getNotifications(user.id).then((res) => setNotifs(res.filter((n: any) => !n.read).length))
  }

  useEffect(() => {
    loadNotifs()
  }, [user])
  useRealtime('notifications', loadNotifs)

  if (loading)
    return <div className="min-h-screen flex items-center justify-center">Carregando...</div>
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />

  if (user?.role === 'client' && location.pathname !== '/portal') {
    return <Navigate to="/portal" replace />
  }

  const nav = [
    { name: 'Dashboard', href: '/', icon: LayoutDashboard, roles: ['admin', 'employee'] },
    { name: 'Meu Portal', href: '/portal', icon: LayoutDashboard, roles: ['client'] },
    { name: 'Agenda', href: '/agenda', icon: Calendar, roles: ['admin', 'employee'] },
    { name: 'Documentos', href: '/documentos', icon: FileText, roles: ['admin', 'employee'] },
    { name: 'Tarefas', href: '/tarefas', icon: CheckSquare, roles: ['admin', 'employee'] },
    { name: 'Resultados', href: '/resultados', icon: BarChart, roles: ['admin'] },
    { name: 'Clientes & Equipe', href: '/usuarios', icon: Users, roles: ['admin', 'employee'] },
    {
      name: 'Base de Conhecimento',
      href: '/conhecimento',
      icon: BookOpen,
      roles: ['admin', 'employee'],
    },
    { name: 'Financeiro', href: '/financeiro', icon: DollarSign, roles: ['admin', 'employee'] },
    { name: 'Chat Mei', href: '/chat', icon: MessageSquare, roles: ['admin', 'employee'] },
    { name: 'WhatsApp', href: '/configuracoes/whatsapp', icon: Settings, roles: ['admin'] },
  ]

  const filteredNav = nav.filter((item) => item.roles.includes(user?.role || 'client'))

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden">
      {/* Sidebar Desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-blue-900 text-white transform transition-transform duration-300 md:relative md:translate-x-0 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex items-center justify-between p-4 border-b border-blue-800">
          <span className="text-xl font-bold tracking-tight">Gestor Office</span>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden text-white"
            onClick={() => setMenuOpen(false)}
          >
            ✕
          </Button>
        </div>
        <nav className="p-4 space-y-1 overflow-y-auto h-[calc(100vh-4rem)]">
          {filteredNav.map((item) => (
            <Link
              key={item.name}
              to={item.href}
              onClick={() => setMenuOpen(false)}
              className={`flex items-center gap-3 p-3 rounded-lg hover:bg-blue-800 transition-colors ${location.pathname === item.href ? 'bg-blue-800 text-teal-400 font-medium' : 'text-slate-300'}`}
            >
              <item.icon size={20} /> {item.name}
            </Link>
          ))}
        </nav>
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
          <div className="hidden md:block text-slate-800 font-medium">
            {filteredNav.find((n) => n.href === location.pathname)?.name || ''}
          </div>
          <div className="flex items-center gap-4 ml-auto">
            <div className="relative cursor-pointer">
              <Bell className="w-5 h-5 text-slate-500 hover:text-slate-800 transition-colors" />
              {notifs > 0 && (
                <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-bold w-4 h-4 flex items-center justify-center rounded-full animate-bounce">
                  {notifs}
                </span>
              )}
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
    </div>
  )
}
