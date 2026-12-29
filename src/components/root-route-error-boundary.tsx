/**
 * RootRouteErrorBoundary — boundary EXCLUSIVO da rota "/" (home/dashboard).
 *
 * Espelha o padrão da 0.0.310 (src/components/assistente-route-error-boundary.tsx):
 *  - componentDidCatch envia o crash para a coleção frontend_errors com kind
 *    dedicado ('root-boundary'), message + stack completo (error.stack +
 *    componentStack, separados pelo marcador padrão da casa);
 *  - o fallback mostra a CAUSA REAL (message do erro) numa caixa técnica e um
 *    botão "Tentar novamente" que apenas reseta o estado do boundary — SEM
 *    window.location.reload() (um reload neste ponto volta ao mesmo crash);
 *  - os widgets internos continuam cobertos pelo boundary inline por widget do
 *    Index.tsx — um crash de widget não chega até aqui (comportamento inalterado).
 *
 * Motivo da existência: o crash da home nunca chegava a frontend_errors — os
 * últimos registros eram de 22/11 enquanto o usuário via o ErrorBoundary em
 * 16/12. O boundary dedicado garante o registro a cada crash novo da rota.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { reportFrontendError } from '@/lib/frontend-error-report'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
  /** Stack técnico completo (erro + component stack) — exibido só em DEV. */
  stack: string
  showStack: boolean
}

function extractMessage(error: unknown): string {
  if (error instanceof Error) return error.message || 'Error'
  if (typeof error === 'string' && error) return error
  if (error && typeof error === 'object') {
    const obj = error as Record<string, unknown>
    if (typeof obj.message === 'string' && obj.message) return obj.message
  }
  try {
    const json = JSON.stringify(error)
    if (json && json !== '{}') return json.slice(0, 300)
  } catch {
    /* não serializável */
  }
  return 'erro desconhecido'
}

/** Stack completo só em DEV/diagnóstico; em produção nunca vaza para a tela. */
const SHOW_STACK = Boolean(import.meta.env.DEV)

export class RootRouteErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, message: '', stack: '', showStack: false }
  }

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return {
      hasError: true,
      message: extractMessage(error),
      stack: SHOW_STACK
        ? [error instanceof Error ? error.stack : String(error)].filter(Boolean).join('\n')
        : '',
      showStack: false,
    }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Mesmo mecanismo da casa (e da 0.0.310): POST /backend/v1/frontend-error-log
    // com keepalive, componentStack junto do stack do erro. ENVIADO SEMPRE (dev
    // e produção): o crash da home nunca chegava a frontend_errors — garantir
    // que o próximo crash nunca fique invisível como os de 22/11→16/12.
    const stack = [error?.stack, errorInfo?.componentStack]
      .filter(Boolean)
      .join('\n---component stack---\n')
    reportFrontendError('root-boundary', {
      message: error?.message || String(error),
      raw: error,
      stack,
    })
    try {
      console.error('[RootRouteErrorBoundary]', error, errorInfo)
    } catch {
      /* noop */
    }
  }

  handleRetry = () => {
    // Reset do estado do boundary — remonta <Index /> sem recarregar a página.
    this.setState({ hasError: false, message: '', stack: '', showStack: false })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-4 sm:p-6 bg-slate-50">
          <div className="max-w-xl w-full bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-600 mx-auto flex items-center justify-center shadow-xs">
              <AlertCircle className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-bold text-slate-900">
                Falha ao carregar o painel principal
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                O Dashboard não pôde ser exibido. Seus dados estão preservados.
                {SHOW_STACK
                  ? ' Causa real do erro:'
                  : ' Tente recarregar a página; se persistir, o erro já foi registrado para a equipe.'}
              </p>
              {/* DEV/diagnóstico: causa real (message) + stack completo
                  expansível. Produção: mensagem genérica, nada de stack. */}
              {SHOW_STACK && (
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-left font-mono text-xs text-rose-700 font-bold break-all">
                  {this.state.message || 'erro desconhecido'}
                </div>
              )}
              {SHOW_STACK && this.state.stack && (
                <div className="text-left">
                  <button
                    type="button"
                    onClick={() => this.setState((prev) => ({ showStack: !prev.showStack }))}
                    className="text-[11px] text-blue-700 hover:text-blue-900 font-medium flex items-center gap-1"
                  >
                    {this.state.showStack ? 'Ocultar stack trace' : 'Ver stack trace completa'}
                  </button>
                  {this.state.showStack && (
                    <pre className="mt-2 p-2.5 bg-slate-900 text-slate-100 rounded-lg text-[10px] font-mono max-h-56 overflow-y-auto whitespace-pre-wrap">
                      {this.state.stack}
                    </pre>
                  )}
                </div>
              )}
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button
                size="sm"
                onClick={this.handleRetry}
                className="bg-blue-700 hover:bg-blue-800 text-white text-xs"
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                Tentar novamente
              </Button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
