/**
 * useNfseEmissao — estado e orquestração do formulário de emissão de NFS-e
 * (seções 1, 2, 3.1 e 4 da spec). Toda a lógica de rede e regras fica aqui;
 * o componente NfseEmissaoDialog só renderiza.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import {
  buscarEmitentes,
  criarDocumentoFiscalForm,
  emitirNfseFormulario,
  getFiscalSettings,
  getUltimoNumeroNfse,
  resolveFiscalEscritorioId,
  salvarRascunhoNfse,
} from '@/services/fiscal'
import type { EmitenteFiscal, FiscalSettings } from '@/services/fiscal'
import type { ClientRecord } from '@/types/nfse-emissao'
import {
  aplicarVariaveis,
  calcularResumo,
  competenciaAtual,
  ehCampoConhecido,
  extrairCompetenciasFechadas,
  statusCertificadoA1,
  sugerirNumeracao,
  validarPreVoo,
  type NfseCampoChave,
  type NfseValoresForm,
  type PreFlight,
} from '@/lib/nfse-emissao-utils'

export interface NfseFormState {
  // Seção 1 — contexto
  emitente_id: string
  tipo_documento: 'nfse' | 'nfe' | 'nfce'
  ambiente: 'PRODUCTION' | 'HOMOLOGATION'
  competencia: string
  serie: string
  numero: string
  // Seção 2 — destinatário
  tomador_id: string
  tomador_doc: string
  tomador_nome: string
  tomador_email: string
  tomador_cep: string
  tomador_logradouro: string
  tomador_numero: string
  tomador_complemento: string
  tomador_bairro: string
  tomador_municipio_ibge: string
  tomador_municipio_nome: string
  tomador_uf: string
  tomador_indicador_ie: '1' | '2' | '9'
  tomador_ie: string
  // Seção 3.1 — NFS-e serviço
  modelo_id: string
  descricao: string
  codigo_lc116: string
  codigo_municipal: string
  cnae: string
  local_prestacao_ibge: string
  local_prestacao_uf: string
  valores: NfseValoresForm
  // Seção 4 — rodapé
  forma_pagamento: string
  valor_pagamento: string
  info_complementares: string
  enviar_email: boolean
}

export function formInicial(): NfseFormState {
  return {
    emitente_id: '',
    tipo_documento: 'nfse',
    // Nunca inicia em Produção: cai para Homologação até a config carregar.
    ambiente: 'HOMOLOGATION',
    competencia: competenciaAtual(),
    serie: '1',
    numero: '',
    tomador_id: '',
    tomador_doc: '',
    tomador_nome: '',
    tomador_email: '',
    tomador_cep: '',
    tomador_logradouro: '',
    tomador_numero: '',
    tomador_complemento: '',
    tomador_bairro: '',
    tomador_municipio_ibge: '',
    tomador_municipio_nome: '',
    tomador_uf: '',
    tomador_indicador_ie: '9',
    tomador_ie: '',
    modelo_id: '',
    descricao: '',
    codigo_lc116: '',
    codigo_municipal: '',
    cnae: '',
    local_prestacao_ibge: '',
    local_prestacao_uf: '',
    valores: {
      valor_servico: '',
      desconto_incondicionado: '0,00',
      desconto_condicionado: '0,00',
      aliquota_iss: '0,00',
      iss_retido: false,
      ret_ir: '0,00',
      ret_inss: '0,00',
      ret_pis: '0,00',
      ret_cofins: '0,00',
      ret_csll: '0,00',
    },
    forma_pagamento: 'pix',
    valor_pagamento: '',
    info_complementares: '',
    enviar_email: false,
  }
}

/** Modelo de serviço padrão do cliente (coleção client_service_models, 0142). */
export interface ModeloServicoFiscal {
  id: string
  nome: string
  codigo_lc116: string
  codigo_municipal: string
  cnae: string
  descricao_padrao: string
  aliquota_iss: number | null
  iss_retido: boolean
}

export interface UseNfseEmissao {
  form: NfseFormState
  setField: <K extends keyof NfseFormState>(key: K, value: NfseFormState[K]) => void
  setValorField: (key: keyof NfseValoresForm, value: string | boolean) => void
  emitentes: EmitenteFiscal[]
  emitentesLoading: boolean
  emitentesErro: string
  /** (Re)carrega a lista de empresas emitentes do escritório. */
  carregarEmitentes: () => void
  /** Marca um campo como tocado — o destaque de erro passa a valer para ele. */
  tocarCampo: (campo: NfseCampoChave) => void
  selecionarEmitente: (id: string) => void
  clientes: ClientRecord[]
  clientesLoading: boolean
  modelos: ModeloServicoFiscal[]
  modelosLoading: boolean
  aplicarModeloServico: (modeloId: string) => void
  resumo: ReturnType<typeof calcularResumo>
  preVoo: PreFlight
  competenciasFechadas: string[]
  settings: FiscalSettings | null
  settingsErro: string
  isAdmin: boolean
  salvando: 'rascunho' | 'emitir' | null
  resultado: { tipo: 'ok' | 'erro' | 'aviso'; mensagem: string; raw?: string } | null
  setResultadoAviso: (mensagem: string) => void
  /** Caixa de aviso (modal): mensagens + campos destacados, aberta pelos botões. */
  caixaAviso: { aberta: boolean; titulo: string; mensagens: string[] } | null
  fecharCaixaAviso: () => void
  /** Pendências de preenchimento/configuração em destaque (chaves do form). */
  errosAtivos: Set<NfseCampoChave>
  /** Ponto de entrada dos 3 botões: valida e abre a caixa quando falta algo. */
  tentarAcao: (acao: 'rascunho' | 'previsualizar' | 'emitir') => void
  salvarRascunho: () => Promise<void>
  emitir: () => Promise<void>
  recarregarNumeracao: () => void
  reset: () => void
}

export function useNfseEmissao(open: boolean, onOpenChange: (o: boolean) => void): UseNfseEmissao {
  const [form, setForm] = useState<NfseFormState>(formInicial)
  const [emitentes, setEmitentes] = useState<EmitenteFiscal[]>([])
  const [emitentesLoading, setEmitentesLoading] = useState(false)
  const [emitentesErro, setEmitentesErro] = useState('')
  const [clientes, setClientes] = useState<ClientRecord[]>([])
  const [clientesLoading, setClientesLoading] = useState(false)
  const [modelos, setModelos] = useState<ModeloServicoFiscal[]>([])
  const [modelosLoading, setModelosLoading] = useState(false)
  const [settings, setSettings] = useState<FiscalSettings | null>(null)
  const [settingsErro, setSettingsErro] = useState('')
  const [isAdmin, setIsAdmin] = useState(false)
  const [salvando, setSalvando] = useState<'rascunho' | 'emitir' | null>(null)
  const [resultado, setResultado] = useState<UseNfseEmissao['resultado']>(null)
  const [caixaAviso, setCaixaAviso] = useState<UseNfseEmissao['caixaAviso']>(null)
  const [mostrarErros, setMostrarErros] = useState(false)
  const [numeracaoKey, setNumeracaoKey] = useState(0)
  const [camposTocados, setCamposTocados] = useState<Set<NfseCampoChave>>(new Set())
  const emitentesCarregadasRef = useRef(false)

  const setField = useCallback(<K extends keyof NfseFormState>(key: K, value: NfseFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
  }, [])

  const setValorField = useCallback((key: keyof NfseValoresForm, value: string | boolean) => {
    setForm((f) => ({ ...f, valores: { ...f.valores, [key]: value } }))
  }, [])

  // ---- seção 1: empresas emitentes (lista do escritório p/ o combobox) ----
  const carregarEmitentes = useCallback(() => {
    setEmitentesLoading(true)
    setEmitentesErro('')
    buscarEmitentes('')
      .then((lista) => {
        emitentesCarregadasRef.current = true
        setEmitentes(lista)
      })
      .catch((err: unknown) => {
        emitentesCarregadasRef.current = false
        setEmitentesErro(
          err instanceof Error ? err.message : 'Falha ao buscar as empresas emitentes.',
        )
        setEmitentes([])
      })
      .finally(() => {
        setEmitentesLoading(false)
      })
  }, [])

  // ---- dados de abertura ------------------------------------------------
  useEffect(() => {
    if (!open) return
    setResultado(null)
    setCamposTocados(new Set())
    setCaixaAviso(null)
    setMostrarErros(false)
    let alive = true
    ;(async () => {
      try {
        const auth = pb.authStore.model as { role?: string } | null
        setIsAdmin(String(auth?.role || '') === 'admin')
      } catch {
        setIsAdmin(false)
      }
      // Ambiente inicial: configuração do sistema; sem configuração → Homologação.
      try {
        const s = await getFiscalSettings()
        if (alive) {
          setSettings(s)
          if (s?.ambiente) setField('ambiente', s.ambiente)
        }
      } catch (err) {
        if (alive)
          setSettingsErro(
            err instanceof Error ? err.message : 'Falha ao carregar as configurações fiscais.',
          )
      }
    })()
    carregarEmitentes()
    return () => {
      alive = false
    }
  }, [open, carregarEmitentes, setField])

  // ---- seção 2: clientes cadastrados (tomador) ---------------------------
  useEffect(() => {
    if (!open) return
    let alive = true
    setClientesLoading(true)
    pb.collection('users')
      .getFullList<ClientRecord>({ filter: "role = 'client'", sort: 'name' })
      .then((lista) => {
        if (alive) setClientes(lista)
      })
      .catch(() => {
        if (alive) setClientes([])
      })
      .finally(() => {
        if (alive) setClientesLoading(false)
      })
    return () => {
      alive = false
    }
  }, [open])

  // ---- seção 3.1: modelos de serviço do emitente (client_service_models) --
  useEffect(() => {
    if (!open || !form.emitente_id) {
      setModelos([])
      return
    }
    let alive = true
    setModelosLoading(true)
    pb.collection('client_service_models')
      .getFullList<ModeloServicoFiscal>({
        filter: `company_id = '${form.emitente_id}'`,
        sort: 'nome',
      })
      .then((lista) => {
        if (alive) setModelos(lista)
      })
      .catch(() => {
        if (alive) setModelos([])
      })
      .finally(() => {
        if (alive) setModelosLoading(false)
      })
    return () => {
      alive = false
    }
  }, [open, form.emitente_id])

  // ---- número automático: SOMENTE após selecionar a empresa emitente ------
  useEffect(() => {
    if (!open) return
    // Sem emitente: campo Número vazio (placeholder "Automático" na UI).
    if (!form.emitente_id) {
      setForm((f) => (f.numero ? { ...f, numero: '' } : f))
      return
    }
    let alive = true
    getUltimoNumeroNfse(form.ambiente, form.serie)
      .then((ultima) => {
        if (!alive) return
        const { serie, numero } = sugerirNumeracao(form.serie, ultima)
        setForm((f) => ({ ...f, serie: f.serie || serie, numero: f.numero || numero }))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [open, form.ambiente, form.serie, form.emitente_id, numeracaoKey])

  // ---- resumo financeiro + pré-voo ---------------------------------------
  const resumo = useMemo(() => calcularResumo(form.valores), [form.valores])

  const competenciasFechadas = useMemo(
    () => extrairCompetenciasFechadas(settings?.config as Record<string, unknown> | undefined),
    [settings],
  )

  const preVoo = useMemo(() => {
    const emitente = emitentes.find((e) => e.id === form.emitente_id)
    const cert = statusCertificadoA1(emitente?.cert_a1_validade)
    return validarPreVoo({
      temEmitente: Boolean(form.emitente_id),
      certificado: cert,
      ibgeEmitente: emitente?.fiscal_municipio_ibge || '',
      ibgePrestacao: form.local_prestacao_ibge || form.tomador_municipio_ibge,
      codigoLc116: form.codigo_lc116,
      competencia: form.competencia,
      competenciasFechadas,
      tomadorDoc: form.tomador_doc,
      tomadorNome: form.tomador_nome,
      descricao: aplicarVariaveis(form.descricao, { COMPETENCIA: form.competencia }),
      valorServico: resumo.valorServico,
    })
  }, [form, emitentes, resumo, competenciasFechadas])

  // ---- seção 1: selecionar emitente preenche UF/IBGE/IE/IM/CRT/cert ------
  const selecionarEmitente = useCallback(
    (id: string) => {
      setField('emitente_id', id)
      const e = emitentes.find((x) => x.id === id)
      if (!e) return
      setForm((f) => ({
        ...f,
        emitente_id: id,
        // Local da prestação default = município do emitente (pode ser alterado)
        local_prestacao_ibge: f.local_prestacao_ibge || e.fiscal_municipio_ibge || '',
        local_prestacao_uf: f.local_prestacao_uf || e.fiscal_uf || '',
      }))
    },
    [emitentes, setField],
  )

  // ---- seção 3.1: modelo/serviço padrão preenche códigos e alíquotas -----
  const aplicarModeloServico = useCallback(
    (modeloId: string) => {
      setField('modelo_id', modeloId)
      const modelo = modelos.find((m) => m.id === modeloId)
      if (!modelo) return
      setForm((f) => ({
        ...f,
        descricao: f.descricao || modelo.descricao_padrao || '',
        codigo_lc116: modelo.codigo_lc116 || f.codigo_lc116,
        codigo_municipal: modelo.codigo_municipal || f.codigo_municipal,
        cnae: modelo.cnae || f.cnae,
        valores: {
          ...f.valores,
          aliquota_iss:
            modelo.aliquota_iss != null ? String(modelo.aliquota_iss) : f.valores.aliquota_iss,
          iss_retido: modelo.iss_retido ?? f.valores.iss_retido,
        },
      }))
    },
    [modelos, setField],
  )

  // ---- seção 4: salvar rascunho / emitir ---------------------------------
  const montarPayload = useCallback(
    (status: 'rascunho' | 'pendente_envio') => {
      const emitente = emitentes.find((e) => e.id === form.emitente_id)
      return {
        escritorio_id: settings?.escritorio_id || '',
        company_id: form.emitente_id,
        tomador_id: form.tomador_id || null,
        tipo_documento: 'NFS-e',
        ambiente: form.ambiente,
        competencia: form.competencia,
        serie: form.serie,
        numero: form.numero,
        status,
        valor: resumo.valorServico,
        form_data: {
          emitente: emitente
            ? {
                nome: emitente.name,
                tax_id: emitente.tax_id,
                uf: emitente.fiscal_uf,
                municipio_ibge: emitente.fiscal_municipio_ibge,
                ie: emitente.fiscal_ie,
                im: emitente.fiscal_im,
                crt: emitente.fiscal_crt,
              }
            : null,
          tomador: {
            doc: form.tomador_doc,
            nome: form.tomador_nome,
            email: form.tomador_email,
            cep: form.tomador_cep,
            logradouro: form.tomador_logradouro,
            numero: form.tomador_numero,
            complemento: form.tomador_complemento,
            bairro: form.tomador_bairro,
            municipio_ibge: form.tomador_municipio_ibge,
            municipio_nome: form.tomador_municipio_nome,
            uf: form.tomador_uf,
            indicador_ie: form.tomador_indicador_ie,
            ie: form.tomador_ie,
          },
          servico: {
            modelo_id: form.modelo_id,
            descricao: aplicarVariaveis(form.descricao, { COMPETENCIA: form.competencia }),
            codigo_lc116: form.codigo_lc116,
            codigo_municipal: form.codigo_municipal,
            cnae: form.cnae,
            local_prestacao_ibge: form.local_prestacao_ibge,
            local_prestacao_uf: form.local_prestacao_uf,
          },
          valores: { ...form.valores, resumo },
          rodape: {
            forma_pagamento: form.forma_pagamento,
            valor_pagamento: form.valor_pagamento,
            info_complementares: form.info_complementares,
            enviar_email: form.enviar_email,
          },
        },
      }
    },
    [form, emitentes, settings, resumo],
  )

  const reset = useCallback(() => {
    setForm(formInicial())
    setResultado(null)
  }, [])

  /** Aviso simples exibido no rodapé do diálogo (ex.: pré-visualização). */
  const setResultadoAviso = useCallback((mensagem: string) => {
    setResultado({ tipo: 'aviso', mensagem })
  }, [])

  const salvarRascunho = useCallback(async () => {
    setSalvando('rascunho')
    setResultado(null)
    try {
      const payload = montarPayload('rascunho')
      if (!payload.company_id)
        throw new Error('Selecione a empresa emitente antes de salvar o rascunho.')
      const authModel = pb.authStore.model as { id?: string } | null
      const emit = (payload.form_data as { emitente?: { nome?: string } | null })?.emitente
      // fiscal_drafts (0142): fiscal_documents NÃO tem status 'rascunho'
      await salvarRascunhoNfse({
        escritorio_id: payload.escritorio_id,
        company_id: payload.company_id,
        tomador_id: payload.tomador_id || null,
        created_by: String(authModel?.id || ''),
        titulo: `Rascunho NFS-e — ${emit?.nome || 'empresa'} — ${payload.competencia}`,
        tipo_documento: 'nfse',
        ambiente: form.ambiente === 'PRODUCTION' ? 'PRODUCAO' : 'HOMOLOGACAO',
        competencia: payload.competencia,
        serie: payload.serie,
        numero: payload.numero,
        valor_total: resumo.valorServico,
        form_data: payload.form_data,
      })
      setResultado({
        tipo: 'ok',
        mensagem: 'Rascunho salvo com sucesso. Consulte-o depois para continuar a emissão.',
      })
    } catch (err) {
      const e = err as { response?: { message?: string }; message?: string }
      setResultado({
        tipo: 'erro',
        mensagem: e?.response?.message || e?.message || 'Falha ao salvar o rascunho.',
      })
    } finally {
      setSalvando(null)
    }
  }, [montarPayload, form.ambiente, resumo.valorServico])

  const emitir = useCallback(async () => {
    if (preVoo.blocking.length > 0) {
      setResultado({
        tipo: 'aviso',
        mensagem: 'Validação pré-voo: corrija os pontos abaixo antes de transmitir.',
        raw: preVoo.blocking.join('\n'),
      })
      return
    }
    setSalvando('emitir')
    setResultado(null)
    try {
      // 1) grava o documento fiscal como pendente de envio (fiscal_documents)
      const authModel = pb.authStore.model as { id?: string } | null
      const docData = {
        ...montarPayload('pendente_envio'),
        type: 'NFS-e',
        client_id: form.tomador_id || form.emitente_id,
        created_by: String(authModel?.id || ''),
      }
      const docId = await criarDocumentoFiscalForm(docData)
      if (!docId) throw new Error('Falha ao registrar o documento fiscal da NFS-e.')
      // 2) transmite via rota do backend (gate 0.0.297)
      const res = await emitirNfseFormulario(docId)
      if (res?.success) {
        setResultado({
          tipo: 'ok',
          mensagem: res.message || 'NFS-e transmitida. Acompanhe o status em Notas Fiscais.',
          raw: res.document ? JSON.stringify(res.document, null, 2) : undefined,
        })
      } else {
        setResultado({
          tipo: 'erro',
          mensagem:
            res?.message || res?.error || 'O backend rejeitou a emissão (veja o retorno abaixo).',
          raw: JSON.stringify(res, null, 2),
        })
      }
    } catch (err) {
      const e = err as { response?: { message?: string; data?: unknown }; message?: string }
      setResultado({
        tipo: 'erro',
        mensagem:
          e?.response?.message || e?.message || 'Falha na emissão — veja o retorno do backend.',
        raw: e?.response?.data ? JSON.stringify(e.response.data, null, 2) : undefined,
      })
    } finally {
      setSalvando(null)
    }
  }, [montarPayload, preVoo])

  const recarregarNumeracao = useCallback(() => setNumeracaoKey((k) => k + 1), [])

  // ---- guarda dos botões: valida e abre a caixa de aviso ------------------
  const tentarAcao = useCallback(
    (acao: 'rascunho' | 'previsualizar' | 'emitir') => {
      if (salvando !== null) return
      setResultado(null)

      // 1) pré-requisitos de emissão (configuração) — só bloqueia "emitir".
      if (acao === 'emitir') {
        const erros: string[] = []
        if (!settings?.api_key_configured) {
          erros.push(
            'Chave de API (api_key) do gateway fiscal não configurada — cadastre-a em Configurações Fiscais antes de transmitir.',
          )
        }
        if (!settings?.provider || settings.provider === 'none') {
          erros.push('Provedor de NFS-e não selecionado — configure-o em Configurações Fiscais.')
        }
        if (erros.length > 0) {
          setMostrarErros(true)
          setCaixaAviso({
            aberta: true,
            titulo: 'Não é possível transmitir — configuração ausente',
            mensagens: erros,
          })
          return
        }
      }

      // 2) campos obrigatórios do formulário (pré-voo).
      if (preVoo.blocking.length > 0) {
        setMostrarErros(true)
        setCaixaAviso({
          aberta: true,
          titulo:
            acao === 'emitir'
              ? 'Não é possível transmitir — campos obrigatórios pendentes'
              : 'Atenção — campos obrigatórios pendentes',
          mensagens: preVoo.blocking,
        })
        return
      }

      // 3) tudo válido — segue o fluxo normal da ação.
      if (acao === 'rascunho') void salvarRascunho()
      else if (acao === 'emitir') void emitir()
      else
        setResultadoAviso(
          'Pré-visualização (Espelho) ainda não implementada — a transmissão não é afetada.',
        )
    },
    [settings, preVoo, salvando, salvarRascunho, emitir, setResultadoAviso],
  )

  /**
   * Pendências ativas (destaque vermelho): só vale para campos JÁ tocados
   * (onBlur) ou depois do primeiro clique num botão do rodapé (mostrarErros).
   * Evita a validação prematura — nada de erro antes da interação.
   */
  const errosAtivos = useMemo(() => {
    const set = new Set<NfseCampoChave>()
    if (mostrarErros) {
      for (const c of preVoo.campos) if (ehCampoConhecido(c)) set.add(c)
      if (settings && !settings.api_key_configured) set.add('api_key_gateway')
      return set
    }
    for (const c of camposTocados) if (preVoo.campos.includes(c)) set.add(c)
    return set
  }, [mostrarErros, camposTocados, preVoo.campos, settings])

  const fecharCaixaAviso = useCallback(() => {
    setCaixaAviso(null)
  }, [])

  const tocarCampo = useCallback((campo: NfseCampoChave) => {
    setCamposTocados((prev) => {
      if (prev.has(campo)) return prev
      const next = new Set(prev)
      next.add(campo)
      return next
    })
  }, [])

  return {
    form,
    setField,
    setValorField,
    emitentes,
    emitentesLoading,
    emitentesErro,
    carregarEmitentes,
    tocarCampo,
    selecionarEmitente,
    clientes,
    clientesLoading,
    modelos,
    modelosLoading,
    aplicarModeloServico,
    resumo,
    preVoo,
    competenciasFechadas,
    settings,
    settingsErro,
    isAdmin,
    salvando,
    resultado,
    setResultadoAviso,
    caixaAviso,
    fecharCaixaAviso,
    errosAtivos,
    tentarAcao,
    salvarRascunho,
    emitir,
    recarregarNumeracao,
    reset,
  }
}
