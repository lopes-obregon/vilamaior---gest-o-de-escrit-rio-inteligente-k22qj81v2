import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import pb from '@/lib/pocketbase/client'

export type UserRole =
  | 'admin'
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
  isContador: boolean
  isAssistente: boolean
  isClient: boolean
  isStaff: boolean
  isViewer: boolean
  canWrite: boolean
  canEditFinancial: boolean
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
        .catch(() => {
          // Em caso de falha de rede/token expirado, limpa authStore
          pb.authStore.clear()
          setUser(null)
          setIsAuthenticated(false)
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
  const isContador = user?.role === 'contador'
  const isAssistente = user?.role === 'assistente'
  const isClient = user?.role === 'client'
  const isViewer = user?.role === 'viewer'

  // isStaff cobre membros da equipe operacional/técnica
  const isStaff =
    isAdmin || isContador || isAssistente || user?.role === 'staff' || user?.role === 'employee'

  // canWrite: clientes e viewers não podem escrever de forma geral
  const canWrite = !isViewer && !isClient && (isAdmin || isContador || isAssistente || isStaff)

  // canEditFinancial: assistente NÃO pode editar valores de contrato nem dados fiscais; contador e gestor podem
  const canEditFinancial = isAdmin || isContador

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isAdmin,
        isContador,
        isAssistente,
        isClient,
        isStaff,
        isViewer,
        canWrite,
        canEditFinancial,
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
