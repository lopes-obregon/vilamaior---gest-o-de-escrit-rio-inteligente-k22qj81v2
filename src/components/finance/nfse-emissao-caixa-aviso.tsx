/**
 * Caixa de aviso (Dialog) do formulário de emissão de NFS-e: listas exatamente
 * quais pendências bloqueiam a ação — campos obrigatórios vazios ou
 * configuração de emissão ausente (api_key do gateway, provedor, certificado).
 * Aberta ao clicar em "Salvar Rascunho", "Pré-visualizar (Espelho)" ou
 * "Emitir e Transmitir" quando houver pendências; mais proeminente que o
 * aviso inline (que continua existindo no topo do diálogo).
 */
import { AlertTriangle } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

interface CaixaAvisoPendenciasProps {
  aberta: boolean
  titulo: string
  mensagens: string[]
  onFechar: () => void
}

export function CaixaAvisoPendencias({
  aberta,
  titulo,
  mensagens,
  onFechar,
}: CaixaAvisoPendenciasProps) {
  return (
    <Dialog open={aberta} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-rose-800">
            <AlertTriangle className="h-5 w-5 text-rose-600" aria-hidden="true" />
            {titulo || 'Atenção'}
          </DialogTitle>
        </DialogHeader>
        <div role="alert" className="space-y-2">
          <p className="text-xs text-slate-600">
            {mensagens.length === 1
              ? 'A seguinte pendência precisa ser resolvida:'
              : 'As seguintes pendências precisam ser resolvidas:'}
          </p>
          <ul className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 list-disc pl-6">
            {mensagens.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <p className="text-[11px] text-slate-500">
            Os campos com pendência estão destacados em vermelho no formulário.
          </p>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" onClick={onFechar}>
              Entendi, vou corrigir
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
