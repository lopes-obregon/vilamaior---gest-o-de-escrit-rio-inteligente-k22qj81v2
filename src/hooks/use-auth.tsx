import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import pb from '@/lib/pocketbase/client'

export type UserRole =
  | 'admin'
  | 'desenvolvedor'
  | 'ovila_marketing'
  | 'ovila_operacional'
  | 'staff'
  | 'viewer'
  | 'employee'
  | 'client'
  | 'contador'
  | 'assistente'

export interface User {
  id: string
  email: string
  name: string
  role: UserRole
  avatar?: string
  tax_id?: string
  phone?: string
  contract_value?: number
}

interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isAdmin: boolean
  isProprietario: boolean
  isDesenvolvedor: boolean
  isMarketing: boolean
  isOperacional: boolean
  isContador: boolean
  isAssistente: boolean
  isClient: boolean
  isStaff: boolean
  isViewer: boolean
  canWrite: boolean
  canEditFinancial: boolean
  canViewFinancial: boolean
  canViewClients: boolean
  canViewIntegrations: boolean
  canDelete: boolean
  signUp: (email: string, password: string, name: string, role?: string) => Promise<any>
  signIn: (email: string, password: string) => Promise<any>
  signOut: () => void
  loading: boolean
}
const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(
    pb.authStore.isValid ? (pb.authStore.record as unknown as User) : null,
  )
  const [isAuthenticated, setIsAuthenticated] = useState(pb.authStore.isValid)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = pb.authStore.onChange((_token, record) => {
      setUser(pb.authStore.isValid ? (record as unknown as User) : null)
      setIsAuthenticated(pb.authStore.isValid)
    })

    if (pb.authStore.isValid) {
      pb.collection('users')
        .authRefresh()
        .catch((err) => {
          // Token EXPIRADO (400/401 do servidor): sessão realmente inválida —
          // limpa e volta ao login (comportamento correto).
          const status = (err as { status?: number; response?: unknown })?.status
          if (status === 400 || status === 401) {
            pb.authStore.clear()
            setUser(null)
            setIsAuthenticated(false)
            return
          }
          // FALHA DE REDE / servidor fora (status 0, timeout, offline): NÃO
          // desloga. O usuário logou com sucesso (200) há instantes — derrubá-lo
          // para /login com a impressão de "credenciais erradas" era o bug
          // relatado. Mantém a sessão local (o token continua válido para as
          // demais chamadas) e segue para a home.
          console.warn('[use-auth] authRefresh falhou por rede — sessão local preservada:', err)
        })
        .finally(() => setLoading(false))
    } else {
      if (pb.authStore.record) pb.authStore.clear()
      setUser(null)
      setIsAuthenticated(false)
      setLoading(false)
    }
    return () => {
      unsubscribe()
    }
  }, [])

  const signUp = async (email: string, pass: string, name: string, role: string = 'client') => {
    try {
      await pb
        .collection('users')
        .create({ email, password: pass, passwordConfirm: pass, name, role })
      await pb.collection('users').authWithPassword(email, pass)
      return { error: null }
    } catch (error) {
      return { error }
    }
  }

  const signIn = async (email: string, pass: string) => {
    try {
      await pb.collection('users').authWithPassword(email, pass)
      return { error: null }
    } catch (error) {
      return { error }
    }
  }

  const signOut = () => {
    pb.authStore.clear()
  }

  const isAdmin = user?.role === 'admin'
  const isProprietario = isAdmin
  const isDesenvolvedor = user?.role === 'desenvolvedor'
  const isMarketing = user?.role === 'ovila_marketing'
  const isOperacional = user?.role === 'ovila_operacional'
  const isContador = user?.role === 'contador'
  const isAssistente = user?.role === 'assistente'
  const isClient = user?.role === 'client'
  const isViewer = user?.role === 'viewer'

  // isStaff cobre membros da equipe operacional/técnica interna
  const isStaff =
    isAdmin ||
    isDesenvolvedor ||
    isContador ||
    isAssistente ||
    user?.role === 'staff' ||
    user?.role === 'employee'

  // canWrite: clientes, viewers e perfis restritos não têm escrita ampla
  const canWrite =
    !isViewer &&
    !isClient &&
    !isMarketing &&
    (isAdmin || isDesenvolvedor || isContador || isAssistente || isStaff || isOperacional)

  // canEditFinancial: assistente, dev, marketing e operacional NÃO podem editar dados financeiros
  const canEditFinancial = isAdmin || isContador

  // canViewFinancial:
  // - Desenvolvedor: NÃO vê valores de honorários nem documentos financeiros, salvo liberação
  // - Marketing e Operacional: NÃO acessam financeiro
  // - Apenas admin, contador, assistente e staff financeira
  const canViewFinancial = isAdmin || isContador || isAssistente || user?.role === 'staff'

  // canViewClients: Marketing NÃO acessa o módulo de clientes
  const canViewClients = !isMarketing && !isClient

  // canViewIntegrations: Apenas admin e desenvolvedor têm acesso técnico a configurações/módulos; marketing e operacional não
  const canViewIntegrations = isAdmin || isDesenvolvedor

  // canDelete: estritamente restrito ao Proprietário (admin)
  const canDelete = isProprietario

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isAdmin,
        isProprietario,
        isDesenvolvedor,
        isMarketing,
        isOperacional,
        isContador,
        isAssistente,
        isClient,
        isStaff,
        isViewer,
        canWrite,
        canEditFinancial,
        canViewFinancial,
        canViewClients,
        canViewIntegrations,
        canDelete,
        signUp,
        signIn,
        signOut,
        loading,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
