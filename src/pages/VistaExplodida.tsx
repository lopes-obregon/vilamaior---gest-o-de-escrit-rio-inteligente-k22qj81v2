import { useEffect, useMemo, useState } from 'react'
import { Building2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { VistaExplodedStack } from '@/components/vista/vista-exploded-stack'
import { RotinaGuia } from '@/components/vista/rotina-guia'
import { useAuth } from '@/hooks/use-auth'
import { loadVistaMetrics, type VistaMetrics } from '@/services/vista-metrics'

/**
 * Vista Explodida do Escritório — a ideia visual do demo de referência
 * ("o sistema se desmonta em camadas flutuantes") recriada com React +
 * Tailwind + CSS 3D transforms padrão. Sem WebGL, sem canvas experimental.
 * Cada camada é um módulo real do sistema com números reais do escritório;
 * clicar navega para a tela do módulo. Abaixo, a Rotina do Dia guiada com
 * acompanhamento do Ô Vila em todas as etapas.
 */
export default function VistaExplodida() {
  const { user } = useAuth()
  const [metrics, setMetrics] = useState<VistaMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const scenario = useMemo(() => {
    // Cenário da rotina: sócio único (admin sozinho) ou sócios + funcionários
    // (a equipe vem de users.role: admin/contador + demais papéis).
    return user?.role === 'contador' ? 'equipe' : 'socio-unico'
  }, [user?.role])

  const load = async () => {
    setLoading(true)
    setErro(null)
    try {
      const m = await loadVistaMetrics()
      setMetrics(m)
    } catch {
      setErro('Não foi possível carregar os números do escritório agora.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <div className="min-h-dvh bg-slate-50">
      <div className="mx-auto max-w-6xl px-4 py-8 space-y-10">
        <header className="text-center space-y-2">
          <div className="flex items-center justify-center gap-2 text-emerald-800">
            <Building2 className="w-6 h-6" aria-hidden="true" />
            <h1 className="text-2xl font-extrabold tracking-tight">
              Vista Explodida do Escritório
            </h1>
          </div>
          <p className="text-sm text-slate-600 max-w-2xl mx-auto">
            O sistema se desmonta em camadas flutuantes — cada camada é um módulo real, com números
            reais do escritório de hoje. Arraste (ou use as setas) para desmontar e clique numa
            camada para abrir o módulo.
          </p>
        </header>

        <section aria-label="Pilha de módulos" className="flex flex-col items-center gap-4">
          {loading && !metrics && (
            <div
              className="h-[380px] w-full max-w-xl rounded-2xl bg-slate-100 animate-pulse motion-reduce:animate-none"
              role="status"
              aria-label="Carregando números do escritório"
            />
          )}
          <VistaExplodedStack metrics={metrics} />
          {erro && (
            <div className="flex items-center gap-3 text-sm text-red-700" role="alert">
              {erro}
              <Button variant="outline" size="sm" onClick={load}>
                <RefreshCw className="w-4 h-4 mr-1" aria-hidden="true" />
                Recarregar
              </Button>
            </div>
          )}
        </section>

        <RotinaGuia
          metrics={metrics}
          scenario={scenario}
          onEtapaToggle={() => {
            // hook para efeitos futuros (ex.: badge na camada) — progresso já
            // persistido por usuário/dia dentro do guia.
          }}
        />

        <footer className="text-center text-xs text-slate-400 pb-6">
          Vista construída com CSS 3D padrão (sem WebGL) · acessível por teclado ·{' '}
          prefers-reduced-motion respeitado com fallback estático
        </footer>
      </div>
    </div>
  )
}
