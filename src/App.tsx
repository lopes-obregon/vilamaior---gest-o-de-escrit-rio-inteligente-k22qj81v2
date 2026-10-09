import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/hooks/use-auth'
import { WhatsAppProvider } from '@/hooks/use-whatsapp-config'

import { ErrorBoundary } from './components/error-boundary'
import Layout from './components/Layout'
import Index from './pages/Index'
import Login from './pages/Login'
import Agenda from './pages/Agenda'
import Documentos from './pages/Documentos'
import Tarefas from './pages/Tarefas'
import ChecklistGestor from './pages/ChecklistGestor'
import Resultados from './pages/Resultados'
import Usuarios from './pages/Usuarios'
import WhatsApp from './pages/WhatsApp'
import Portal from './pages/Portal'
import Financeiro from './pages/Financeiro'
import Contratos from './pages/Contratos'
import ContratoDetalhes from './pages/ContratoDetalhes'
import AssistenteVila from './pages/AssistenteVila'
import Integracoes from './pages/Integracoes'
import WhatsAppPage from './pages/WhatsApp'
import Auditoria from './pages/Auditoria'
import NotFound from './pages/NotFound'

const App = () => (
  <AuthProvider>
    <WhatsAppProvider>
      <BrowserRouter>
        <TooltipProvider>
          <Toaster />
          <Sonner position="top-right" />
          <ErrorBoundary fallbackTitle="Erro inesperado na aplicação">
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route element={<Layout />}>
                <Route
                  path="/"
                  element={
                    <ErrorBoundary fallbackTitle="Erro no Dashboard">
                      <Index />
                    </ErrorBoundary>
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
                    <ErrorBoundary fallbackTitle="Erro em Documentos">
                      <Documentos />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="/tarefas"
                  element={
                    <ErrorBoundary fallbackTitle="Erro em Tarefas">
                      <Tarefas />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="/checklist-gestor"
                  element={
                    <ErrorBoundary fallbackTitle="Erro no Checklist do Gestor">
                      <ChecklistGestor />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="/resultados"
                  element={
                    <ErrorBoundary fallbackTitle="Erro em Resultados">
                      <Resultados />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="/auditoria"
                  element={
                    <ErrorBoundary fallbackTitle="Erro em Auditoria">
                      <Auditoria />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="/usuarios"
                  element={
                    <ErrorBoundary fallbackTitle="Erro em Usuários">
                      <Usuarios />
                    </ErrorBoundary>
                  }
                />
                <Route path="/conhecimento" element={<Navigate to="/assistente" replace />} />
                <Route
                  path="/assistente"
                  element={
                    <ErrorBoundary fallbackTitle="Erro no Assistente Vila">
                      <AssistenteVila />
                    </ErrorBoundary>
                  }
                />
                <Route path="/chat" element={<Navigate to="/assistente" replace />} />
                <Route
                  path="/financeiro"
                  element={
                    <ErrorBoundary fallbackTitle="Erro no Financeiro">
                      <Financeiro />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="/contratos"
                  element={
                    <ErrorBoundary fallbackTitle="Erro em Contratos">
                      <Contratos />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="/contratos/:id"
                  element={
                    <ErrorBoundary fallbackTitle="Erro no Contrato">
                      <ContratoDetalhes />
                    </ErrorBoundary>
                  }
                />
                <Route path="/whatsapp" element={<WhatsAppPage />} />
                <Route
                  path="/integracoes"
                  element={
                    <ErrorBoundary fallbackTitle="Erro em Integrações">
                      <Integracoes />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="/configuracoes/whatsapp"
                  element={<Navigate to="/integracoes?tab=whatsapp" replace />}
                />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </ErrorBoundary>
        </TooltipProvider>
      </BrowserRouter>
    </WhatsAppProvider>
  </AuthProvider>
)

export default App
