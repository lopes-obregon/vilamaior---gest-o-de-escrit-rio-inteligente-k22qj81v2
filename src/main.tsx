/* Main entry point for the application - renders the root React component */
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './main.css'
import pb from './lib/pocketbase/client'
import { reportFrontendError } from './lib/frontend-error-report'

// @skip-protected: Do not remove. Required for React rendering.
createRoot(document.getElementById('root')!).render(<App />)

// ---------------------------------------------------------------------------
// Diagnóstico global de erros fora da árvore React.
// Erros assíncronos (promises rejeitadas, callbacks de realtime, timers) NÃO
// são capturados por nenhum ErrorBoundary e antes desapareciam do console do
// usuário — impossibilitando o diagnóstico do crash da home. Aqui eles são
// registrados com stack completo; nada é engolido nem simulado.
// ---------------------------------------------------------------------------
function reportGlobalError(kind: string, detail: unknown) {
  try {
    // biome-ignore lint/suspicious/noConsole: diagnóstico intencional
    console.error(`[Diagnóstico Global][${kind}]`, detail)
  } catch {
    /* ignore */
  }
  // Envia ao backend (POST /frontend-error-log → coleção frontend_errors).
  // Antes só console.error: o crash da home no celular nunca chegava ao
  // servidor, e a coleção frontend_errors permanecia vazia.
  reportFrontendError(kind, detail)
}

window.addEventListener('error', (event) => {
  // P10 fechamento: passa o Event INTEIRO — safePreview extrai .error, target,
  // filename/lineno. Passar só event.error||event.message perdia os erros de
  // resource (sem .error) e virava "[object Event]" no frontend_errors.
  reportGlobalError('window.onerror', event.error || event.message || event)
})

window.addEventListener('unhandledrejection', (event) => {
  reportGlobalError('unhandledrejection', event.reason)
})

// Sessão corrompida no localStorage: existe token válido, mas sem registro de
// usuário. Nesse estado o app navegava para / e caía de volta em /login em
// loop, com a impressão de "credenciais erradas". Limpa ANTES do primeiro
// render (o AuthProvider já trata o caso normal de token ausente/inválido).
try {
  if (pb.authStore.isValid && !pb.authStore.record?.id) {
    pb.authStore.clear()
  }
} catch {
  /* ignore */
}
