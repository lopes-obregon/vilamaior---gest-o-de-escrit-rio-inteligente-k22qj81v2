import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { api } from '@/services/api'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'

interface UserFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user?: any | null
  onSaved: () => void
}

export function UserFormDialog({ open, onOpenChange, user, onSaved }: UserFormDialogProps) {
  const isEdit = !!user
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    pass: '',
    role: 'client',
    tax_id: '',
    description: '',
  })

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '',
        pass: '',
        role: user.role || 'client',
        tax_id: user.tax_id || '',
        description: user.description || '',
      })
    } else {
      setForm({
        name: '',
        email: '',
        phone: '',
        pass: '',
        role: 'client',
        tax_id: '',
        description: '',
      })
    }
  }, [user, open])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const data: Record<string, unknown> = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        role: form.role,
        tax_id: form.tax_id,
        description: form.description,
      }
      if (form.phone) {
        data.username = form.phone.replace(/\D/g, '')
      }
      if (form.pass) {
        data.password = form.pass
        data.passwordConfirm = form.pass
      }
      if (isEdit) {
        await api.updateUser(user.id, data)
        toast.success('Usuário atualizado')
      } else {
        if (!form.pass) {
          toast.error('Senha é obrigatória')
          return
        }
        await api.createUser(data)
        toast.success('Usuário criado')
      }
      onOpenChange(false)
      onSaved()
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Editar Cadastro' : 'Novo Cadastro'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div>
            <Label>Nome</Label>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <Label>Email</Label>
            <Input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div>
            <Label>Telefone</Label>
            <Input
              value={form.phone}
              placeholder="+55 11 99999-9999"
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div>
            <Label>Senha {isEdit && '(deixe em branco para manter)'}</Label>
            <Input
              type="password"
              required={!isEdit}
              value={form.pass}
              onChange={(e) => setForm({ ...form, pass: e.target.value })}
            />
          </div>
          <div>
            <Label>Papel</Label>
            <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="client">Cliente</SelectItem>
                <SelectItem value="employee">Funcionário</SelectItem>
                <SelectItem value="admin">Administrador</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {form.role === 'client' && (
            <>
              <div>
                <Label>CPF/CNPJ</Label>
                <Input
                  value={form.tax_id}
                  placeholder="000.000.000-00"
                  onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
                />
              </div>
              <div>
                <Label>Descrição / Observações</Label>
                <Textarea
                  value={form.description}
                  placeholder="Notas sobre o cliente..."
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
            </>
          )}
          <Button type="submit" className="w-full bg-blue-900 hover:bg-blue-800">
            Salvar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
