import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { toast } from 'sonner'

export default function WhatsApp() {
  const save = () => toast.success('Configurações de automação salvas com sucesso!')

  return (
    <div className="max-w-2xl space-y-6 animate-fade-in">
      <div>
        <h1 className="text-3xl font-bold text-slate-800">Integração WhatsApp</h1>
        <p className="text-slate-500 mt-1">
          Configure alertas automáticos para seus clientes e equipe.
        </p>
      </div>

      <Card className="shadow-sm border border-slate-200">
        <CardHeader>
          <CardTitle>Configurações de Conexão</CardTitle>
          <CardDescription>Conecte o número de atendimento do escritório.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Número do WhatsApp</Label>
            <Input placeholder="+55 11 99999-9999" defaultValue="+55 11 98765-4321" />
          </div>
          <Button onClick={save} className="bg-teal-600 hover:bg-teal-700 text-white">
            Conectar / Atualizar
          </Button>
        </CardContent>
      </Card>

      <Card className="shadow-sm border border-slate-200">
        <CardHeader>
          <CardTitle>Gatilhos de Automação</CardTitle>
          <CardDescription>Eventos que disparam mensagens automáticas</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-slate-800">Lembrete de Vencimento</p>
              <p className="text-sm text-slate-500">
                Avisar cliente e admin 7 dias antes do vencimento de documento.
              </p>
            </div>
            <Switch defaultChecked onCheckedChange={save} />
          </div>
          <div className="h-px bg-slate-100" />
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-slate-800">Confirmação de Agendamento</p>
              <p className="text-sm text-slate-500">Enviar mensagem 24h antes da reunião.</p>
            </div>
            <Switch defaultChecked onCheckedChange={save} />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
