import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/hooks/use-auth'
import { WhatsAppProvider } from '@/hooks/use-whatsapp-config'

import Layout from './components/Layout'
import Index from './pages/Index'
import Login from './pages/Login'
import Agenda from './pages/Agenda'
import Documentos from './pages/Documentos'
import Tarefas from './pages/Tarefas'
import Resultados from './pages/Resultados'
import Usuarios from './pages/Usuarios'
import Conhecimento from './pages/KnowledgeBase'
import Chat from './pages/Chat'
import WhatsApp from './pages/WhatsApp'
import Portal from './pages/Portal'
import Financeiro from './pages/Financeiro'
import Contratos from './pages/Contratos'
import ContratoDetalhes from './pages/ContratoDetalhes'
import AssistenteVila from './pages/AssistenteVila'
import Integracoes from './pages/Integracoes'
import ChecklistGestor from './pages/ChecklistGestor'
import NotFound from './pages/NotFound'

const App = () => (
  <AuthProvider>
    <WhatsAppProvider>
      <BrowserRouter>
        <TooltipProvider>
          <Toaster />
          <Sonner position="top-right" />
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<Layout />}>
              <Route path="/" element={<Index />} />
              <Route path="/portal" element={<Portal />} />
              <Route path="/agenda" element={<Agenda />} />
              <Route path="/documentos" element={<Documentos />} />
              <Route path="/tarefas" element={<Tarefas />} />
              <Route path="/checklist-gestor" element={<ChecklistGestor />} />
              <Route path="/resultados" element={<Resultados />} />
              <Route path="/usuarios" element={<Usuarios />} />
              <Route path="/conhecimento" element={<Conhecimento />} />
              <Route path="/assistente" element={<AssistenteVila />} />
              <Route path="/chat" element={<Chat />} />
              <Route path="/financeiro" element={<Financeiro />} />
              <Route path="/contratos" element={<Contratos />} />
              <Route path="/contratos/:id" element={<ContratoDetalhes />} />
              <Route path="/integracoes" element={<Integracoes />} />
              <Route path="/configuracoes/whatsapp" element={<WhatsApp />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </TooltipProvider>
      </BrowserRouter>
    </WhatsAppProvider>
  </AuthProvider>
)

export default App
