import { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { api } from '@/services/api'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { Save, Smartphone, KeyRound, Link2, Hash } from 'lucide-react'

import { Link } from 'react-router-dom'
import { ArrowRight, Bot, ShieldCheck, CheckCircle2 } from 'lucide-react'

export default function WhatsApp() {
  const [config, setConfig] = useState<any | null>(null)
  const [form, setForm] = useState({
    provider: 'none',
    instance_name: '',
    api_url: '',
    sender_number: '',
    api_token: '',
    phone_number_id: '',
    webhook_secret: '',
    default_greeting: '',
    escalation_keywords: '',
    is_active: true,
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api
      .getWhatsAppConfig()
      .then((list) => {
        if (list.length > 0) {
          const c = list[0]
          setConfig(c)
          setForm({
            provider: c.provider || 'none',
            instance_name: c.instance_name || '',
            api_url: c.api_url || '',
            sender_number: c.sender_number || '',
            api_token: c.api_token || '',
            phone_number_id: c.phone_number_id || '',
            webhook_secret: c.webhook_secret || '',
            default_greeting: c.default_greeting || '',
            escalation_keywords: c.escalation_keywords || '',
            is_active: c.is_active ?? true,
          })
        }
      })
      .catch(() => toast.error('Erro ao carregar configuração'))
      .finally(() => setLoading(false))
  }, [])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const data = { ...form }
      if (config) {
        await api.updateWhatsAppConfig(config.id, data)
      } else {
        await api.createWhatsAppConfig(data)
      }
      toast.success('Configuração salva com sucesso!')
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="p-8 text-slate-400">Carregando configuração...</div>

  return (
    <div className="max-w-4xl space-y-6 animate-fade-in pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              WhatsApp & Atendimento
            </h1>
            <Badge
              variant="outline"
              className="bg-green-50 text-green-700 border-green-200 text-xs"
            >
              Ô Vila! Triagem + Escalonamento
            </Badge>
          </div>
          <p className="text-slate-500 mt-1 text-sm">
            Estrutura unificada de mensagens, triagem inteligente e controle de conexões.
          </p>
        </div>

        <Link to="/integracoes">
          <Button
            variant="outline"
            className="text-xs gap-1.5 border-blue-200 text-blue-900 hover:bg-blue-50"
          >
            Painel Geral de Integrações
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-bold text-slate-500 uppercase">Modo Selecionado</p>
          <p className="text-lg font-bold text-slate-900 mt-1">
            {form.provider === 'none'
              ? 'Estrutura Pronta (Passivo)'
              : form.provider === 'meta_cloud'
                ? 'Meta Cloud API'
                : 'Gateway Próprio'}
          </p>
          <span className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1 mt-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Triagem Ô Vila Ativa
          </span>
        </Card>

        <Card className="border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-bold text-slate-500 uppercase">Política de Resposta</p>
          <p className="text-lg font-bold text-slate-900 mt-1">Triagem + Escalonamento</p>
          <p className="text-xs text-slate-500 mt-1">
            Casos críticos vão ao sino sem resposta robótica
          </p>
        </Card>

        <Card className="border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-bold text-slate-500 uppercase">Central de Gestão</p>
          <p className="text-sm font-semibold text-blue-900 mt-1">Aba WhatsApp em Integrações</p>
          <Link to="/integracoes" className="text-xs text-blue-600 hover:underline mt-1 block">
            Acessar histórico completo e Webhook &rarr;
          </Link>
        </Card>
      </div>

      <Card className="shadow-xs border border-slate-200 bg-white">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Smartphone size={18} className="text-green-600" />
            Configuração da Conexão
          </CardTitle>
          <CardDescription className="text-xs">
            Escolha o provedor de envio e as credenciais. Para manter o sistema seguro sem custos ou
            terceiros, use "Não conectado".
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Provedor de Conexão</Label>
              <select
                className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 py-1 text-xs shadow-xs focus:outline-none focus:ring-1 focus:ring-slate-950"
                value={form.provider}
                onChange={(e) => setForm({ ...form, provider: e.target.value })}
              >
                <option value="none">Não conectado (apenas estrutura pronta — recomendado)</option>
                <option value="meta_cloud">Meta WhatsApp Cloud API (Oficial Facebook)</option>
                <option value="gateway">Gateway próprio (Evolution / Z-API / Baileys)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label>Número do WhatsApp do Escritório</Label>
                <Input
                  placeholder="+55 67 99999-9999"
                  value={form.sender_number}
                  onChange={(e) => setForm({ ...form, sender_number: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Webhook Secret / Verify Token</Label>
                <Input
                  type="password"
                  placeholder="Token de verificação do webhook"
                  value={form.webhook_secret}
                  onChange={(e) => setForm({ ...form, webhook_secret: e.target.value })}
                />
              </div>
            </div>

            {form.provider === 'meta_cloud' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="space-y-1">
                  <Label>Phone Number ID (Meta Graph)</Label>
                  <Input
                    placeholder="Ex: 104592039401928"
                    value={form.phone_number_id}
                    onChange={(e) => setForm({ ...form, phone_number_id: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Token Permanente da Meta</Label>
                  <Input
                    type="password"
                    placeholder="EAAGm..."
                    value={form.api_token}
                    onChange={(e) => setForm({ ...form, api_token: e.target.value })}
                  />
                </div>
              </div>
            )}

            {form.provider === 'gateway' && (
              <div className="space-y-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="space-y-1">
                  <Label className="flex items-center gap-1.5">
                    <Link2 size={13} /> API URL do Gateway
                  </Label>
                  <Input
                    placeholder="https://api.meugateway.com.br"
                    value={form.api_url}
                    onChange={(e) => setForm({ ...form, api_url: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label className="flex items-center gap-1.5">
                      <Hash size={13} /> Nome da Instância
                    </Label>
                    <Input
                      placeholder="vilamaior-whatsapp"
                      value={form.instance_name}
                      onChange={(e) => setForm({ ...form, instance_name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="flex items-center gap-1.5">
                      <KeyRound size={13} /> API Key / Token
                    </Label>
                    <Input
                      type="password"
                      placeholder="Token do gateway"
                      value={form.api_token}
                      onChange={(e) => setForm({ ...form, api_token: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <div>
                <p className="font-semibold text-slate-800">Módulo WhatsApp Ativo</p>
                <p className="text-slate-500 text-[11px]">Habilitar recebimento e triagem</p>
              </div>
              <Switch
                checked={form.is_active}
                onCheckedChange={(v) => setForm({ ...form, is_active: v })}
              />
            </div>

            <Button
              type="submit"
              disabled={saving}
              className="w-full bg-blue-900 hover:bg-blue-950 text-white text-xs"
            >
              <Save size={14} className="mr-2" />
              {saving ? 'Salvando...' : 'Salvar Configuração'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
