/**
 * NfseEmissaoDialog — diálogo de emissão de NFS-e com as 4 seções da
 * especificação. Todo o estado/regras vive no hook useNfseEmissao;
 * as seções (componentes de apresentação) ficam em nfse-emissao-sections.tsx.
 *
 * Apresentação: TUDO EM UMA PÁGINA SÓ — o diálogo inteiro (cabeçalho, alertas,
 * seções 1-3, seção 4 e botões) é um fluxo contínuo único que rola como um
 * documento. Sem cabeçalho/rodapé fixos e sem área interna de rolagem separada:
 * quando o conteúdo excede a tela, o DIÁLOGO INTEIRO rola (shadcn DialogContent
 * com max-h-[100dvh] e overflow-y-auto no próprio container).
 */
import { useEffect } from 'react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Loader2, FileText } from 'lucide-react'

import { useNfseEmissao } from '@/hooks/use-nfse-emissao'
import { Badge } from '@/components/ui/badge'
import { CaixaAvisoPendencias } from './nfse-emissao-caixa-aviso'
import type { Invoice } from '@/services/invoices'
import { SecaoContexto, SecaoTomador, SecaoServico, SecaoRodape } from './nfse-emissao-sections'

interface NfseEmissaoDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Fatura de origem, quando o diálogo é aberto sobre uma fatura existente. */
  invoice?: Invoice | null
  /** Recarregar as listas (faturas) após emitir ou salvar rascunho. */
  onDone?: () => void
}

export function NfseEmissaoDialog({ open, onOpenChange, invoice, onDone }: NfseEmissaoDialogProps) {
  const h = useNfseEmissao(open, onOpenChange)
  const idp = 'nfse-emissao'

  // Pré-preenche tomador e valor a partir da fatura, na primeira abertura.
  useEffect(() => {
    if (!open || !invoice) return
    const cliente = invoice.expand?.client_id
    if (cliente && !h.form.tomador_id && !h.form.tomador_doc && !h.form.tomador_nome) {
      h.setField('tomador_id', cliente.id)
      h.setField('tomador_doc', cliente.tax_id ? String(cliente.tax_id) : '')
      h.setField('tomador_nome', cliente.name || '')
      h.setField('tomador_email', cliente.email || '')
    }
    if (invoice.amount && !h.form.valores.valor_servico) {
      h.setValorField('valor_servico', String(invoice.amount))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, invoice?.id])

  // Recarrega as faturas após emitir ou salvar rascunho com sucesso.
  useEffect(() => {
    if (h.resultado?.tipo === 'ok') onDone?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.resultado?.tipo])

  const handlePreVisualizar = () => {
    // A validação/guarda vive no hook (tentarAcao 'previsualizar').
    h.tentarAcao('previsualizar')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* TUDO EM UMA PÁGINA SÓ: o DialogContent inteiro rola — não existe corpo
          interno com overflow, cabeçalho/rodapé fixos ou área congelada. O
          conteúdo flui de cima a baixo e, se exceder a tela, é o diálogo todo
          que desliza (como uma página). max-h-[100dvh] + overflow-y-auto no
          próprio container; max-w-6xl dá largura útil em monitor grande. */}
      <DialogContent className="w-[98vw] max-w-6xl max-h-[100dvh] overflow-y-auto gap-0 p-0">
        <div className="flex flex-wrap items-center gap-2 px-5 py-3 pr-12 border-b">
          <FileText className="h-5 w-5 shrink-0 text-violet-600" aria-hidden="true" />
          <h2 className="text-base font-semibold sm:text-lg">
            {invoice?.invoice_number
              ? `Emitir NFS-e — Fatura ${invoice.invoice_number}`
              : 'Emitir NFS-e'}
          </h2>
          {h.form.ambiente === 'PRODUCTION' ? (
            <Badge className="bg-rose-100 text-rose-800 border border-rose-300 text-[11px]">
              PRODUÇÃO
            </Badge>
          ) : (
            <Badge className="bg-amber-100 text-amber-800 border border-amber-300 text-[11px]">
              HOMOLOGAÇÃO
            </Badge>
          )}
        </div>

        {(h.settingsErro || h.resultado) && (
          <div className="px-5 pt-3 space-y-2">
            {h.settingsErro && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                Configurações fiscais: {h.settingsErro}
              </p>
            )}
            {h.resultado && (
              <div
                role="status"
                className={`text-xs rounded px-3 py-2 border ${
                  h.resultado.tipo === 'ok'
                    ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                    : h.resultado.tipo === 'erro'
                      ? 'text-rose-800 bg-rose-50 border-rose-200'
                      : 'text-amber-800 bg-amber-50 border-amber-200'
                }`}
              >
                <p className="whitespace-pre-line">{h.resultado.mensagem}</p>
                {h.resultado.raw && (
                  <pre className="mt-2 max-h-40 overflow-auto rounded bg-white/70 p-2 text-[10px] leading-snug">
                    {h.resultado.raw}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}

        {/* Todas as 4 seções no MESMO fluxo contínuo — sem divisão de scroll. */}
        <div className="px-5 py-3 space-y-5">
          {h.preVoo.blocking.length > 0 && (
            <div
              role="alert"
              className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              <p className="font-semibold">Validação pré-voo — corrija antes de transmitir:</p>
              <ul className="mt-1 list-disc pl-4">
                {h.preVoo.blocking.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          )}
          <SecaoContexto h={h} idp={idp} />
          <SecaoTomador h={h} idp={idp} />
          <SecaoServico h={h} idp={idp} />
        </div>

        {/* Seção 4 dentro do MESMO fluxo — aparece no fim do conteúdo, junto
            com os botões; nada fica preso quando o usuário rola. */}
        <div className="border-t bg-slate-50 px-5 py-3">
          <SecaoRodape h={h} idp={idp} onPreVisualizar={handlePreVisualizar} />
        </div>

        {h.salvando === 'emitir' && (
          <div className="absolute inset-0 bg-background/60 flex items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-violet-600" aria-hidden="true" />
          </div>
        )}

        {/* Caixa de aviso (modal): campos obrigatórios / configuração ausente. */}
        <CaixaAvisoPendencias
          aberta={Boolean(h.caixaAviso?.aberta)}
          titulo={h.caixaAviso?.titulo || ''}
          mensagens={h.caixaAviso?.mensagens || []}
          onFechar={h.fecharCaixaAviso}
        />
      </DialogContent>
    </Dialog>
  )
}
