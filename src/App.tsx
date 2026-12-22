import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider, useAuth } from '@/hooks/use-auth'
import { WhatsAppProvider } from '@/hooks/use-whatsapp-config'

import { Suspense, lazy } from 'react'
import { ErrorBoundary } from './components/error-boundary'
import { AssistenteRouteErrorBoundary } from './components/assistente-route-error-boundary'
import { RootRouteErrorBoundary } from './components/root-route-error-boundary'

// Vista Explodida carrega sob demanda (code-split, 3D CSS pesado).
const VistaExplodida = lazy(() => import('./pages/VistaExplodida'))

function VistaLazyFallback() {
  return (
    <div
      className="min-h-[420px] flex items-center justify-center p-6"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3 text-sm text-slate-500">
        <span
          className="h-4 w-4 rounded-full border-2 border-slate-300 border-t-blue-700 animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
        Carregando Vista Explodida...
      </div>
    </div>
  )
}
import Layout from './components/Layout'
import Index from './pages/Index'
import Login from './pages/Login'
import Agenda from './pages/Agenda'
import Documentos from './pages/Documentos'
import Tarefas from './pages/Tarefas'
import ChecklistGestor from './pages/ChecklistGestor'
import Resultados from './pages/Resultados'
import Usuarios from './pages/Usuarios'
import Portal from './pages/Portal'
import Financeiro from './pages/Financeiro'
import Contratos from './pages/Contratos'
import OrdensServico from './pages/OrdensServico'
import ContratoDetalhes from './pages/ContratoDetalhes'
import Integracoes from './pages/Integracoes'
import WhatsAppPage from './pages/WhatsApp'
import Auditoria from './pages/Auditoria'
import NotFound from './pages/NotFound'

function ProtectedRoute({
  children,
  allowedRoles,
  forbiddenRoles,
  customCondition,
  fallbackTo = '/',
}: {
  children: React.ReactNode
  allowedRoles?: string[]
  forbiddenRoles?: string[]
  customCondition?: boolean
  fallbackTo?: string
}) {
  const { user, isAuthenticated, loading } = useAuth()
  const location = useLocation()

  return (
    <ErrorBoundary
      fallbackTitle="Falha na verificação de acesso"
      fallbackMessage="Não foi possível validar suas credenciais nesta rota. Seus dados estão preservados — recarregue para tentar de novo (você permanece autenticado)."
      onReset={undefined}
    >
      <ProtectedRouteInner
        user={user}
        isAuthenticated={isAuthenticated}
        loading={loading}
        allowedRoles={allowedRoles}
        forbiddenRoles={forbiddenRoles}
        customCondition={customCondition}
        fallbackTo={fallbackTo}
      >
        {children}
      </ProtectedRouteInner>
    </ErrorBoundary>
  )
}

function ProtectedRouteInner({
  user,
  isAuthenticated,
  loading,
  allowedRoles,
  forbiddenRoles,
  customCondition,
  fallbackTo,
  children,
}: {
  user: ReturnType<typeof useAuth>['user']
  isAuthenticated: boolean
  loading: boolean
  allowedRoles?: string[]
  forbiddenRoles?: string[]
  customCondition?: boolean
  fallbackTo?: string
  children: React.ReactNode
}) {
  const location = useLocation()
  if (loading) return null
  if (!isAuthenticated)
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />

  const userRole = user?.role || 'client'

  if (forbiddenRoles && forbiddenRoles.includes(userRole)) {
    return <Navigate to={fallbackTo} replace />
  }

  if (allowedRoles && !allowedRoles.includes(userRole)) {
    return <Navigate to={fallbackTo} replace />
  }

  if (customCondition === false) {
    return <Navigate to={fallbackTo} replace />
  }

  return <>{children}</>
}

// /assistente carrega sob demanda (code-split): o chunk da página só é
// buscado quando a rota é acessada, dentro de um boundary próprio.
const AssistenteVila = lazy(() => import('./pages/AssistenteVila'))

function AssistenteLazyFallback() {
  return (
    <div
      className="min-h-[420px] flex items-center justify-center p-6"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3 text-sm text-slate-500">
        <span
          className="h-4 w-4 rounded-full border-2 border-slate-300 border-t-blue-700 animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
        Carregando assistente...
      </div>
    </div>
  )
}

const App = () => (
  <RootRouteErrorBoundary>
    <ErrorBoundary fallbackTitle="Erro inesperado na aplicação">
      <AuthProvider>
        <WhatsAppProvider>
          <BrowserRouter>
            <TooltipProvider>
              <Toaster />
              <Sonner position="top-right" />
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route element={<Layout />}>
                  <Route
                    path="/"
                    element={
                      <RootRouteErrorBoundary>
                        <Index />
                      </RootRouteErrorBoundary>
                    }
                  />
                  <Route
                    path="/portal"
                    element={
                      <ErrorBoundary fallbackTitle="Erro no Portal">
                        <Portal />
                      </ErrorBoundary>
                    }
                  />
                  <Route
                    path="/agenda"
                    element={
                      <ErrorBoundary fallbackTitle="Erro na Agenda">
                        <Agenda />
                      </ErrorBoundary>
                    }
                  />
                  <Route
                    path="/documentos"
                    element={
                      <ProtectedRoute
                        forbiddenRoles={['ovila_marketing', 'desenvolvedor', 'ovila_operacional']}
                        fallbackTo="/"
                      >
                        <ErrorBoundary fallbackTitle="Erro em Documentos">
                          <Documentos />
                        </ErrorBoundary>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/tarefas"
                    element={
                      <ProtectedRoute forbiddenRoles={['ovila_marketing']} fallbackTo="/assistente">
                        <ErrorBoundary fallbackTitle="Erro em Tarefas">
                          <Tarefas />
                        </ErrorBoundary>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/checklist-gestor"
                    element={
                      <ProtectedRoute allowedRoles={['admin']} fallbackTo="/">
                        <ErrorBoundary fallbackTitle="Erro no Checklist do Gestor">
                          <ChecklistGestor />
                        </ErrorBoundary>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/resultados"
                    element={
                      <ProtectedRoute allowedRoles={['admin', 'contador']} fallbackTo="/">
                        <ErrorBoundary fallbackTitle="Erro em Resultados">
                          <Resultados />
                        </ErrorBoundary>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/auditoria"
                    element={
                      <ProtectedRoute
                        allowedRoles={['admin', 'desenvolvedor', 'contador']}
                        fallbackTo="/"
                      >
                        <ErrorBoundary fallbackTitle="Erro em Auditoria">
                          <Auditoria />
                        </ErrorBoundary>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/usuarios"
                    element={
                      <ProtectedRoute
                        forbiddenRoles={['ovila_marketing', 'ovila_operacional', 'client']}
                        fallbackTo="/"
                      >
                        <ErrorBoundary fallbackTitle="Erro em Usuários">
                          <Usuarios />
                        </ErrorBoundary>
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/conhecimento" element={<Navigate to="/assistente" replace />} />
                  <Route
                    path="/assistente"
                    element={
                      <AssistenteRouteErrorBoundary>
                        <Suspense fallback={<AssistenteLazyFallback />}>
                          <AssistenteVila />
                        </Suspense>
                      </AssistenteRouteErrorBoundary>
                    }
                  />
                  <Route path="/chat" element={<Navigate to="/assistente" replace />} />
                  <Route
                    path="/vista-explodida"
                    element={
                      <RootRouteErrorBoundary>
                        <Suspense fallback={<VistaLazyFallback />}>
                          <VistaExplodida />
                        </Suspense>
                      </RootRouteErrorBoundary>
                    }
                  />
                  <Route path="/vista" element={<Navigate to="/vista-explodida" replace />} />
                  <Route
                    path="/financeiro"
                    element={
                      <ProtectedRoute
                        allowedRoles={['admin', 'contador', 'assistente', 'staff', 'employee']}
                        forbiddenRoles={[
                          'desenvolvedor',
                          'ovila_marketing',
                          'ovila_operacional',
                          'client',
                        ]}
                        fallbackTo="/"
                      >
                        <ErrorBoundary fallbackTitle="Erro no Financeiro">
                          <Financeiro />
                        </ErrorBoundary>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/contratos"
                    element={
                      <ProtectedRoute
                        forbiddenRoles={['ovila_marketing', 'ovila_operacional']}
                        fallbackTo="/"
                      >
                        <ErrorBoundary fallbackTitle="Erro em Contratos">
                          <Contratos />
                        </ErrorBoundary>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/contratos/:id"
                    element={
                      <ProtectedRoute
                        forbiddenRoles={['ovila_marketing', 'ovila_operacional']}
                        fallbackTo="/"
                      >
                        <ErrorBoundary fallbackTitle="Erro no Contrato">
                          <ContratoDetalhes />
                        </ErrorBoundary>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/ordens-servico"
                    element={
                      <ProtectedRoute
                        forbiddenRoles={['ovila_marketing', 'ovila_operacional', 'client']}
                        fallbackTo="/"
                      >
                        <ErrorBoundary fallbackTitle="Erro em Ordens de Serviço">
                          <OrdensServico />
                        </ErrorBoundary>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/whatsapp"
                    element={
                      <ProtectedRoute forbiddenRoles={['ovila_marketing']} fallbackTo="/assistente">
                        <WhatsAppPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/integracoes"
                    element={
                      <ProtectedRoute
                        allowedRoles={['admin', 'desenvolvedor']}
                        forbiddenRoles={['ovila_marketing', 'ovila_operacional', 'client']}
                        fallbackTo="/"
                      >
                        <ErrorBoundary fallbackTitle="Erro em Integrações">
                          <Integracoes />
                        </ErrorBoundary>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/configuracoes/whatsapp"
                    element={<Navigate to="/integracoes?tab=whatsapp" replace />}
                  />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
            </TooltipProvider>
          </BrowserRouter>
        </WhatsAppProvider>
      </AuthProvider>
    </ErrorBoundary>
  </RootRouteErrorBoundary>
)

export default App
