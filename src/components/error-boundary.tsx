import React, { Component, type ReactNode } from 'react'
import { AlertCircle, RefreshCw, Home, Copy, Check, ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { reportFrontendError } from '@/lib/frontend-error-report'

interface Props {
  children: ReactNode
  fallbackTitle?: string
  /**
   * Mensagem amigável exibida no fallback. O placeholder "{erro}" é
   * substituído pela MENSAGEM TÉCNICA real do erro capturado — garante que
   * nenhum fallback da aplicação fique sem a causa legível na tela (a caixa
   * de diagnóstico técnico também sempre mostra name+message).
   */
  fallbackMessage?: string
  inline?: boolean
  onReset?: () => void
}

interface State {
  hasError: boolean
  error: Error | any | null
  errorInfo: React.ErrorInfo | null
  copied: boolean
  showDetails: boolean
}

function extractErrorDetails(error: unknown, errorInfo: React.ErrorInfo | null) {
  let name = 'Error'
  let message = 'Ocorreu um erro inesperado durante a renderização.'
  let stack = ''
  let componentStack = errorInfo?.componentStack || ''

  if (error instanceof Error) {
    name = error.name || 'Error'
    message = error.message || message
    stack = error.stack || ''
  } else if (typeof error === 'string') {
    message = error
  } else if (error && typeof error === 'object') {
    const errObj = error as Record<string, unknown>
    name = String(errObj.name || errObj.code || 'Error')
    message = String(errObj.message || errObj.error || JSON.stringify(error))
    stack = String(errObj.stack || '')
  }

  // Tenta extrair o primeiro componente da stack
  let componentLocation = ''
  if (componentStack) {
    const firstLine = componentStack
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l.startsWith('at '))
    if (firstLine) {
      componentLocation = firstLine.replace(/^at\s+/, '')
    }
  }

  return { name, message, stack, componentStack, componentLocation }
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      copied: false,
      showDetails: false,
    }
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    this.setState({ errorInfo })
    console.error('[ErrorBoundary] Capturou erro em tempo de execução:', error, errorInfo)
    // Envia o crash para o backend (POST /frontend-error-log → log [FRONTEND
    // ERROR] no servidor). Sem isso o stack do crash da rota "/" só existia no
    // console do dispositivo do usuário. Fire-and-forget: nunca bloqueia.
    // Passa o erro inteiro (não só error?.message): erros não-Error (Event,
    // objeto sem message, string vazia) chegavam aqui como undefined e o
    // registro em frontend_errors virava "erro desconhecido" sem causa — o
    // relator (safePreview) extrai type/target/posição quando recebe o objeto.
    reportFrontendError('error-boundary', {
      message:
        (error instanceof Error && error.message) ||
        (error && typeof error === 'object' && 'message' in error
          ? String((error as { message?: unknown }).message)
          : undefined),
      raw: error,
      stack: [error?.stack, errorInfo?.componentStack]
        .filter(Boolean)
        .join('\n---component stack---\n'),
    })
    try {
      console.warn('[ErrorBoundary Detail]', {
        message: error?.message,
        name: error?.name,
        stack: error?.stack,
        componentStack: errorInfo?.componentStack,
        path: window.location.pathname,
        time: new Date().toISOString(),
      })
    } catch {
      /* intentionally ignored */
    }
  }

  handleReload = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      copied: false,
      showDetails: false,
    })
    if (this.props.onReset) {
      this.props.onReset()
    } else {
      window.location.reload()
    }
  }

  handleGoHome = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      copied: false,
      showDetails: false,
    })
    window.location.href = '/'
  }

  handleCopyDiagnostic = () => {
    const { name, message, stack, componentStack, componentLocation } = extractErrorDetails(
      this.state.error,
      this.state.errorInfo,
    )
    const report = {
      timestamp: new Date().toISOString(),
      url: window.location.href,
      path: window.location.pathname,
      errorName: name,
      errorMessage: message,
      componentLocation,
      componentStack,
      stack,
    }

    try {
      navigator.clipboard.writeText(JSON.stringify(report, null, 2))
      this.setState({ copied: true })
      setTimeout(() => this.setState({ copied: false }), 2000)
    } catch {
      // Fallback para ambientes sem clipboard API
      const txt = JSON.stringify(report, null, 2)
      console.info('[Relatório de Diagnóstico]', txt)
      this.setState({ copied: true })
      setTimeout(() => this.setState({ copied: false }), 2000)
    }
  }

  render() {
    if (this.state.hasError) {
      const { name, message, stack, componentStack, componentLocation } = extractErrorDetails(
        this.state.error,
        this.state.errorInfo,
      )

      if (this.props.inline) {
        return (
          <div className="p-4 sm:p-5 bg-rose-50/40 rounded-xl border border-rose-200 text-left space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 mt-0.5">
                <AlertCircle className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h3 className="text-xs font-bold text-slate-900">
                  {this.props.fallbackTitle || 'Instabilidade temporária neste widget'}
                </h3>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {(this.props.fallbackMessage || '').replace('{erro}', message) ||
                    'Este widget falhou ao carregar, mas os outros módulos e seus dados continuam funcionando normalmente.'}
                </p>
                {/* Mensagem técnica real do erro */}
                <div className="mt-2 p-2 bg-white/90 rounded border border-rose-100 font-mono text-[10px] text-rose-900 break-all space-y-1">
                  <div>
                    <strong className="text-rose-700">[{name}]</strong> {message}
                  </div>
                  {componentLocation && (
                    <div className="text-slate-500 text-[9px]">
                      Local:{' '}
                      <span className="text-slate-700 font-semibold">{componentLocation}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-rose-100">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  this.setState({ hasError: false, error: null, errorInfo: null })
                  this.props.onReset?.()
                }}
                className="text-[11px] h-7 px-2 border-rose-200 text-rose-800 hover:bg-rose-100/60"
              >
                <RefreshCw className="w-3 h-3 mr-1" />
                Tentar Recarregar
              </Button>
              <button
                type="button"
                onClick={this.handleCopyDiagnostic}
                className="text-[10px] text-slate-500 hover:text-slate-800 flex items-center gap-1 font-medium transition-colors"
                title="Copiar relatório técnico de diagnóstico"
              >
                {this.state.copied ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span className="text-emerald-700 font-bold">Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Copiar diagnóstico
                  </>
                )}
              </button>
            </div>
          </div>
        )
      }

      // Tela cheia / Route-level ErrorBoundary
      return (
        <div className="min-h-[420px] flex items-center justify-center p-4 sm:p-6 bg-slate-50">
          <div className="max-w-xl w-full bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-600 mx-auto flex items-center justify-center shadow-xs">
              <AlertCircle className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-bold text-slate-900">
                {this.props.fallbackTitle || 'Ops! Ocorreu uma instabilidade neste módulo'}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                {(this.props.fallbackMessage || '').replace('{erro}', message) ||
                  'Ocorreu uma falha inesperada durante a exibição desta página. Seus dados cadastrados estão preservados com segurança.'}
              </p>
            </div>

            {/* Caixa técnica com nome do erro, mensagem e local */}
            <div className="bg-slate-50 rounded-xl p-3 sm:p-4 border border-slate-200 text-left space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold border-b border-slate-200 pb-1.5">
                <span>Diagnóstico Técnico do Erro</span>
                <span className="text-[10px] text-slate-400 font-mono">
                  Rota: {window.location.pathname}
                </span>
              </div>
              <div className="font-mono text-xs text-rose-700 font-bold break-all">
                [{name}] {message}
              </div>
              {componentLocation && (
                <div className="text-[11px] text-slate-600 font-mono">
                  Ocorrência em: <strong className="text-slate-900">{componentLocation}</strong>
                </div>
              )}

              {/* Detalhes expansíveis */}
              {(componentStack || stack) && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => this.setState((prev) => ({ showDetails: !prev.showDetails }))}
                    className="text-[11px] text-blue-700 hover:text-blue-900 font-medium flex items-center gap-1 transition-colors"
                  >
                    {this.state.showDetails ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" /> Ocultar pilha de chamadas
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" /> Ver pilha técnica completa (Stack
                        Trace)
                      </>
                    )}
                  </button>

                  {this.state.showDetails && (
                    <div className="mt-2 p-2.5 bg-slate-900 text-slate-100 rounded-lg text-[10px] font-mono max-h-48 overflow-y-auto space-y-2 leading-relaxed">
                      {componentStack && (
                        <div>
                          <div className="text-slate-400 uppercase text-[9px] font-bold">
                            Component Stack:
                          </div>
                          <pre className="whitespace-pre-wrap">{componentStack}</pre>
                        </div>
                      )}
                      {stack && (
                        <div className="pt-1 border-t border-slate-800">
                          <div className="text-slate-400 uppercase text-[9px] font-bold">
                            Error Stack:
                          </div>
                          <pre className="whitespace-pre-wrap">{stack}</pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Button variant="outline" size="sm" onClick={this.handleGoHome} className="text-xs">
                <Home className="w-3.5 h-3.5 mr-1" />
                Ir para o Início
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={this.handleCopyDiagnostic}
                className="text-xs border-slate-200"
              >
                {this.state.copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                    <span className="text-emerald-700 font-bold">Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 mr-1 text-slate-500" />
                    Copiar Diagnóstico
                  </>
                )}
              </Button>
              <Button
                size="sm"
                onClick={this.handleReload}
                className="bg-blue-700 hover:bg-blue-800 text-white text-xs"
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1" />
                {this.props.onReset ? 'Tentar Novamente' : 'Recarregar Página'}
              </Button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
