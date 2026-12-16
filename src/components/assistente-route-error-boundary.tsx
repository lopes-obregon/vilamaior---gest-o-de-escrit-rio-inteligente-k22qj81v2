/**
 * AssistenteRouteErrorBoundary — boundary EXCLUSIVO da rota /assistente.
 *
 * Diferença do boundary genérico (src/components/error-boundary.tsx): aqui o
 * componentDidCatch envia o crash para a coleção frontend_errors com kind
 * dedicado ('assistente-route-boundary') e componentStack no campo stack,
 * e o fallback mostra a CAUSA REAL (message do erro) na tela com botão
 * "Tentar novamente" que apenas reseta o estado do boundary (sem reload) —
 * o padrão do ErrorBoundary da 0.0.294.
 *
 * Motivo da existência: o crash do /assistente nunca chegava ao log de
 * frontend_errors — o relator deduplica por kind+mensagem e o boundary
 * genérico não é o primeiro a ver o erro nesta rota. Um boundary próprio
 * garante o registro a cada crash novo desta rota.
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

export class AssistenteRouteErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { hasError: true, message: extractMessage(error) }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // (a) mesmo mecanismo da casa: POST /backend/v1/frontend-error-log com
    // keepalive, com componentStack junto do stack do erro.
    const stack = [error?.stack, errorInfo?.componentStack]
      .filter(Boolean)
      .join('\n---component stack---\n')
    reportFrontendError('assistente-route-boundary', {
      message: error?.message || String(error),
      raw: error,
      stack,
    })
    try {
      console.error('[AssistenteRouteErrorBoundary]', error, errorInfo)
    } catch {
      /* noop */
    }
  }

  handleRetry = () => {
    // (b) reset do estado do boundary — remonta a children (lazy + página).
    this.setState({ hasError: false, message: '' })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[420px] flex items-center justify-center p-4 sm:p-6 bg-slate-50">
          <div className="max-w-xl w-full bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-600 mx-auto flex items-center justify-center shadow-xs">
              <AlertCircle className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-bold text-slate-900">
                Falha ao carregar o Assistente Ô Vila!
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                O assistente não pôde ser exibido. Seus dados estão preservados. Causa real do erro:
              </p>
              {/* Causa real na tela (message do erro) */}
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-left font-mono text-xs text-rose-700 font-bold break-all">
                {this.state.message || 'erro desconhecido'}
              </div>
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
