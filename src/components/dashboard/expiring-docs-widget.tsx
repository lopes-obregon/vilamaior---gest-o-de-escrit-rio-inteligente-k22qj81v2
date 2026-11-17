import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { AlertTriangle, ChevronRight, AlertCircle } from 'lucide-react'
import { formatBRDate } from '@/lib/date-utils'

interface ExpiringDocsWidgetProps {
  loading: boolean
  count: number
  expiringDocs: any[]
  compact?: boolean
  hasError?: boolean
}

export function ExpiringDocsSummaryCard({
  loading,
  count,
  hasError = false,
}: Pick<ExpiringDocsWidgetProps, 'loading' | 'count' | 'hasError'>) {
  if (hasError) {
    return (
      <Card className="border-l-4 border-l-amber-400 bg-white shadow-xs p-4 flex flex-col justify-between h-full">
        <div className="flex items-center gap-2 text-amber-700 text-xs font-semibold">
          <AlertCircle className="w-4 h-4" />
          <span>Documentos a Vencer (Indisponível)</span>
        </div>
        <p className="text-[11px] text-slate-500 mt-2">
          Não foi possível verificar os documentos a vencer.
        </p>
      </Card>
    )
  }

  const safeCount = typeof count === 'number' && !isNaN(count) ? Math.max(0, count) : 0

  return (
    <Card className="border-l-4 border-l-amber-500 shadow-sm hover:shadow-md transition-shadow bg-white h-full">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle className="text-sm font-semibold text-slate-700">
            Documentos Expirando (7 dias)
          </CardTitle>
          <p className="text-xs text-slate-400 mt-0.5">Certificados, alvarás e CNDs</p>
        </div>
        <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-5 h-5" />
        </div>
      </CardHeader>
      <CardContent className="pt-2">
        <div className="text-3xl font-extrabold text-amber-900 tracking-tight">
          {loading ? '...' : safeCount}
        </div>
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
          <span>
            {safeCount === 0 ? 'Nenhum documento crítico' : `${safeCount} em risco de vencimento`}
          </span>
          <Link
            to="/documentos"
            className="font-medium text-amber-800 hover:text-amber-950 flex items-center gap-0.5"
          >
            Abrir documentos <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}

export function ExpiringDocsDetailedList({
  expiringDocs = [],
  loading = false,
  hasError = false,
}: Pick<ExpiringDocsWidgetProps, 'expiringDocs' | 'loading' | 'hasError'>) {
  if (hasError) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-2">
        <div className="flex items-center gap-2 text-amber-700 text-xs font-semibold">
          <AlertCircle className="w-4 h-4" />
          <span>Lista de Documentos Críticos (Indisponível)</span>
        </div>
        <p className="text-xs text-slate-400">
          Ocorreu uma falha ao listar os documentos próximos de expirar.
        </p>
      </div>
    )
  }

  const safeDocs = Array.isArray(expiringDocs) ? expiringDocs.filter(Boolean) : []

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600" />
          <h2 className="text-base font-semibold text-slate-800">
            Documentos com Vencimento Próximo (≤ 7 dias)
          </h2>
        </div>
        <Link to="/documentos" className="text-xs text-blue-700 hover:text-blue-900 font-medium">
          Ver todos
        </Link>
      </div>

      <div className="space-y-2.5">
        {loading ? (
          <p className="text-xs text-slate-400 py-6 text-center animate-pulse">
            Carregando documentos a vencer…
          </p>
        ) : safeDocs.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            Nenhum documento expirando nos próximos 7 dias. Tudo em dia!
          </p>
        ) : (
          safeDocs.map((doc) => {
            const docName = doc?.name || 'Documento sem título'
            const clientName = doc?.expand?.client_id?.name
            const subLabel = clientName ? `Cliente: ${clientName}` : doc?.type || 'Documento Geral'

            return (
              <div
                key={doc?.id || Math.random().toString()}
                className="flex items-center justify-between p-3 rounded-lg border border-amber-100 bg-amber-50/40 hover:bg-amber-50 transition-colors"
              >
                <div className="min-w-0 pr-3">
                  <p className="text-sm font-semibold text-slate-800 truncate" title={docName}>
                    {docName}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">{subLabel}</p>
                </div>
                <Badge
                  variant="outline"
                  className="border-amber-300 text-amber-800 bg-amber-100/60 text-xs shrink-0 font-medium"
                >
                  {doc?.expiry_date ? formatBRDate(doc.expiry_date) : '-'}
                </Badge>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
