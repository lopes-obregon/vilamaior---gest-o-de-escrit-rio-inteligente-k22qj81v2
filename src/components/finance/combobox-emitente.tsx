/**
 * EmitenteCombobox — único campo de empresa emitente do formulário de emissão
 * de NFS-e (substitui o par busca + Select). Combobox pesquisável (shadcn
 * Command + Popover) que filtra a lista de emitentes do escritório por CNPJ/
 * CPF (com ou sem máscara) e por razão social/nome, sem depender de rede.
 *
 * A carga de emitentes é feita uma vez pelo hook (carregarEmitentes) — este
 * componente só filtra localmente, então digitar nunca dispara novas buscas
 * nem pode exibir erro de rede por digitação.
 */
import { useMemo, useState } from 'react'
import { Check, ChevronsUpDown, Loader2, SearchX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { EmitenteFiscal } from '@/services/fiscal'
import { maskCpfCnpj, onlyDigits } from '@/lib/nfse-emissao-utils'

interface EmitenteComboboxProps {
  idp: string
  emitentes: EmitenteFiscal[]
  loading: boolean
  erro: string
  valor: string
  /** Guarda selecionarEmitente do hook — pré-preenchimento permanece intacto. */
  onSelecionar: (id: string) => void
  onTentarNovamente?: () => void
  /** Interação com o campo (abrir o popover) — habilita o destaque de erro. */
  onTocar?: () => void
  invalido?: boolean
}

/** Filtra por CNPJ/CPF (com ou sem máscara) OU nome/razão social. */
function filtrarEmitentes(lista: EmitenteFiscal[], consulta: string): EmitenteFiscal[] {
  const q = String(consulta || '').trim()
  if (!q) return lista
  const digitos = onlyDigits(q)
  const qNorm = q.toLowerCase()
  return lista.filter((e) => {
    if (digitos.length >= 3 && onlyDigits(e.tax_id || '').includes(digitos)) return true
    return String(e.name || '')
      .toLowerCase()
      .includes(qNorm)
  })
}

export function EmitenteCombobox({
  idp,
  emitentes,
  loading,
  erro,
  valor,
  onSelecionar,
  onTentarNovamente,
  onTocar,
  invalido,
}: EmitenteComboboxProps) {
  const [aberto, setAberto] = useState(false)
  const [consulta, setConsulta] = useState('')

  const selecionado = useMemo(
    () => emitentes.find((e) => e.id === valor) || null,
    [emitentes, valor],
  )
  const filtradas = useMemo(() => filtrarEmitentes(emitentes, consulta), [emitentes, consulta])

  const rotuloSelecionado = selecionado
    ? `${selecionado.name} — ${selecionado.tax_id ? maskCpfCnpj(selecionado.tax_id) : 'sem CNPJ/CPF'}`
    : ''

  return (
    <Popover
      open={aberto}
      onOpenChange={(o) => {
        if (o) onTocar?.()
        setAberto(o)
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          id={`${idp}-emitente`}
          aria-expanded={aberto}
          aria-invalid={invalido || undefined}
          disabled={loading}
          className={cn(
            'w-full justify-between font-normal',
            !selecionado && 'text-muted-foreground',
            invalido && 'border-rose-400 bg-rose-50 ring-1 ring-rose-200',
          )}
        >
          <span className="truncate">
            {loading
              ? 'Buscando empresas…'
              : selecionado
                ? rotuloSelecionado
                : 'Selecione a empresa emitente (busque por CNPJ ou razão social)'}
          </span>
          {loading ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin opacity-50" aria-hidden="true" />
          ) : (
            <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Buscar por CNPJ ou razão social…"
            value={consulta}
            onValueChange={setConsulta}
            autoComplete="off"
          />
          <CommandList>
            {erro ? (
              <div className="px-3 py-3 text-xs text-rose-700 space-y-1.5" role="alert">
                <p>{erro}</p>
                {onTentarNovamente && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-[11px]"
                    onClick={onTentarNovamente}
                  >
                    Tentar novamente
                  </Button>
                )}
              </div>
            ) : filtradas.length === 0 ? (
              <CommandEmpty className="flex items-center gap-2 px-3 py-3 text-xs text-slate-500">
                <SearchX className="h-4 w-4 shrink-0" aria-hidden="true" />
                Nenhuma empresa encontrada para “{consulta || 'o filtro atual'}”. Verifique o
                cadastro de clientes (pessoa jurídica) e os dados fiscais.
              </CommandEmpty>
            ) : (
              <CommandGroup>
                {filtradas.map((e) => (
                  <CommandItem
                    key={e.id}
                    value={e.id}
                    onSelect={() => {
                      onSelecionar(e.id)
                      setConsulta('')
                      setAberto(false)
                    }}
                    className="text-xs"
                  >
                    <Check
                      className={cn(
                        'mr-2 h-4 w-4 shrink-0',
                        valor === e.id ? 'opacity-100' : 'opacity-0',
                      )}
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {e.name} — {e.tax_id ? maskCpfCnpj(e.tax_id) : 'sem CNPJ/CPF'}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
