import React, { Component, type ReactNode } from 'react'
import { AlertCircle, RefreshCw, Home } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Props {
  children: ReactNode
  fallbackTitle?: string
  fallbackMessage?: string
  inline?: boolean
  onReset?: () => void
}

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary capturou erro:', error, errorInfo)
    try {
      console.warn('[ErrorBoundary Detail]', {
        message: error?.message,
        stack: error?.stack,
        componentStack: errorInfo?.componentStack,
        path: window.location.pathname,
      })
    } catch {
      /* intentionally ignored */
    }
  }

  handleReload = () => {
    this.setState({ hasError: false, error: null })
    if (this.props.onReset) {
      this.props.onReset()
    } else {
      window.location.reload()
    }
  }

  handleGoHome = () => {
    this.setState({ hasError: false, error: null })
    window.location.href = '/'
  }

  render() {
    if (this.state.hasError) {
      if (this.props.inline) {
        return (
          <div className="p-6 bg-slate-50/80 rounded-xl border border-slate-200 text-center space-y-3">
            <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 mx-auto flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="text-sm font-bold text-slate-900">
                {this.props.fallbackTitle || 'Instabilidade temporária nesta aba'}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {this.props.fallbackMessage ||
                  'Ocorreu uma falha ao renderizar esta aba. As demais abas e seus dados continuam funcionando normalmente.'}
              </p>
              {this.state.error?.message && (
                <div className="p-2 bg-slate-100 rounded text-[10px] font-mono text-slate-600 break-all text-left max-h-20 overflow-y-auto mt-2">
                  {this.state.error.message}
                </div>
              )}
            </div>
            <div className="pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  this.setState({ hasError: false, error: null })
                  this.props.onReset?.()
                }}
                className="text-xs"
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1" />
                Tentar Recarregar Esta Aba
              </Button>
            </div>
          </div>
        )
      }

      return (
        <div className="min-h-[400px] flex items-center justify-center p-6 bg-slate-50">
          <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 mx-auto flex items-center justify-center">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-bold text-slate-800">
                {this.props.fallbackTitle || 'Ops! Algo não correu como esperado'}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {this.props.fallbackMessage ||
                  'Ocorreu uma instabilidade pontual ao carregar este módulo. Seus dados estão seguros no sistema.'}
              </p>
              {this.state.error?.message && (
                <div className="p-2 bg-slate-100 rounded text-[11px] font-mono text-slate-600 break-all text-left max-h-24 overflow-y-auto">
                  {this.state.error.message}
                </div>
              )}
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button variant="outline" size="sm" onClick={this.handleGoHome} className="text-xs">
                <Home className="w-3.5 h-3.5 mr-1" />
                Ir para o Início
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
