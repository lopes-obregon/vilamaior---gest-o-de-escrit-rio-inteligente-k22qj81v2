import { useState } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { Navigate } from 'react-router-dom'

export default function Login() {
  const { signIn, isAuthenticated } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  if (isAuthenticated) return <Navigate to="/" replace />

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    const { error } = await signIn(email, password)
    setLoading(false)
    if (error) toast.error('Credenciais inválidas. Verifique seu email e senha.')
    else toast.success('Bem-vindo!')
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="max-w-md w-full p-8 bg-white rounded-2xl shadow-elevation border border-slate-100 animate-fade-in-up">
        <div className="text-center mb-8">
          <div className="w-12 h-12 bg-blue-900 text-white rounded-xl mx-auto flex items-center justify-center text-xl font-bold mb-4 shadow-sm">
            M
          </div>
          <h1 className="text-2xl font-bold text-blue-900">Gestão Inteligente</h1>
          <p className="text-slate-500 mt-2 text-sm">Acesse sua conta para continuar</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="exemplo@email.com"
              className="focus-visible:ring-teal-600"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Senha</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="••••••••"
              className="focus-visible:ring-teal-600"
            />
          </div>
          <Button
            type="submit"
            className="w-full bg-blue-900 hover:bg-blue-800 text-white transition-transform active:scale-[0.98]"
            disabled={loading}
          >
            {loading ? 'Entrando...' : 'Entrar'}
          </Button>
        </form>
        <div className="mt-6 text-center text-xs text-slate-400">
          Uso exclusivo para clientes e equipe credenciada.
        </div>
      </div>
    </div>
  )
}
