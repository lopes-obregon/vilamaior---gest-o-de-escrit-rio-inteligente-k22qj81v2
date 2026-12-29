/**
 * NfseEmissaoDialog — seções 1, 2, 3 e 4 da especificação do formulário de
 * emissão de NFS-e. Componentes puros de apresentação: todo o estado/regras
 * vive no hook useNfseEmissao (src/hooks/use-nfse-emissao.ts).
 */
import { useId } from 'react'
import { ChevronDown, Loader2 } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { UseNfseEmissao } from '@/hooks/use-nfse-emissao'
import type { NfseCampoChave } from '@/lib/nfse-emissao-utils'
import {
  CRT_LABELS,
  FORMAS_PAGAMENTO,
  INDICADORES_IE,
  UFS,
  formatBRL,
  maskCep,
  maskCpfCnpj,
  onlyDigits,
  statusCertificadoA1,
  type NfseCalculo,
} from '@/lib/nfse-emissao-utils'

export interface SecoesProps {
  h: UseNfseEmissao
  idp: string
  /** Chamado pelo botão "Pré-visualizar (Espelho)" da seção 4. */
  onPreVisualizar?: () => void
}

function Campo({
  id,
  label,
  hint,
  children,
  className,
  erro,
}: {
  id: string
  label: string
  hint?: string
  children: React.ReactNode
  className?: string
  /** true quando o campo obrigatório está pendente (destaque vermelho). */
  erro?: boolean
}) {
  return (
    <div className={className || 'space-y-1.5'}>
      <Label
        htmlFor={id}
        className={`text-xs font-medium ${erro ? 'text-rose-700 font-semibold' : 'text-slate-700'}`}
      >
        {label}
        {erro && (
          <span className="ml-1 rounded bg-rose-100 px-1 py-px text-[10px] text-rose-800 border border-rose-300 align-middle">
            obrigatório pendente
          </span>
        )}
      </Label>
      {children}
      {hint ? (
        <p className={`text-[11px] ${erro ? 'text-rose-700 font-medium' : 'text-slate-500'}`}>
          {hint}
        </p>
      ) : erro ? (
        <p className="text-[11px] text-rose-700 font-medium">
          Campo obrigatório pendente — preencha para continuar.
        </p>
      ) : null}
    </div>
  )
}

function MoneyInput({
  id,
  value,
  onChange,
  disabled,
  className,
  erro,
}: {
  id: string
  value: string
  onChange: (v: string) => void
  disabled?: boolean
  className?: string
  erro?: boolean
}) {
  return (
    <Input
      id={id}
      inputMode="decimal"
      autoComplete="off"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={erro || undefined}
      className={`${className || 'max-w-[16ch]'} ${erro ? 'border-rose-400 bg-rose-50 ring-1 ring-rose-200 focus-visible:ring-rose-300' : ''}`}
    />
  )
}

/** Resumo financeiro reativo (seção 4). */
export function ResumoFinanceiro({ resumo, idp }: { resumo: NfseCalculo; idp: string }) {
  const linhas: Array<{ rotulo: string; valor: string; destaque?: boolean; negativo?: boolean }> = [
    { rotulo: 'Total do serviço', valor: formatBRL(resumo.valorServico) },
    { rotulo: 'Base de cálculo (após desc. incond.)', valor: formatBRL(resumo.baseCalculo) },
    { rotulo: 'ISS', valor: formatBRL(resumo.iss) },
    { rotulo: 'Total de retenções', valor: formatBRL(resumo.totalRetencoes) },
    {
      rotulo: 'Líquido a receber',
      valor: formatBRL(resumo.liquido),
      destaque: true,
      negativo: resumo.liquido < 0,
    },
  ]
  return (
    <div
      id={`${idp}-resumo`}
      className="rounded-lg border border-slate-200 bg-white p-3 space-y-1"
      aria-label="Resumo financeiro da nota"
    >
      {linhas.map((l) => (
        <div key={l.rotulo} className="flex justify-between text-xs">
          <span className="text-slate-500">{l.rotulo}</span>
          <span
            className={
              l.destaque
                ? `font-bold ${l.negativo ? 'text-rose-700' : 'text-emerald-700'}`
                : 'font-semibold text-slate-800'
            }
          >
            {l.valor}
          </span>
        </div>
      ))}
      {resumo.descontoCondicionado > 0 && (
        <div className="flex justify-between text-xs">
          <span className="text-slate-500">Desconto condicionado (informativo)</span>
          <span className="font-semibold text-slate-800">
            {formatBRL(resumo.descontoCondicionado)}
          </span>
        </div>
      )}
    </div>
  )
}

// ============================================================================
// Seção 1 — Contexto da Emissão (topo fixo do diálogo)
// ============================================================================
export function SecaoContexto({ h, idp }: SecoesProps) {
  const emitente = h.emitentes.find((e) => e.id === h.form.emitente_id)
  const cert = statusCertificadoA1(emitente?.cert_a1_validade)
  const competFechada = h.competenciasFechadas.includes(h.form.competencia)
  const errEmitente = h.errosAtivos.has('emitente_id')
  const errCert = h.errosAtivos.has('cert_a1')
  const errEmitenteIbge = h.errosAtivos.has('emitente_ibge')
  const errCompetencia = h.errosAtivos.has('competencia')

  return (
    <section aria-labelledby={`${idp}-titulo-contexto`} className="space-y-3">
      <h3 id={`${idp}-titulo-contexto`} className="text-sm font-semibold text-slate-800">
        1. Contexto da Emissão
      </h3>

      <Campo
        id={`${idp}-emitente-busca`}
        label="Empresa Emitente (buscar por CNPJ ou Razão Social)"
        erro={errEmitente}
      >
        <Input
          id={`${idp}-emitente-busca`}
          type="search"
          placeholder="Digite o CNPJ ou a razão social…"
          autoComplete="off"
          onChange={(e) => h.buscarEmitentesDebounced(e.target.value)}
        />
      </Campo>

      <Campo id={`${idp}-emitente`} label="Selecionar empresa emitente" erro={errEmitente}>
        <Select value={h.form.emitente_id} onValueChange={h.selecionarEmitente}>
          <SelectTrigger
            id={`${idp}-emitente`}
            aria-invalid={!h.form.emitente_id}
            className={errEmitente ? 'border-rose-400 bg-rose-50 ring-1 ring-rose-200' : ''}
          >
            <SelectValue
              placeholder={
                h.emitentesLoading ? 'Buscando empresas…' : 'Selecione a empresa emitente'
              }
            />
          </SelectTrigger>
          <SelectContent>
            {h.emitentes.length === 0 && !h.emitentesLoading && (
              <div className="px-3 py-2 text-xs text-slate-500">
                Nenhuma empresa encontrada. Verifique o cadastro de clientes (pessoa jurídica) e os
                dados fiscais.
              </div>
            )}
            {h.emitentes.map((e) => (
              <SelectItem key={e.id} value={e.id}>
                {e.name} — {e.tax_id || 'sem CNPJ/CPF'}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {h.emitentesErro && <p className="text-[11px] text-rose-700">{h.emitentesErro}</p>}
      </Campo>

      {h.form.emitente_id && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs md:grid-cols-5">
            <div>
              <span className="block text-slate-500">UF</span>
              <span className="font-semibold text-slate-800">{emitente?.fiscal_uf || '—'}</span>
            </div>
            <div>
              <span
                className={`block ${errEmitenteIbge ? 'font-medium text-rose-700' : 'text-slate-500'}`}
              >
                Município (IBGE){errEmitenteIbge ? ' *' : ''}
              </span>
              <span
                className={`font-semibold ${errEmitenteIbge ? 'text-rose-700' : 'text-slate-800'}`}
              >
                {emitente?.fiscal_municipio_ibge || '—'}
              </span>
              {errEmitenteIbge && (
                <span className="block text-[10px] text-rose-700">
                  Cadastre o código IBGE do município no cadastro fiscal da empresa.
                </span>
              )}
            </div>
            <div>
              <span className="block text-slate-500">Inscrição Estadual</span>
              <span className="font-semibold text-slate-800">{emitente?.fiscal_ie || '—'}</span>
            </div>
            <div>
              <span className="block text-slate-500">Inscrição Municipal</span>
              <span className="font-semibold text-slate-800">{emitente?.fiscal_im || '—'}</span>
            </div>
            <div>
              <span className="block text-slate-500">Regime Tributário (CRT)</span>
              <span className="font-semibold text-slate-800">
                {emitente?.fiscal_crt
                  ? CRT_LABELS[emitente.fiscal_crt] || emitente.fiscal_crt
                  : '—'}
              </span>
            </div>
          </div>
          <div
            className={`mt-2 rounded border px-2 py-1.5 flex items-center gap-2 ${
              errCert ? 'border-rose-300 bg-rose-50' : 'border-transparent'
            }`}
          >
            <Badge
              variant="outline"
              className={`text-[11px] ${
                cert.ok
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : 'bg-rose-50 text-rose-800 border-rose-300'
              }`}
            >
              Certificado A1: {cert.label}
            </Badge>
            {!cert.ok && (
              <span className="text-[11px] text-rose-700 font-medium">
                {cert.message}
                {errCert ? ' — pendência obrigatória para transmitir.' : ''}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Campo id={`${idp}-tipo-doc`} label="Tipo de Documento">
          <Select
            value={h.form.tipo_documento}
            onValueChange={(v) => h.setField('tipo_documento', v as 'nfse' | 'nfe' | 'nfce')}
          >
            <SelectTrigger id={`${idp}-tipo-doc`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="nfse">NFS-e (Serviço)</SelectItem>
              <SelectItem value="nfe" disabled>
                NF-e (Produto) — próxima etapa
              </SelectItem>
              <SelectItem value="nfce" disabled>
                NFC-e (Consumidor) — próxima etapa
              </SelectItem>
            </SelectContent>
          </Select>
        </Campo>

        <Campo id={`${idp}-ambiente`} label="Ambiente">
          <div className="flex items-center gap-2">
            <Select
              value={h.form.ambiente}
              onValueChange={(v) => h.setField('ambiente', v as 'PRODUCTION' | 'HOMOLOGATION')}
            >
              <SelectTrigger id={`${idp}-ambiente`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PRODUCTION">Produção</SelectItem>
                <SelectItem value="HOMOLOGATION">Homologação</SelectItem>
              </SelectContent>
            </Select>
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
        </Campo>

        <Campo
          id={`${idp}-competencia`}
          label="Competência Contábil (MM/AAAA)"
          erro={errCompetencia}
          hint={
            competFechada
              ? '⚠ Esta competência está FECHADA na contabilidade.'
              : errCompetencia
                ? undefined
                : 'Período ao qual a nota se refere.'
          }
        >
          <Input
            id={`${idp}-competencia`}
            inputMode="numeric"
            placeholder="MM/AAAA"
            autoComplete="off"
            value={h.form.competencia}
            onChange={(e) => h.setField('competencia', e.target.value)}
            aria-invalid={competFechada || errCompetencia}
            className={`max-w-[13ch] ${errCompetencia ? 'border-rose-400 bg-rose-50 ring-1 ring-rose-200' : ''}`}
          />
        </Campo>
      </div>

      <div className="grid grid-cols-2 gap-3 md:max-w-md">
        <Campo id={`${idp}-serie`} label="Série">
          <Input
            id={`${idp}-serie`}
            inputMode="numeric"
            autoComplete="off"
            value={h.form.serie}
            disabled={!h.isAdmin}
            onChange={(e) => h.setField('serie', e.target.value)}
            className="max-w-[10ch]"
          />
        </Campo>
        <Campo
          id={`${idp}-numero`}
          label="Número"
          hint={h.isAdmin ? undefined : 'Numeração automática (edição restrita a admin).'}
        >
          <Input
            id={`${idp}-numero`}
            inputMode="numeric"
            autoComplete="off"
            value={h.form.numero}
            disabled={!h.isAdmin}
            onChange={(e) => h.setField('numero', e.target.value)}
            className="max-w-[16ch]"
          />
        </Campo>
      </div>
      {!h.isAdmin && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 text-[11px] text-slate-500"
          onClick={h.recarregarNumeracao}
        >
          Sugerir próximo número novamente
        </Button>
      )}
    </section>
  )
}

// ============================================================================
// Seção 2 — Destinatário/Tomador
// ============================================================================
export function SecaoTomador({ h, idp }: SecoesProps) {
  const errTomadorDoc = h.errosAtivos.has('tomador_doc')
  const errTomadorNome = h.errosAtivos.has('tomador_nome')
  const errTomadorIbge = h.errosAtivos.has('tomador_municipio_ibge')
  const selecionarCliente = (valor: string) => {
    if (valor === '__novo') {
      h.setField('tomador_id', '')
      return
    }
    const c = h.clientes.find((x) => x.id === valor)
    if (!c) return
    h.setField('tomador_id', c.id)
    h.setField('tomador_doc', c.tax_id ? maskCpfCnpj(c.tax_id) : '')
    h.setField('tomador_nome', c.name || '')
    h.setField('tomador_email', c.email || '')
    h.setField('tomador_cep', c.address_zip ? maskCep(c.address_zip) : '')
    h.setField('tomador_logradouro', c.address_street || '')
    h.setField('tomador_numero', c.address_number || '')
    h.setField('tomador_complemento', c.address_complement || '')
    h.setField('tomador_bairro', c.address_neighborhood || '')
    h.setField('tomador_municipio_nome', c.address_city || '')
    h.setField('tomador_uf', c.address_uf || '')
    // IBGE do município não vem do cadastro: o usuário informa abaixo.
  }

  return (
    <section aria-labelledby={`${idp}-titulo-tomador`} className="space-y-3">
      <h3 id={`${idp}-titulo-tomador`} className="text-sm font-semibold text-slate-800">
        2. Destinatário/Tomador
      </h3>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Campo
          id={`${idp}-cliente-cadastrado`}
          label="Cliente cadastrado"
          hint="Selecione para preencher automaticamente — ou escolha “Novo” e preencha à mão."
        >
          <Select
            value={h.form.tomador_id || (h.form.tomador_doc || h.form.tomador_nome ? '__novo' : '')}
            onValueChange={selecionarCliente}
          >
            <SelectTrigger id={`${idp}-cliente-cadastrado`}>
              <SelectValue
                placeholder={h.clientesLoading ? 'Carregando clientes…' : 'Selecione…'}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__novo">Novo — preencher manualmente</SelectItem>
              {h.clientes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                  {c.tax_id ? ` — ${c.tax_id}` : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>

        <Campo id={`${idp}-tomador-doc`} label="CPF/CNPJ do tomador *" erro={errTomadorDoc}>
          <Input
            id={`${idp}-tomador-doc`}
            inputMode="numeric"
            autoComplete="off"
            placeholder="000.000.000-00 / 00.000.000/0000-00"
            value={h.form.tomador_doc}
            onChange={(e) => h.setField('tomador_doc', maskCpfCnpj(e.target.value))}
            aria-invalid={errTomadorDoc}
            className={errTomadorDoc ? 'border-rose-400 bg-rose-50 ring-1 ring-rose-200' : ''}
          />
        </Campo>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Campo id={`${idp}-tomador-nome`} label="Nome/Razão Social *" erro={errTomadorNome}>
          <Input
            id={`${idp}-tomador-nome`}
            autoComplete="off"
            value={h.form.tomador_nome}
            onChange={(e) => h.setField('tomador_nome', e.target.value)}
            aria-invalid={errTomadorNome}
            className={errTomadorNome ? 'border-rose-400 bg-rose-50 ring-1 ring-rose-200' : ''}
          />
        </Campo>
        <Campo id={`${idp}-tomador-email`} label="E-mail para envio do XML/PDF">
          <Input
            id={`${idp}-tomador-email`}
            type="email"
            autoComplete="off"
            spellCheck={false}
            value={h.form.tomador_email}
            onChange={(e) => h.setField('tomador_email', e.target.value)}
          />
        </Campo>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <Campo id={`${idp}-tomador-cep`} label="CEP">
          <Input
            id={`${idp}-tomador-cep`}
            inputMode="numeric"
            autoComplete="off"
            placeholder="00000-000"
            value={h.form.tomador_cep}
            onChange={(e) => h.setField('tomador_cep', maskCep(e.target.value))}
            className="max-w-[13ch]"
          />
        </Campo>
        <Campo
          id={`${idp}-tomador-logradouro`}
          label="Logradouro"
          className="col-span-2 space-y-1.5"
        >
          <Input
            id={`${idp}-tomador-logradouro`}
            autoComplete="off"
            value={h.form.tomador_logradouro}
            onChange={(e) => h.setField('tomador_logradouro', e.target.value)}
          />
        </Campo>
        <Campo id={`${idp}-tomador-numero`} label="Número">
          <Input
            id={`${idp}-tomador-numero`}
            autoComplete="off"
            value={h.form.tomador_numero}
            onChange={(e) => h.setField('tomador_numero', e.target.value)}
          />
        </Campo>
        <Campo id={`${idp}-tomador-complemento`} label="Complemento">
          <Input
            id={`${idp}-tomador-complemento`}
            autoComplete="off"
            value={h.form.tomador_complemento}
            onChange={(e) => h.setField('tomador_complemento', e.target.value)}
          />
        </Campo>
        <Campo id={`${idp}-tomador-bairro`} label="Bairro">
          <Input
            id={`${idp}-tomador-bairro`}
            autoComplete="off"
            value={h.form.tomador_bairro}
            onChange={(e) => h.setField('tomador_bairro', e.target.value)}
          />
        </Campo>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Campo
          id={`${idp}-tomador-ibge`}
          label="Município — código IBGE *"
          hint="7 dígitos."
          erro={errTomadorIbge}
        >
          <Input
            id={`${idp}-tomador-ibge`}
            inputMode="numeric"
            autoComplete="off"
            value={h.form.tomador_municipio_ibge}
            onChange={(e) => h.setField('tomador_municipio_ibge', onlyDigits(e.target.value))}
            className={`max-w-[13ch] ${errTomadorIbge ? 'border-rose-400 bg-rose-50 ring-1 ring-rose-200' : ''}`}
            aria-invalid={errTomadorIbge}
          />
        </Campo>
        <Campo id={`${idp}-tomador-municipio`} label="Município — nome">
          <Input
            id={`${idp}-tomador-municipio`}
            autoComplete="off"
            value={h.form.tomador_municipio_nome}
            onChange={(e) => h.setField('tomador_municipio_nome', e.target.value)}
          />
        </Campo>
        <Campo id={`${idp}-tomador-uf`} label="UF">
          <Select value={h.form.tomador_uf} onValueChange={(v) => h.setField('tomador_uf', v)}>
            <SelectTrigger id={`${idp}-tomador-uf`}>
              <SelectValue placeholder="UF" />
            </SelectTrigger>
            <SelectContent>
              {UFS.map((uf) => (
                <SelectItem key={uf} value={uf}>
                  {uf}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
        <Campo id={`${idp}-tomador-ind-ie`} label="Inscrição Estadual">
          <Select
            value={h.form.tomador_indicador_ie}
            onValueChange={(v) => h.setField('tomador_indicador_ie', v as '1' | '2' | '9')}
          >
            <SelectTrigger id={`${idp}-tomador-ind-ie`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INDICADORES_IE.map((i) => (
                <SelectItem key={i.value} value={i.value}>
                  {i.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
      </div>

      {h.form.tomador_indicador_ie === '1' && (
        <Campo id={`${idp}-tomador-ie`} label="Inscrição Estadual do tomador (contribuinte)">
          <Input
            id={`${idp}-tomador-ie`}
            autoComplete="off"
            value={h.form.tomador_ie}
            onChange={(e) => h.setField('tomador_ie', e.target.value)}
            className="max-w-[24ch]"
          />
        </Campo>
      )}
    </section>
  )
}

// ============================================================================
// Seção 3 — NFS-e (Serviço). O ramo NF-e/NFC-e (produto) fica desabilitado
// no seletor de tipo com o aviso "próxima etapa".
// ============================================================================
export function SecaoServico({ h, idp }: SecoesProps) {
  const errDescricao = h.errosAtivos.has('descricao')
  const errCodigoLc116 = h.errosAtivos.has('codigo_lc116')
  const errLocalIbge = h.errosAtivos.has('local_prestacao_ibge')
  const errValor = h.errosAtivos.has('valor_servico')
  const errApiKey = h.errosAtivos.has('api_key_gateway')
  return (
    <section aria-labelledby={`${idp}-titulo-servico`} className="space-y-3">
      <h3 id={`${idp}-titulo-servico`} className="text-sm font-semibold text-slate-800">
        3. NFS-e (Serviço)
      </h3>

      {errApiKey && (
        <p
          role="alert"
          className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
        >
          Configuração ausente: chave de API (api_key) do gateway fiscal não configurada —
          cadastre-a em Configurações Fiscais antes de transmitir.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Campo
          id={`${idp}-modelo`}
          label="Modelo/Serviço Padrão do Cliente"
          hint="Pré-preenche descrição, códigos e alíquota de ISS."
        >
          <Select value={h.form.modelo_id} onValueChange={h.aplicarModeloServico}>
            <SelectTrigger id={`${idp}-modelo`}>
              <SelectValue
                placeholder={h.modelosLoading ? 'Carregando modelos…' : 'Selecione um modelo…'}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__nenhum">Sem modelo (preencher manualmente)</SelectItem>
              {h.modelos.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
      </div>

      <Campo
        id={`${idp}-descricao`}
        label="Descrição/Discriminação do serviço *"
        erro={errDescricao}
        hint="Variáveis disponíveis: [COMPETENCIA] (ex.: “Honorários de contabilidade — [COMPETENCIA])."
      >
        <Textarea
          id={`${idp}-descricao`}
          value={h.form.descricao}
          onChange={(e) => h.setField('descricao', e.target.value)}
          aria-invalid={errDescricao}
          className={errDescricao ? 'border-rose-400 bg-rose-50 ring-1 ring-rose-200' : undefined}
          rows={3}
        />
      </Campo>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Campo id={`${idp}-lc116`} label="Item LC 116 *" erro={errCodigoLc116}>
          <Input
            id={`${idp}-lc116`}
            inputMode="numeric"
            autoComplete="off"
            value={h.form.codigo_lc116}
            onChange={(e) => h.setField('codigo_lc116', e.target.value)}
            aria-invalid={errCodigoLc116}
            className={errCodigoLc116 ? 'border-rose-400 bg-rose-50 ring-1 ring-rose-200' : ''}
          />
        </Campo>
        <Campo id={`${idp}-cod-municipal`} label="Código municipal de serviço">
          <Input
            id={`${idp}-cod-municipal`}
            inputMode="numeric"
            autoComplete="off"
            value={h.form.codigo_municipal}
            onChange={(e) => h.setField('codigo_municipal', e.target.value)}
          />
        </Campo>
        <Campo id={`${idp}-cnae`} label="CNAE">
          <Input
            id={`${idp}-cnae`}
            inputMode="numeric"
            autoComplete="off"
            value={h.form.cnae}
            onChange={(e) => h.setField('cnae', e.target.value)}
          />
        </Campo>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Campo
          id={`${idp}-local-ibge`}
          label="Local da Prestação — IBGE *"
          hint="7 dígitos."
          erro={errLocalIbge}
        >
          <Input
            id={`${idp}-local-ibge`}
            inputMode="numeric"
            autoComplete="off"
            value={h.form.local_prestacao_ibge}
            onChange={(e) => h.setField('local_prestacao_ibge', onlyDigits(e.target.value))}
            aria-invalid={errLocalIbge}
            className={`max-w-[13ch] ${errLocalIbge ? 'border-rose-400 bg-rose-50 ring-1 ring-rose-200' : ''}`}
          />
        </Campo>
        <Campo id={`${idp}-local-uf`} label="Local da Prestação — UF">
          <Select
            value={h.form.local_prestacao_uf}
            onValueChange={(v) => h.setField('local_prestacao_uf', v)}
          >
            <SelectTrigger id={`${idp}-local-uf`}>
              <SelectValue placeholder="UF" />
            </SelectTrigger>
            <SelectContent>
              {UFS.map((uf) => (
                <SelectItem key={uf} value={uf}>
                  {uf}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
        <Campo id={`${idp}-valor-servico`} label="Valor do serviço (R$) *" erro={errValor}>
          <MoneyInput
            id={`${idp}-valor-servico`}
            value={h.form.valores.valor_servico}
            onChange={(v) => h.setValorField('valor_servico', v)}
            erro={errValor}
          />
        </Campo>
        <Campo id={`${idp}-aliquota-iss`} label="Alíquota de ISS (%)">
          <MoneyInput
            id={`${idp}-aliquota-iss`}
            value={h.form.valores.aliquota_iss}
            onChange={(v) => h.setValorField('aliquota_iss', v)}
          />
        </Campo>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Campo id={`${idp}-desc-incond`} label="Desconto incondicionado (R$)">
          <MoneyInput
            id={`${idp}-desc-incond`}
            value={h.form.valores.desconto_incondicionado}
            onChange={(v) => h.setValorField('desconto_incondicionado', v)}
          />
        </Campo>
        <Campo id={`${idp}-desc-cond`} label="Desconto condicionado (R$)">
          <MoneyInput
            id={`${idp}-desc-cond`}
            value={h.form.valores.desconto_condicionado}
            onChange={(v) => h.setValorField('desconto_condicionado', v)}
          />
        </Campo>
        <div className="flex items-end pb-1">
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${idp}-iss-retido`}
              checked={h.form.valores.iss_retido}
              onCheckedChange={(v) => h.setValorField('iss_retido', v === true)}
            />
            <Label htmlFor={`${idp}-iss-retido`} className="text-xs text-slate-700">
              ISS retido
            </Label>
          </div>
        </div>
      </div>

      <Collapsible>
        <CollapsibleTrigger className="group flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900">
          <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180" />
          Retenções Federais (IR, INSS, PIS, COFINS, CSLL)
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-3">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Campo id={`${idp}-ret-ir`} label="IR (R$)">
              <MoneyInput
                id={`${idp}-ret-ir`}
                value={h.form.valores.ret_ir}
                onChange={(v) => h.setValorField('ret_ir', v)}
              />
            </Campo>
            <Campo id={`${idp}-ret-inss`} label="INSS (R$)">
              <MoneyInput
                id={`${idp}-ret-inss`}
                value={h.form.valores.ret_inss}
                onChange={(v) => h.setValorField('ret_inss', v)}
              />
            </Campo>
            <Campo id={`${idp}-ret-pis`} label="PIS (R$)">
              <MoneyInput
                id={`${idp}-ret-pis`}
                value={h.form.valores.ret_pis}
                onChange={(v) => h.setValorField('ret_pis', v)}
              />
            </Campo>
            <Campo id={`${idp}-ret-cofins`} label="COFINS (R$)">
              <MoneyInput
                id={`${idp}-ret-cofins`}
                value={h.form.valores.ret_cofins}
                onChange={(v) => h.setValorField('ret_cofins', v)}
              />
            </Campo>
            <Campo id={`${idp}-ret-csll`} label="CSLL (R$)">
              <MoneyInput
                id={`${idp}-ret-csll`}
                value={h.form.valores.ret_csll}
                onChange={(v) => h.setValorField('ret_csll', v)}
              />
            </Campo>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </section>
  )
}

// ============================================================================
// Seção 4 — Pagamento, resumo, complementos e ações (fim do fluxo único)
// ============================================================================
export function SecaoRodape({ h, idp, onPreVisualizar }: SecoesProps) {
  return (
    <section aria-labelledby={`${idp}-titulo-rodape`} className="space-y-2.5">
      <h3 id={`${idp}-titulo-rodape`} className="sr-only">
        4. Pagamento, resumo e transmissão
      </h3>

      {/* Layout: pagamento/observações à esquerda, resumo financeiro à direita.
          Roda dentro do fluxo contínuo do diálogo (sem scroll interno). */}
      <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Campo id={`${idp}-forma-pagamento`} label="Forma de pagamento">
              <Select
                value={h.form.forma_pagamento}
                onValueChange={(v) => h.setField('forma_pagamento', v)}
              >
                <SelectTrigger id={`${idp}-forma-pagamento`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FORMAS_PAGAMENTO.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Campo
              id={`${idp}-valor-pagamento`}
              label="Valor do pagamento (R$)"
              hint="Vazio = total da nota."
            >
              <MoneyInput
                id={`${idp}-valor-pagamento`}
                value={h.form.valor_pagamento}
                onChange={(v) => h.setField('valor_pagamento', v)}
              />
            </Campo>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${idp}-enviar-email`}
              checked={h.form.enviar_email}
              onCheckedChange={(v) => h.setField('enviar_email', v === true)}
            />
            <Label htmlFor={`${idp}-enviar-email`} className="text-xs text-slate-700">
              Enviar XML e PDF por e-mail ao autorizar
            </Label>
          </div>
          <Campo id={`${idp}-info-compl`} label="Informações Complementares">
            <Textarea
              id={`${idp}-info-compl`}
              value={h.form.info_complementares}
              onChange={(e) => h.setField('info_complementares', e.target.value)}
              rows={2}
            />
          </Campo>
        </div>

        <div className="lg:justify-self-end">
          <ResumoFinanceiro resumo={h.resumo} idp={idp} />
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        {/* Os 3 botões passam pela guarda tentarAcao: com pendências, abre a
            caixa de aviso (modal) e destaca os campos — sem tocar no fluxo. */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={h.salvando !== null}
          onClick={() => h.tentarAcao('rascunho')}
        >
          {h.salvando === 'rascunho' && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}
          Salvar Rascunho
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={h.salvando !== null}
          onClick={onPreVisualizar}
        >
          Pré-visualizar (Espelho)
        </Button>
        <Button
          type="button"
          size="sm"
          className="bg-violet-600 text-white hover:bg-violet-700"
          disabled={h.salvando !== null}
          onClick={() => h.tentarAcao('emitir')}
        >
          {h.salvando === 'emitir' && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}
          Emitir e Transmitir
        </Button>
      </div>
    </section>
  )
}
