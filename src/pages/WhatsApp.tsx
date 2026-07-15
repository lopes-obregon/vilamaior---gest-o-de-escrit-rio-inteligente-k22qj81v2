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

export default function WhatsApp() {
  const [config, setConfig] = useState<any | null>(null)
  const [form, setForm] = useState({
    instance_name: '',
    api_url: '',
    sender_number: '',
    api_token: '',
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
            instance_name: c.instance_name || '',
            api_url: c.api_url || '',
            sender_number: c.sender_number || '',
            api_token: c.api_token || '',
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
    <div className="max-w-2xl space-y-6 animate-fade-in">
      <div>
        <h1 className="text-3xl font-bold text-slate-800">Configuração do WhatsApp</h1>
        <p className="text-slate-500 mt-1">
          Registre o número remetente e as credenciais da API para envio de mensagens.
        </p>
      </div>

      {config && (
        <Badge variant="secondary" className="bg-green-100 text-green-700">
          Configuração ativa
        </Badge>
      )}

      <Card className="shadow-sm border border-slate-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Smartphone size={20} className="text-green-600" />
            Dados da Conexão
          </CardTitle>
          <CardDescription>Configure a integração com a API do WhatsApp.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-5">
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <Link2 size={14} /> API URL
              </Label>
              <Input
                required
                placeholder="https://api.exemplo.com"
                value={form.api_url}
                onChange={(e) => setForm({ ...form, api_url: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <Hash size={14} /> Nome da Instância
              </Label>
              <Input
                required
                placeholder="minha-instancia"
                value={form.instance_name}
                onChange={(e) => setForm({ ...form, instance_name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Número Remetente</Label>
              <Input
                required
                placeholder="+55 11 99999-9999"
                value={form.sender_number}
                onChange={(e) => setForm({ ...form, sender_number: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <KeyRound size={14} /> API Token
              </Label>
              <Input
                type="password"
                placeholder="Token de autenticação"
                value={form.api_token}
                onChange={(e) => setForm({ ...form, api_token: e.target.value })}
              />
              <p className="text-xs text-slate-400">
                O token é armazenado de forma segura e usado apenas para autenticar o envio.
              </p>
            </div>
            <div className="flex items-center justify-between pt-2">
              <div>
                <p className="font-medium text-slate-800">Configuração Ativa</p>
                <p className="text-sm text-slate-500">Habilitar envio de mensagens</p>
              </div>
              <Switch
                checked={form.is_active}
                onCheckedChange={(v) => setForm({ ...form, is_active: v })}
              />
            </div>
            <Button
              type="submit"
              disabled={saving}
              className="w-full bg-green-600 hover:bg-green-700 text-white"
            >
              <Save size={16} className="mr-2" />
              {saving ? 'Salvando...' : 'Salvar Configuração'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
