/**
 * useNfseEmissao — estado e orquestração do formulário de emissão de NFS-e
 * (seções 1, 2, 3.1 e 4 da spec). Toda a lógica de rede e regras fica aqui;
 * o componente NfseEmissaoDialog só renderiza.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import {
  buscarEmitentes,
  getFiscalSettings,
  getUltimoNumeroNfse,
  resolveFiscalEscritorioId,
} from '@/services/fiscal'
import type { EmitenteFiscal, FiscalSettings } from '@/services/fiscal'
import type { ClientRecord } from '@/types/nfse-emissao'
import {
  aplicarVariaveis,
  calcularResumo,
  competenciaAtual,
  extrairCompetenciasFechadas,
  statusCertificadoA1,
  sugerirNumeracao,
  validarPreVoo,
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
    ambiente: 'PRODUCTION',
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

export interface UseNfseEmissao {
  form: NfseFormState
  setField: <K extends keyof NfseFormState>(key: K, value: NfseFormState[K]) => void
  setValorField: (key: keyof NfseValoresForm, value: string | boolean) => void
  emitentes: EmitenteFiscal[]
  emitentesLoading: boolean
  emitentesErro: string
  buscarEmitentesDebounced: (q: string) => void
  selecionarEmitente: (id: string) => void
  clientes: ClientRecord[]
  clientesLoading: boolean
  aplicarModeloServico: (modeloId: string) => void
  resumo: ReturnType<typeof calcularResumo>
  preVoo: PreFlight
  competenciasFechadas: string[]
  settings: FiscalSettings | null
  settingsErro: string
  isAdmin: boolean
  salvando: 'rascunho' | 'emitir' | null
  resultado: { tipo: 'ok' | 'erro' | 'aviso'; mensagem: string; raw?: string } | null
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
  const [settings, setSettings] = useState<FiscalSettings | null>(null)
  const [settingsErro, setSettingsErro] = useState('')
  const [isAdmin, setIsAdmin] = useState(false)
  const [salvando, setSalvando] = useState<'rascunho' | 'emitir' | null>(null)
  const [resultado, setResultado] = useState<UseNfseEmissao['resultado']>(null)
  const [numeracaoKey, setNumeracaoKey] = useState(0)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const setField = useCallback(<K extends keyof NfseFormState>(key: K, value: NfseFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
  }, [])

  const setValorField = useCallback((key: keyof NfseValoresForm, value: string | boolean) => {
    setForm((f) => ({ ...f, valores: { ...f.valores, [key]: value } }))
  }, [])

  // ---- dados de abertura ------------------------------------------------
  useEffect(() => {
    if (!open) return
    setResultado(null)
    let alive = true
    ;(async () => {
      try {
        const auth = pb.authStore.model as { role?: string } | null
        setIsAdmin(String(auth?.role || '') === 'admin')
      } catch {
        setIsAdmin(false)
      }
      try {
        const s = await getFiscalSettings()
        if (alive) setSettings(s)
      } catch (err) {
        if (alive)
          setSettingsErro(
            err instanceof Error ? err.message : 'Falha ao carregar as configurações fiscais.',
          )
      }
    })()
    return () => {
      alive = false
    }
  }, [open])

  // ---- seção 1: busca de emitentes ---------------------------------------
  const buscarEmitentesDebounced = useCallback((q: string) => {
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(async () => {
      setEmitentesLoading(true)
      setEmitentesErro('')
      try {
        const lista = await buscarEmitentes(q.trim())
        setEmitentes(lista)
      } catch (err) {
        setEmitentesErro(err instanceof Error ? err.message : 'Falha ao buscar empresas emitentes.')
        setEmitentes([])
      } finally {
        setEmitentesLoading(false)
      }
    }, 350)
  }, [])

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

  // ---- número automático (edição restrita a admin) -----------------------
  useEffect(() => {
    if (!open || form.emitente_id || !isAdmin) return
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
  }, [open, isAdmin, form.ambiente, form.serie, form.emitente_id, numeracaoKey])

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
    [setField],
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

  const salvarRascunho = useCallback(async () => {
    setSalvando('rascunho')
    setResultado(null)
    try {
      const payload = montarPayload('rascunho')
      if (!payload.company_id)
        throw new Error('Selecione a empresa emitente antes de salvar o rascunho.')
      await pb.collection('fiscal_documents').create(payload)
      setResultado({
        tipo: 'ok',
        mensagem:
          'Rascunho salvo. Consulte em Notas Fiscais (Relatórios NFS-e) para continuar depois.',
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
  }, [montarPayload])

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
      // 1) grava o documento fiscal como pendente de envio
      const doc = await pb.collection('fiscal_documents').create(montarPayload('pendente_envio'))
      // 2) chama a rota de emissão existente (gate 0.0.297)
      const res = await pb.send<{
        success: boolean
        message?: string
        document?: Record<string, unknown>
        error?: string
      }>('/backend/v1/fiscal/emit', {
        method: 'POST',
        body: JSON.stringify({ fiscal_document_id: doc.id }),
        headers: { 'Content-Type': 'application/json' },
      })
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

  return {
    form,
    setField,
    setValorField,
    emitentes,
    emitentesLoading,
    emitentesErro,
    buscarEmitentesDebounced,
    selecionarEmitente,
    clientes,
    clientesLoading,
    aplicarModeloServico,
    resumo,
    preVoo,
    competenciasFechadas,
    settings,
    settingsErro,
    isAdmin,
    salvando,
    resultado,
    salvarRascunho,
    emitir,
    recarregarNumeracao,
    reset,
  }
}
