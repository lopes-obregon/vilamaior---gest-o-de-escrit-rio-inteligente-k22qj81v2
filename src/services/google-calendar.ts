import pb from '@/lib/pocketbase/client'

export interface GoogleCalendarStatus {
  configured: boolean
  has_client_id: boolean
  has_client_secret: boolean
  using_env_credentials: boolean
  status: 'desconectado' | 'conectado' | 'expirado' | 'erro'
  connected_email: string
  calendar_id: string
  last_sync: string
  last_error: string
  auto_sync: boolean
  synced_appointments_count: number
  callback_url: string
  is_token_expired: boolean
}

export interface GoogleSyncLogItem {
  id: string
  direction: 'inbound' | 'outbound' | 'bidirectional'
  status: 'sucesso' | 'erro' | 'aviso'
  events_pushed?: number
  events_pulled?: number
  details?: string
  error_message?: string
  created: string
}

export const googleCalendarService = {
  getStatus: async (): Promise<GoogleCalendarStatus> => {
    return pb.send('/backend/v1/google-calendar/status', {
      method: 'GET',
    })
  },

  getAuthUrl: async (
    clientRedirect?: string,
  ): Promise<{ auth_url: string; redirect_uri: string }> => {
    const params = new URLSearchParams()
    if (clientRedirect) params.append('client_redirect', clientRedirect)
    const qs = params.toString() ? `?${params.toString()}` : ''
    return pb.send(`/backend/v1/google-calendar/auth-url${qs}`, {
      method: 'GET',
    })
  },

  saveCredentials: async (
    clientId: string,
    clientSecret: string,
  ): Promise<{ success: boolean; message: string }> => {
    return pb.send('/backend/v1/google-calendar/credentials', {
      method: 'POST',
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret }),
      headers: { 'Content-Type': 'application/json' },
    })
  },

  disconnect: async (): Promise<{ success: boolean; message: string }> => {
    return pb.send('/backend/v1/google-calendar/disconnect', {
      method: 'POST',
    })
  },

  syncNow: async (): Promise<{
    success: boolean
    events_pushed: number
    events_pulled: number
    last_sync: string
    errors: string[]
    message: string
  }> => {
    return pb.send('/backend/v1/google-calendar/sync', {
      method: 'POST',
    })
  },

  getSyncLogs: async (limit = 20): Promise<GoogleSyncLogItem[]> => {
    try {
      const res = await pb.collection('google_calendar_sync_logs').getList(1, limit, {
        sort: '-created',
      })
      return res.items as unknown as GoogleSyncLogItem[]
    } catch {
      return []
    }
  },
}
