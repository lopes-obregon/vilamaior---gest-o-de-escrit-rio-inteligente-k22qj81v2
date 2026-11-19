/* Main entry point for the application - renders the root React component */
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './main.css'
import pb from './lib/pocketbase/client'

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
}

window.addEventListener('error', (event) => {
  reportGlobalError('window.onerror', event.error || event.message)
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
