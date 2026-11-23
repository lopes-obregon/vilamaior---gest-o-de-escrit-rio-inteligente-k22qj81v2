import { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Plug,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Key,
  Globe,
  FileCheck,
  Send,
  Building,
  Info,
  ExternalLink,
  ShieldCheck,
  PlusCircle,
  Smartphone,
  Copy,
  Check,
  Bot,
  ArrowDownLeft,
  ArrowUpRight,
  Flame,
  Radio,
  Sliders,
  Save,
  Calendar,
  Unlink,
  Link2,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  TARGET_SERVICES,
  IntegrationServiceConfig,
  FiscalDocument,
  WhatsAppConfigData,
  WhatsAppMessageItem,
  getIntegrations,
  saveIntegration,
  testIntegrationConnection,
  getFiscalDocuments,
  createFiscalDocument,
} from '@/services/integrations'
import {
  googleCalendarService,
  type GoogleCalendarStatus,
  type GoogleSyncLogItem,
} from '@/services/google-calendar'
import { api } from '@/services/api'
import { getUsers } from '@/services/users'
import { formatBRDate, formatBRDateTime, formatBRTime } from '@/lib/date-utils'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import { ErrorBoundary } from '@/components/error-boundary'
import {
  asaasService,
  type AsaasConfig,
  type AsaasSyncSummary,
  type AsaasTestResult,
} from '@/services/asaas'
import { interService, type InterConfig, type InterTestResult } from '@/services/inter'
import {
  INTER_PRODUCTION_BASE_URL,
  INTER_SANDBOX_BASE_URL,
  resolveInterEndpointPath,
} from '@/services/inter-endpoints'
import type { InterCertificateFileReadResult } from '@/services/inter-certificates'
import { readInterCertificateFile } from '@/services/inter-certificates'

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
=======
  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
  const [integrations, setIntegrations] = useState<IntegrationServiceConfig[]>([])
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
}

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
=======
  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
}

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
=======
  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
=======
  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
  const [integrations, setIntegrations] = useState<IntegrationServiceConfig[]>([])
  const [fiscalDocs, setFiscalDocs] = useState<FiscalDocument[]>([])
  const [clients, setClients] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
=======
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
=======
  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
}

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
=======
  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
  const [integrations, setIntegrations] = useState<IntegrationServiceConfig[]>([])
  const [fiscalDocs, setFiscalDocs] = useState<FiscalDocument[]>([])
  const [clients, setClients] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // WhatsApp State
=======
export function Integracoes() {
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')

  const validTabs = ['asaas', 'inter', 'google', 'services', 'whatsapp', 'fiscal', 'webhook']
  const initialTab = tabParam && validTabs.includes(tabParam) ? tabParam : 'asaas'
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
  const [integrations, setIntegrations] = useState<IntegrationServiceConfig[]>([])
  const [fiscalDocs, setFiscalDocs] = useState<FiscalDocument[]>([])
  const [clients, setClients] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // WhatsApp State
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
=======
  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
  const [integrations, setIntegrations] = useState<IntegrationServiceConfig[]>([])
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
}

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
=======
  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
  const [integrations, setIntegrations] = useState<IntegrationServiceConfig[]>([])
  const [fiscalDocs, setFiscalDocs] = useState<FiscalDocument[]>([])
  const [clients, setClients] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
=======

  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
  const [integrations, setIntegrations] = useState<IntegrationServiceConfig[]>([])
  const [fiscalDocs, setFiscalDocs] = useState<FiscalDocument[]>([])
  const [clients, setClients] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
=======
  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
}

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
=======
  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
=======
  const { isAdmin } = useAuth()
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
    setActiveTab(val)
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (val: string) => {
=======
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])
=======
  }

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  */

  const handleTabChange = (val: string) => {
    setActiveTab(val)
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', val)
        return p
      },
      { replace: true },
    )
  }

  const { isAdmin } = useAuth()
  const [integrations, setIntegrations] = useState<IntegrationServiceConfig[]>([])
  const [fiscalDocs, setFiscalDocs] = useState<FiscalDocument[]>([])
  const [clients, setClients] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // WhatsApp State
  const [waConfig, setWaConfig] = useState<WhatsAppConfigData | null>(null)
  const [waForm, setWaForm] = useState<WhatsAppConfigData>({
    provider: 'none',
    phone_number_id: '',
    api_token: '',
    webhook_secret: '',
    sender_number: '',
    api_url: '',
    instance_name: '',
    default_greeting:
      'Olá! Agradecemos o contato com a Vilamaior Contabilidade. Sua solicitação foi recebida e nossa equipe já está verificando.',
    escalation_keywords: 'urgente, multa, prazo, fiscal, autuação, rescisão, dívida',
    auto_reply_enabled: true,
    auto_reply_recurrent_contacts: true,
    is_active: true,
  })
  const [waMessages, setWaMessages] = useState<WhatsAppMessageItem[]>([])
  const [waTesting, setWaTesting] = useState(false)
  const [waTestResult, setWaTestResult] = useState<{
    success: boolean
    message: string
    connected?: boolean
  } | null>(null)
  const [waSaving, setWaSaving] = useState(false)
  const [copiedWebhook, setCopiedWebhook] = useState(false)

  // Google Calendar State
  const [googleStatus, setGoogleStatus] = useState<GoogleCalendarStatus | null>(null)
  const [googleLogs, setGoogleLogs] = useState<GoogleSyncLogItem[]>([])
  const [googleLoading, setGoogleLoading] = useState(false)
  const [googleSyncing, setGoogleSyncing] = useState(false)
  const [googleDisconnecting, setGoogleDisconnecting] = useState(false)
  const [googleCredsForm, setGoogleCredsForm] = useState({ client_id: '', client_secret: '' })
  const [savingGoogleCreds, setSavingGoogleCreds] = useState(false)
  const [copiedGoogleCallback, setCopiedGoogleCallback] = useState(false)

  // Configuração de serviço selecionado
  const [editingService, setEditingService] = useState<any | null>(null)
  const [formData, setFormData] = useState({
    base_url: '',
    api_key: '',
    api_secret: '',
    certificate_filename: '',
    enabled: false,
  })
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null)
  const [saving, setSaving] = useState(false)

  // Emissão de Nota Fiscal Dialog
  const [openEmitDialog, setOpenEmitDialog] = useState(false)
  const [emitForm, setEmitForm] = useState({
    client_id: '',
    type: 'NFS-e' as 'NF-e' | 'NFS-e',
    number: '',
    value: '',
  })
  const [emitting, setEmitting] = useState(false)

  // Asaas (Pagamentos) State
  const [asaasConfig, setAsaasConfig] = useState<AsaasConfig | null>(null)
  const [asaasBaseUrl, setAsaasBaseUrl] = useState('')
  const [asaasApiKeyInput, setAsaasApiKeyInput] = useState('')
  const [asaasEnvironment, setAsaasEnvironment] = useState<'sandbox' | 'production'>('production')
  const [asaasLoading, setAsaasLoading] = useState(false)
  const [asaasSaving, setAsaasSaving] = useState(false)
  const [asaasTesting, setAsaasTesting] = useState(false)
  const [asaasTestResult, setAsaasTestResult] = useState<AsaasTestResult | null>(null)
  const [asaasSyncing, setAsaasSyncing] = useState(false)
  const [asaasSyncError, setAsaasSyncError] = useState<string | null>(null)
  const [asaasLastSyncResult, setAsaasLastSyncResult] = useState<AsaasSyncSummary | null>(null)
  const [asaasConfirmSyncOpen, setAsaasConfirmSyncOpen] = useState(false)

  // Banco Inter State
  const [interConfig, setInterConfig] = useState<InterConfig | null>(null)
  const [interBaseUrl, setInterBaseUrl] = useState('https://cdpj.partners.bancointer.com.br')
  const [interClientId, setInterClientId] = useState('')
  const [interClientSecretInput, setInterClientSecretInput] = useState('')
  const [interCertPemInput, setInterCertPemInput] = useState('')
  const [interKeyPemInput, setInterKeyPemInput] = useState('')
  const [interPixKeyInput, setInterPixKeyInput] = useState('')
  const [interAccountNumberInput, setInterAccountNumberInput] = useState('')
  const [interEnvironment, setInterEnvironment] = useState<'sandbox' | 'production'>('production')
  const [interEndpointPath, setInterEndpointPath] = useState(
    '/banking/v2/webhooks/{tipoWebhook}',
  )
  const [interHttpMethod, setInterHttpMethod] = useState<'PUT' | 'POST' | 'GET' | 'DELETE'>('PUT')
  const [interPfxPasswordInput, setInterPfxPasswordInput] = useState('')
  const [interDefaultProvider, setInterDefaultProvider] = useState<'asaas' | 'inter'>('asaas')
  const [interLoading, setInterLoading] = useState(false)
  const [interSaving, setInterSaving] = useState(false)
  const [interTesting, setInterTesting] = useState(false)
  const [interTestResult, setInterTestResult] = useState<InterTestResult | null>(null)

  const loadAsaasData = useCallback(async () => {
    try {
      setAsaasLoading(true)
      const cfg = await asaasService.getConfig()
      setAsaasConfig(cfg)
      setAsaasBaseUrl(cfg.base_url || '')
      setAsaasEnvironment((cfg.environment as any) || 'production')
      setAsaasLastSyncResult(cfg.last_sync_result || null)
    } catch (err: any) {
      console.warn('Não foi possível carregar configurações Asaas:', err?.message)
    } finally {
      setAsaasLoading(false)
    }
  }, [])

  const loadInterData = useCallback(async () => {
    try {
      setInterLoading(true)
      const cfg = await interService.getConfig()
      setInterConfig(cfg)
      setInterBaseUrl(cfg.base_url || INTER_PRODUCTION_BASE_URL)
      setInterClientId(cfg.client_id || '')
      setInterPixKeyInput(cfg.pix_key || '')
      setInterAccountNumberInput(cfg.account_number || '')
      setInterEnvironment((cfg.environment as any) || 'production')
      setInterDefaultProvider((cfg.default_payment_provider as any) || 'asaas')
    } catch (err: any) {
      console.warn('Não foi possível carregar configurações Banco Inter:', err?.message)
    } finally {
      setInterLoading(false)
    }
  }, [])

  // R1: trocar o Ambiente auto-preenche a URL base com o endereço oficial
  // (Produção ou Sandbox). O campo continua 100% editável à mão — este
  // preenchimento só roda NO MOMENTO da troca do select, nunca sobrescreve
  // uma edição em andamento (não é efeito colateral, é ação explícita).
  const handleInterEnvironmentChange = (val: 'sandbox' | 'production') => {
    setInterEnvironment(val)
    // Preserva um path editado pelo usuário além do domínio (ex.:
    // https://cdpj.../banking/v2/webhooks/boleto → troca só o domínio).
    let editedPath = ''
    try {
      const parsed = new URL(interBaseUrl)
      if (parsed.pathname && parsed.pathname !== '/') editedPath = parsed.pathname
    } catch (_) {
      // Sem protocolo: trata tudo após a primeira '/' como path.
      const slash = interBaseUrl.indexOf('/')
      if (slash > -1) editedPath = interBaseUrl.slice(slash)
    }
    const base = val === 'sandbox' ? INTER_SANDBOX_BASE_URL : INTER_PRODUCTION_BASE_URL
    setInterBaseUrl(editedPath ? `${base}${editedPath}` : base)
  }
  /*
=======

  */

  // R2: leitura de arquivo de certificado/chave anexado, gravando no MESMO
  // campo de texto PEM já persistido no backend (cert_pem / key_pem).
  const handleInterCertificateFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
    target: 'cert' | 'key',
  ) => {
    const file = event.target.files && event.target.files[0]
    // Permite reanexar o MESMO arquivo depois (limpa o value do input).
    event.target.value = ''
    if (!file) return
    try {
      const result: InterCertificateFileReadResult = await readInterCertificateFile(file)
      if (target === 'cert') {
        setInterCertPemInput(result.content)
      } else {
        setInterKeyPemInput(result.content)
      }
      toast.success(
        `Arquivo "${result.fileName}" carregado. Clique em "Salvar Configuração Banco Inter" para gravar.`,
      )
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível ler o arquivo de certificado.')
    }
  }

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const results = await Promise.allSettled([
        getIntegrations().catch(() => []),
        getFiscalDocuments().catch(() => []),
        getUsers({ role: 'client' }).catch(() => []),
        api.getWhatsAppConfig().catch(() => []),
        api.getAllWhatsAppMessages(50).catch(() => ({ items: [] })),
        googleCalendarService.getStatus().catch(() => null),
        googleCalendarService.getSyncLogs(15).catch(() => []),
      ])

      const savedIntegrations =
        results[0].status === 'fulfilled' && Array.isArray(results[0].value) ? results[0].value : []
      const docs =
        results[1].status === 'fulfilled' && Array.isArray(results[1].value) ? results[1].value : []
      const users =
        results[2].status === 'fulfilled' && Array.isArray(results[2].value) ? results[2].value : []
      const waConfigs =
        results[3].status === 'fulfilled' && Array.isArray(results[3].value) ? results[3].value : []
      const waMsgs =
        results[4].status === 'fulfilled' && results[4].value ? results[4].value : { items: [] }
      const gStatus = results[5].status === 'fulfilled' ? results[5].value : null
      const gLogs =
        results[6].status === 'fulfilled' && Array.isArray(results[6].value) ? results[6].value : []

      setIntegrations(savedIntegrations)
      setFiscalDocs(docs)
      setClients(users)
      setGoogleStatus(gStatus)
      setGoogleLogs(gLogs)

      if (waConfigs && waConfigs.length > 0) {
        const c = waConfigs[0] as any
        setWaConfig(c)
        setWaForm({
          id: c.id,
          provider: (c.provider as any) || 'none',
          phone_number_id: c.phone_number_id || '',
          api_token: c.api_token || '',
          webhook_secret: c.webhook_secret || '',
          sender_number: c.sender_number || '',
          api_url: c.api_url || '',
          instance_name: c.instance_name || '',
          default_greeting:
            c.default_greeting ||
            'Olá! Agradecemos o contato com a Vilamaior Contabilidade. Sua solicitação foi recebida e nossa equipe já está verificando.',
          escalation_keywords:
            c.escalation_keywords || 'urgente, multa, prazo, fiscal, autuação, rescisão, dívida',
          auto_reply_enabled: c.auto_reply_enabled ?? true,
          auto_reply_recurrent_contacts: c.auto_reply_recurrent_contacts ?? true,
          is_active: c.is_active ?? true,
        })
      }
      setWaMessages((waMsgs?.items as any) || [])
    } catch (err) {
      console.error('Erro ao carregar dados de integrações:', err)
      toast.error('Erro ao carregar dados de integrações.')
    } finally {
      setLoading(false)
    }
  }, [])

  useRealtime(
    'whatsapp_messages',
    () => {
      api
        .getAllWhatsAppMessages(50)
        .then((res) => {
          setWaMessages((res?.items as any) || [])
        })
        .catch(() => {})
    },
    isAdmin,
  )

  useEffect(() => {
    loadData()
    loadAsaasData()
    loadInterData()
  }, [loadData, loadAsaasData, loadInterData])

  const loadGoogleStatus = useCallback(async () => {
    try {
      setGoogleLoading(true)
      const [st, logs] = await Promise.all([
        googleCalendarService.getStatus(),
        googleCalendarService.getSyncLogs(15),
      ])
      setGoogleStatus(st)
      setGoogleLogs(logs)
    } catch {
      // Ignorar erros transitórios
    } finally {
      setGoogleLoading(false)
    }
  }, [])

  const handleConnectGoogle = async () => {
    try {
      setGoogleLoading(true)
      const res = await googleCalendarService.getAuthUrl('/integracoes')
      if (res.auth_url) {
        window.location.href = res.auth_url
      }
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao gerar URL de autorização do Google')
    } finally {
      setGoogleLoading(false)
    }
  }

  const handleDisconnectGoogle = async () => {
    if (
      !confirm(
        'Deseja realmente desconectar a conta do Google Calendar? A agenda interna continuará funcionando.',
      )
    ) {
      return
    }
    try {
      setGoogleDisconnecting(true)
      await googleCalendarService.disconnect()
      toast.success('Google Calendar desconectado com sucesso.')
      loadGoogleStatus()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao desconectar Google Calendar')
    } finally {
      setGoogleDisconnecting(false)
    }
  }

  const handleSyncGoogleNow = async () => {
    try {
      setGoogleSyncing(true)
      const res = await googleCalendarService.syncNow()
      toast.success(res.message)
      loadGoogleStatus()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao sincronizar com Google Calendar')
    } finally {
      setGoogleSyncing(false)
    }
  }

  const handleSaveGoogleCreds = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!googleCredsForm.client_id || !googleCredsForm.client_secret) {
      toast.warning('Preencha o Client ID e Client Secret do Google.')
      return
    }
    try {
      setSavingGoogleCreds(true)
      await googleCalendarService.saveCredentials(
        googleCredsForm.client_id,
        googleCredsForm.client_secret,
      )
      toast.success('Credenciais salvas com sucesso! Agora clique em "Conectar com Google".')
      setGoogleCredsForm({ client_id: '', client_secret: '' })
      loadGoogleStatus()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar credenciais do Google')
    } finally {
      setSavingGoogleCreds(false)
    }
  }

  const copyGoogleCallback = (url: string) => {
    navigator.clipboard.writeText(url)
    setCopiedGoogleCallback(true)
    toast.success('URI de Redirecionamento copiada!')
    setTimeout(() => setCopiedGoogleCallback(false), 2500)
  }

  const openConfigModal = (serviceDef: any) => {
    const existing = integrations.find((i) => i.service === serviceDef.service)
    setEditingService({ ...serviceDef, existingId: existing?.id })
    setFormData({
      base_url: existing?.base_url || serviceDef.suggestedUrl,
      api_key: existing?.api_key || '',
      api_secret: existing?.api_secret || '',
      certificate_filename: existing?.certificate_filename || '',
      enabled: existing?.enabled ?? false,
    })
    setTestResult(null)
  }

  const handleTestConnection = async () => {
    if (!formData.base_url) {
      toast.warning('Preencha a Base URL antes de testar a conexão.')
      return
    }
    setTesting(true)
    setTestResult(null)
    try {
      const res = await testIntegrationConnection(formData.base_url, formData.api_key)
      setTestResult(res)
      if (res.success) {
        toast.success('Comunicação com o endpoint testada com sucesso!')
      } else {
        toast.error('O serviço externo não respondeu ou recusou a requisição.')
      }
    } catch {
      setTestResult({
        success: false,
        message: 'Erro desconhecido ao tentar conectar ao servidor.',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleSaveConfig = async () => {
    if (!editingService) return
    setSaving(true)
    try {
      const isConnected = testResult?.success || formData.enabled
      await saveIntegration({
        id: editingService.existingId,
        service: editingService.service,
        base_url: formData.base_url,
        api_key: formData.api_key,
        api_secret: formData.api_secret,
        certificate_filename: formData.certificate_filename,
        enabled: formData.enabled,
        status: isConnected ? 'conectado' : 'desconectado',
        last_sync: isConnected ? new Date().toISOString() : '',
      })
      toast.success(`Configurações de ${editingService.name} salvas com sucesso!`)
      setEditingService(null)
      loadData()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar configuração da integração.')
    } finally {
      setSaving(false)
    }
  }

  const handleEmitInvoice = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!emitForm.client_id) {
      toast.warning('Selecione o cliente tomador da nota.')
      return
    }
    const val = Number(emitForm.value)
    if (isNaN(val) || val <= 0) {
      toast.warning('Informe um valor válido maior que zero.')
      return
    }

    setEmitting(true)
    try {
      await createFiscalDocument({
        client_id: emitForm.client_id,
        type: emitForm.type,
        number: emitForm.number || `RPS-${Date.now().toString().slice(-6)}`,
        value: val,
      })
      toast.success(
        'Registro de emissão criado em status "Pendente de Envio". Para transmissão direta à SEFAZ/Prefeitura, certifique-se de configurar a API e certificado na aba Serviços.',
      )
      setOpenEmitDialog(false)
      setEmitForm({ client_id: '', type: 'NFS-e', number: '', value: '' })
      loadData()
    } catch (err: any) {
      toast.error(err?.message || 'Falha ao registrar emissão.')
    } finally {
      setEmitting(false)
    }
  }

  const webhookUrl = `${import.meta.env.VITE_POCKETBASE_URL || ''}/backend/v1/whatsapp/webhook`

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopiedWebhook(true)
    toast.success('URL do webhook copiada para a área de transferência!')
    setTimeout(() => setCopiedWebhook(false), 2500)
  }

  const handleTestWhatsApp = async () => {
    setWaTesting(true)
    setWaTestResult(null)
    try {
      const res = await api.testWhatsAppConnection({
        provider: waForm.provider,
        phone_number_id: waForm.phone_number_id,
        api_token: waForm.api_token,
        api_url: waForm.api_url,
        instance_name: waForm.instance_name,
      })
      setWaTestResult(res)
      if (res.success) {
        toast.success(res.message)
      } else {
        toast.warning(res.message)
      }
    } catch (err: any) {
      setWaTestResult({
        success: false,
        message: err?.message || 'Erro ao testar comunicação com o WhatsApp.',
      })
      toast.error('Falha no teste de conexão')
    } finally {
      setWaTesting(false)
    }
  }

  const handleSaveWhatsAppConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    setWaSaving(true)
    try {
      const payload = {
        provider: waForm.provider,
        phone_number_id: waForm.phone_number_id,
        api_token: waForm.api_token,
        webhook_secret: waForm.webhook_secret,
        sender_number: waForm.sender_number,
        api_url: waForm.api_url,
        instance_name: waForm.instance_name,
        default_greeting: waForm.default_greeting,
        escalation_keywords: waForm.escalation_keywords,
        auto_reply_enabled: waForm.auto_reply_enabled ?? true,
        // Ao ligar o auto_reply_enabled, garante auto_reply_recurrent_contacts = true
        auto_reply_recurrent_contacts:
          waForm.auto_reply_enabled !== false
            ? true
            : (waConfig?.auto_reply_recurrent_contacts ??
              waForm.auto_reply_recurrent_contacts ??
              true),
        is_active: waForm.is_active,
      }

      if (waConfig?.id) {
        await api.updateWhatsAppConfig(waConfig.id, payload)
      } else {
        await api.createWhatsAppConfig(payload)
      }

      toast.success('Configurações de integração do WhatsApp salvas!')
      loadData()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar configuração do WhatsApp')
    } finally {
      setWaSaving(false)
    }
  }

  // Handlers Asaas
  const handleSaveAsaasConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!asaasBaseUrl.trim()) {
      toast.warning('Informe a URL base da API do Asaas.')
      return
    }
    setAsaasSaving(true)
    try {
      const payload: {
        base_url?: string
        environment?: string
        api_key?: string
      } = {
        base_url: asaasBaseUrl.trim(),
        environment: asaasEnvironment,
      }
      if (asaasApiKeyInput.trim()) {
        payload.api_key = asaasApiKeyInput.trim()
      }
      const updated = await asaasService.saveConfig(payload)
      setAsaasConfig({
        base_url: updated.base_url,
        masked_api_key: updated.masked_api_key,
        has_api_key: updated.has_api_key,
        environment: updated.environment,
        configured: updated.configured,
        last_sync: asaasConfig?.last_sync || '',
        last_sync_result: asaasConfig?.last_sync_result || null,
      })
      setAsaasBaseUrl(updated.base_url || '')
      setAsaasEnvironment((updated.environment as any) || 'production')
      setAsaasApiKeyInput('')
      toast.success('Configurações do Asaas salvas com sucesso!')
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar configuração do Asaas.')
    } finally {
      setAsaasSaving(false)
    }
  }

  const handleTestAsaasConnection = async () => {
    setAsaasTesting(true)
    setAsaasTestResult(null)
    try {
      const res = await asaasService.testConnection()
      setAsaasTestResult(res)
      if (res.success) {
        toast.success(res.message || 'Conexão com Asaas realizada com sucesso!')
      } else if (res.status_code === 401) {
        toast.error('Chave de API inválida ou não autorizada no Asaas (401).')
      } else if (res.status_code === 403) {
        toast.error('Acesso negado no Asaas (403). Verifique as permissões da chave.')
      } else {
        toast.error(res.message || 'Falha ao testar conexão com o Asaas.')
      }
    } catch (err: any) {
      const msg = err?.message || 'Falha de rede ao conectar ao servidor do Asaas.'
      setAsaasTestResult({
        success: false,
        message: msg,
      })
      toast.error(msg)
    } finally {
      setAsaasTesting(false)
    }
  }

  const handleSyncAsaasCustomers = async () => {
    setAsaasSyncing(true)
    setAsaasSyncError(null)
    try {
      const res = await asaasService.syncCustomers()
      const summary = res.result
      if (summary) {
        setAsaasLastSyncResult(summary)
        setAsaasConfig((prev) =>
          prev
            ? {
                ...prev,
                last_sync: summary.timestamp,
                last_sync_result: summary,
              }
            : null,
        )
        toast.success(
          `Sincronização concluída! Criados: ${summary.created ?? 0}, Atualizados: ${summary.updated ?? 0}, Ignorados: ${summary.ignored ?? 0}, Erros: ${summary.errors ?? 0}`,
        )
      } else {
        toast.success(res.message || 'Sincronização de clientes finalizada!')
      }
      loadAsaasData()
      loadData()
    } catch (err: any) {
      const errorMsg =
        err?.message || 'Erro ao sincronizar clientes com o Asaas. Verifique os dados de conexão.'
      setAsaasSyncError(errorMsg)
      toast.error(errorMsg)
    } finally {
      setAsaasSyncing(false)
      setAsaasConfirmSyncOpen(false)
    }
  }

  const hasAsaasConfigured = Boolean(asaasConfig?.has_api_key && asaasConfig?.base_url)
  const hasInterConfigured = Boolean(
    interConfig?.configured ||
    (interConfig?.client_id &&
      interConfig?.has_client_secret &&
      interConfig?.has_cert &&
      interConfig?.has_key),
  )

  const handleSaveInterConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!interBaseUrl.trim()) {
      toast.warning('Informe a URL base da API do Banco Inter.')
      return
    }
    if (!interClientId.trim()) {
      toast.warning('Informe o Client ID do Banco Inter.')
      return
    }
    setInterSaving(true)
    try {
      const payload: {
        base_url?: string
        client_id?: string
        environment?: string
        client_secret?: string
        cert_pem?: string
        key_pem?: string
        pix_key?: string
        account_number?: string
        endpoint_path?: string
        endpoint_method?: string
        pfx_password?: string
        default_payment_provider?: 'asaas' | 'inter'
      } = {
        base_url: interBaseUrl.trim(),
        client_id: interClientId.trim(),
        environment: interEnvironment,
        pix_key: interPixKeyInput.trim(),
        account_number: interAccountNumberInput.trim(),
        default_payment_provider: interDefaultProvider,
      }
      if (interClientSecretInput.trim()) {
        payload.client_secret = interClientSecretInput.trim()
      }
      if (interCertPemInput.trim()) {
        payload.cert_pem = interCertPemInput.trim()
      }
      if (interKeyPemInput.trim()) {
        payload.key_pem = interKeyPemInput.trim()
      }
      // R1: path de endpoint separado da URL base (placeholders como
      // {tipoWebhook} preservados para o usuário preencher/editar).
      const resolvedPath = resolveInterEndpointPath(interEndpointPath)
      if (resolvedPath) {
        payload.endpoint_path = resolvedPath
        payload.endpoint_method = interHttpMethod
      }
      // R2: senha do arquivo .pfx/.p12 (registro para import futuro; a JSVM
      // do PocketBase ainda não importa PFX/P12 — ver aviso na tela).
      if (interPfxPasswordInput.trim()) {
        payload.pfx_password = interPfxPasswordInput.trim()
      }

      const updated = await interService.saveConfig(payload)
      setInterConfig({
        base_url: updated.base_url,
        client_id: updated.client_id,
        masked_client_secret: updated.masked_client_secret,
        has_client_secret: updated.has_client_secret,
        has_cert: updated.has_cert,
        has_key: updated.has_key,
        pix_key: updated.pix_key,
        account_number: updated.account_number,
        environment: updated.environment,
        configured: updated.configured,
        last_sync: interConfig?.last_sync || '',
        default_payment_provider: updated.default_payment_provider,
        is_asaas_configured: hasAsaasConfigured,
        is_inter_configured: updated.configured,
      })
      setInterClientSecretInput('')
      setInterCertPemInput('')
      setInterKeyPemInput('')
      toast.success('Configurações do Banco Inter salvas com sucesso!')
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar configuração do Banco Inter.')
    } finally {
      setInterSaving(false)
    }
  }

  const handleTestInterConnection = async () => {
    setInterTesting(true)
    setInterTestResult(null)
    try {
      const res = await interService.testConnection()
      setInterTestResult(res)
      if (res.success) {
        toast.success(res.message || 'Conexão com Banco Inter autenticada com sucesso!')
      } else if (res.status_code === 401) {
        toast.error('Client ID ou Client Secret inválido no Banco Inter (401).')
      } else if (res.status_code === 403) {
        toast.error('Acesso negado no Banco Inter (403). Verifique os escopos da aplicação.')
      } else {
        toast.error(res.message || 'Falha ao testar conexão com o Banco Inter.')
      }
    } catch (err: any) {
      const msg = err?.message || 'Falha de rede ao conectar ao Banco Inter.'
      setInterTestResult({
        success: false,
        message: msg,
      })
      toast.error(msg)
    } finally {
      setInterTesting(false)
    }
  }

  const handleSetPreferredProvider = async (provider: 'asaas' | 'inter') => {
    if (provider === 'asaas' && !hasAsaasConfigured) {
      toast.error('Configure e salve as credenciais do Asaas antes de defini-lo como preferido.')
      return
    }
    if (provider === 'inter' && !hasInterConfigured) {
      toast.error(
        'Configure e salve as credenciais do Banco Inter antes de defini-lo como preferido.',
      )
      return
    }
    try {
      await interService.saveConfig({ default_payment_provider: provider })
      setInterDefaultProvider(provider)
      toast.success(
        `Provedor de pagamento preferido definido para: ${provider === 'inter' ? 'Banco Inter' : 'Asaas'}`,
      )
      loadInterData()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao alterar provedor preferido.')
    }
  }

  if (!isAdmin) {
    return (
      <div className="p-8 max-w-4xl mx-auto text-center">
        <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
        <h2 className="text-xl font-bold text-slate-800">Acesso Restrito ao Gestor</h2>
        <p className="text-slate-500 text-sm mt-1">
          Apenas administradores e gestores do escritório têm acesso às configurações de integrações
          externas e webhooks fiscais.
        </p>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header com ErrorBoundary */}
      <ErrorBoundary
        inline
        fallbackTitle="Erro no cabeçalho de integrações"
        fallbackMessage="Ocorreu uma falha ao renderizar os controles do cabeçalho."
        onReset={loadData}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-blue-900 text-white rounded-lg">
                <Plug className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Integrações & Conexões Fiscais
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Conectores de pagamentos (Asaas e Banco Inter), Google Calendar, WhatsApp e
                  Serviços Fiscais.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                loadData()
                loadAsaasData()
                loadInterData()
              }}
              disabled={loading || asaasLoading || interLoading}
              className="text-xs"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 mr-1.5 ${loading || asaasLoading || interLoading ? 'animate-spin' : ''}`}
              />
              Atualizar Status
            </Button>
            <Button
              onClick={() => setOpenEmitDialog(true)}
              size="sm"
              className="bg-blue-900 hover:bg-blue-950 text-white text-xs gap-1.5 shadow-xs"
            >
              <Send className="w-3.5 h-3.5" />
              Emitir Nota Fiscal
            </Button>
          </div>
        </div>
      </ErrorBoundary>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <ErrorBoundary
          inline
          fallbackTitle="Erro na barra de abas"
          fallbackMessage="Não foi possível renderizar a lista de abas."
          onReset={loadData}
        >
          <TabsList className="bg-slate-100 p-1 border border-slate-200 flex flex-wrap h-auto gap-1">
            <TabsTrigger value="asaas" className="text-xs font-semibold gap-1.5">
              <Building className="w-3.5 h-3.5 text-emerald-600" />
              Asaas (Pagamentos)
              <Badge
                variant="outline"
                className={`text-[10px] ml-1 ${
                  hasAsaasConfigured
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {hasAsaasConfigured ? 'Configurado' : 'Pendente'}
              </Badge>
              {interDefaultProvider === 'asaas' && hasAsaasConfigured && (
                <Badge className="bg-emerald-600 text-white text-[9px] px-1 py-0 h-4">
                  Preferido
                </Badge>
              )}
            </TabsTrigger>

            <TabsTrigger value="inter" className="text-xs font-semibold gap-1.5">
              <Building className="w-3.5 h-3.5 text-orange-600" />
              Banco Inter (Boleto/Pix)
              <Badge
                variant="outline"
                className={`text-[10px] ml-1 ${
                  hasInterConfigured
                    ? 'bg-orange-50 border-orange-200 text-orange-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {hasInterConfigured ? 'Configurado' : 'Pendente'}
              </Badge>
              {interDefaultProvider === 'inter' && hasInterConfigured && (
                <Badge className="bg-orange-600 text-white text-[9px] px-1 py-0 h-4">
                  Preferido
                </Badge>
              )}
            </TabsTrigger>

            <TabsTrigger value="google" className="text-xs font-semibold gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              Google Calendar
              <Badge
                variant="outline"
                className={`text-[10px] ml-1 ${
                  (googleStatus?.status || '') === 'conectado'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : (googleStatus?.status || '') === 'expirado'
                      ? 'bg-amber-50 border-amber-200 text-amber-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {(googleStatus?.status || '') === 'conectado'
                  ? 'Conectado'
                  : (googleStatus?.status || '') === 'expirado'
                    ? 'Reconectar'
                    : googleStatus?.configured
                      ? 'Pronto p/ conectar'
                      : 'Não configurado'}
              </Badge>
            </TabsTrigger>

            <TabsTrigger value="services" className="text-xs font-semibold gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              Serviços Fiscais (6)
            </TabsTrigger>

            <TabsTrigger value="whatsapp" className="text-xs font-semibold gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-green-600" />
              WhatsApp & Ô Vila!
              <Badge
                variant="outline"
                className="text-[10px] ml-1 bg-green-50 border-green-200 text-green-700"
              >
                {(waForm?.provider || 'none') === 'none'
                  ? 'Estrutura Pronta'
                  : waForm?.provider || 'Estrutura Pronta'}
              </Badge>
            </TabsTrigger>

            <TabsTrigger value="fiscal" className="text-xs font-semibold gap-1.5">
              <FileCheck className="w-3.5 h-3.5" />
              Documentos Fiscais ({fiscalDocs?.length || 0})
            </TabsTrigger>

            <TabsTrigger value="webhook" className="text-xs font-semibold gap-1.5">
              <Plug className="w-3.5 h-3.5" />
              Webhook Fiscal
            </TabsTrigger>
          </TabsList>
        </ErrorBoundary>

        {/* TAB ASAAS PAGAMENTOS */}
        <TabsContent value="asaas" className="space-y-6">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba Asaas (Pagamentos)"
            fallbackMessage="Ocorreu uma falha ao renderizar as configurações do Asaas. Você pode tentar recarregar esta aba ou verificar os dados de conexão."
            onReset={loadAsaasData}
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Colunas 1 e 2: Formulário e Ações */}
              <div className="lg:col-span-2 space-y-6">
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={
                              hasAsaasConfigured
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-bold'
                                : 'bg-slate-100 text-slate-700 border-slate-200 text-[10px] font-bold'
                            }
                          >
                            {hasAsaasConfigured
                              ? '● Chave de Acesso Configurada'
                              : '○ Configuração Pendente'}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] font-bold uppercase"
                          >
                            {asaasEnvironment === 'sandbox'
                              ? 'Ambiente Sandbox'
                              : 'Ambiente Produção'}
                          </Badge>
                        </div>
                        <CardTitle className="text-lg font-bold text-slate-900 mt-1">
                          Integração com Asaas (Cobranças & Pagamentos)
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                          Sincronização cadastral de clientes do escritório com o Asaas via
                          CPF/CNPJ.
                        </CardDescription>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleTestAsaasConnection}
                          disabled={asaasTesting || asaasLoading}
                          className="text-xs font-semibold"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 mr-1.5 ${asaasTesting ? 'animate-spin' : ''}`}
                          />
                          {asaasTesting ? 'Testando...' : 'Testar Conexão'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setAsaasConfirmSyncOpen(true)}
                          disabled={asaasSyncing || !hasAsaasConfigured}
                          className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 mr-1.5 ${asaasSyncing ? 'animate-spin' : ''}`}
                          />
                          {asaasSyncing ? 'Sincronizando...' : 'Sincronizar Clientes Agora'}
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-5 space-y-5 text-xs">
                    {/* Alerta de erro recente na Sincronização */}
                    {asaasSyncError && (
                      <div className="p-3.5 rounded-lg border border-rose-300 bg-rose-50 text-rose-900 text-xs flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5">
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            <p className="font-semibold text-rose-950">
                              Não foi possível sincronizar os clientes
                            </p>
                            <p className="text-[11px] text-rose-800 leading-relaxed">
                              {asaasSyncError}
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setAsaasSyncError(null)}
                          className="h-6 px-1.5 text-rose-700 hover:bg-rose-100 hover:text-rose-900 text-[10px]"
                        >
                          Fechar
                        </Button>
                      </div>
                    )}

                    {/* Feedback do Teste de Conexão */}
                    {asaasTestResult && (
                      <div
                        className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
                          asaasTestResult.success
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : asaasTestResult.status_code === 401
                              ? 'bg-rose-50 border-rose-300 text-rose-900'
                              : asaasTestResult.status_code === 403
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-rose-50 border-rose-200 text-rose-900'
                        }`}
                      >
                        {asaasTestResult.success ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-0.5">
                          <p className="font-semibold">
                            {asaasTestResult.success
                              ? 'Conexão Estabelecida com Sucesso!'
                              : asaasTestResult.status_code === 401
                                ? 'Chave de API Inválida ou Não Autorizada (HTTP 401)'
                                : asaasTestResult.status_code === 403
                                  ? 'Acesso Negado (HTTP 403)'
                                  : 'Falha na Comunicação com o Servidor Asaas'}
                          </p>
                          <p className="text-[11px] leading-relaxed">{asaasTestResult.message}</p>
                        </div>
                      </div>
                    )}

                    {/* Formulário de Configuração */}
                    <form onSubmit={handleSaveAsaasConfig} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                            <span>URL Base da API do Asaas</span>
                            <span className="text-[10px] text-slate-400 font-normal">
                              Defina conforme sua conta (Sandbox ou Produção)
                            </span>
                          </Label>
                          <Input
                            value={asaasBaseUrl}
                            onChange={(e) => setAsaasBaseUrl(e.target.value)}
                            placeholder="https://api.asaas.com"
                            className="font-mono text-xs"
                            required
                          />
                          <p className="text-[10px] text-slate-400">
                            Exemplos: <code>https://api.asaas.com</code> (Produção) ou{' '}
                            <code>https://api-sandbox.asaas.com</code> (Ambiente de Testes).
                          </p>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">
                            Ambiente da Chave
                          </Label>
                          <Select
                            value={asaasEnvironment || 'production'}
                            onValueChange={(val: any) => setAsaasEnvironment(val)}
                          >
                            <SelectTrigger className="bg-white text-xs">
                              <SelectValue placeholder="Selecione o ambiente..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="production">Produção (Oficial)</SelectItem>
                              <SelectItem value="sandbox">Sandbox (Testes)</SelectItem>
                            </SelectContent>
                          </Select>
                          <p className="text-[10px] text-slate-400">
                            Seletor informativo para auditoria e controle visual.
                          </p>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                            <span>Chave de API (access_token)</span>
                            {asaasConfig?.has_api_key && (
                              <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                Atual: {asaasConfig?.masked_api_key}
                              </span>
                            )}
                          </Label>
                          <Input
                            type="password"
                            value={asaasApiKeyInput}
                            onChange={(e) => setAsaasApiKeyInput(e.target.value)}
                            placeholder={
                              asaasConfig?.has_api_key
                                ? '●●●●●●●●●● (Digite uma nova chave para alterar)'
                                : '$aact_YTU5YTE0M2M2N2I4MTQ...'
                            }
                            className="font-mono text-xs"
                          />
                          <p className="text-[10px] text-slate-400">
                            Chave gerada no painel Asaas em Configurações da Conta &gt; Integrações.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        <div className="text-[11px] text-slate-500">
                          {asaasConfig?.last_sync ? (
                            <span>
                              Última sincronização:{' '}
                              <strong>
                                {formatBRDateTime(asaasConfig?.last_sync, { fallback: 'Pendente' })}
                              </strong>
                            </span>
                          ) : (
                            <span>Nenhuma sincronização de clientes realizada ainda.</span>
                          )}
                        </div>

                        <Button
                          type="submit"
                          disabled={asaasSaving}
                          className="bg-blue-900 hover:bg-blue-950 text-white text-xs gap-1.5"
                        >
                          {asaasSaving ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          {asaasSaving ? 'Salvando...' : 'Salvar Configuração Asaas'}
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>

                {/* Card-Resumo do Resultado da Última Sincronização */}
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                          <FileCheck className="w-4 h-4 text-blue-700" />
                          Resultado da Última Sincronização de Clientes
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                          Métricas e relatório de auditoria do último processamento em lote.
                        </CardDescription>
                      </div>
                      {asaasLastSyncResult?.timestamp && (
                        <Badge variant="outline" className="text-[10px] font-mono">
                          {formatBRDateTime(asaasLastSyncResult?.timestamp, { fallback: '-' })}
                        </Badge>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="pt-4 space-y-4 text-xs">
                    {asaasLastSyncResult ? (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg text-center">
                            <span className="text-[11px] text-emerald-800 font-semibold block">
                              Criados no Asaas
                            </span>
                            <span className="text-xl font-bold text-emerald-950 font-mono">
                              {asaasLastSyncResult.created ?? 0}
                            </span>
                          </div>
                          <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg text-center">
                            <span className="text-[11px] text-blue-800 font-semibold block">
                              Atualizados / Vinculados
                            </span>
                            <span className="text-xl font-bold text-blue-950 font-mono">
                              {asaasLastSyncResult.updated ?? 0}
                            </span>
                          </div>
                          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-center">
                            <span className="text-[11px] text-amber-800 font-semibold block">
                              Ignorados (sem CPF/CNPJ)
                            </span>
                            <span className="text-xl font-bold text-amber-950 font-mono">
                              {asaasLastSyncResult.ignored ?? 0}
                            </span>
                          </div>
                          <div className="p-3 bg-rose-50/70 border border-rose-200 rounded-lg text-center">
                            <span className="text-[11px] text-rose-800 font-semibold block">
                              Erros
                            </span>
                            <span className="text-xl font-bold text-rose-950 font-mono">
                              {asaasLastSyncResult.errors ?? 0}
                            </span>
                          </div>
                        </div>

                        {/* Listagem de Detalhes de Erro e Atenção com description da documentação */}
                        {Array.isArray(asaasLastSyncResult.details) &&
                          (asaasLastSyncResult.details || []).filter(
                            (d) => d && (d.status === 'error' || d.error || d.reason),
                          ).length > 0 && (
                            <div className="space-y-2 pt-2 border-t border-slate-100">
                              <p className="font-bold text-rose-900 text-xs flex items-center gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                                Detalhamento de Ocorrências &amp; Erros da API:
                              </p>
                              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                                {(asaasLastSyncResult.details || [])
                                  .filter((d) => d && (d.status === 'error' || d.error || d.reason))
                                  .map((item, idx) => (
                                    <div
                                      key={idx}
                                      className="p-2.5 bg-rose-50/80 rounded-md border border-rose-200 text-[11px] text-rose-950"
                                    >
                                      <div className="flex items-center justify-between font-semibold">
                                        <span>{item.name || 'Cliente sem nome'}</span>
                                        {item.cpfCnpj && (
                                          <span className="font-mono text-[10px] text-rose-800">
                                            {item.cpfCnpj}
                                          </span>
                                        )}
                                      </div>
                                      <p className="mt-0.5 text-rose-800 text-[11px] leading-relaxed">
                                        {item.error ||
                                          item.reason ||
                                          item.note ||
                                          'Ocorrência registrada durante a sincronização'}
                                      </p>
                                    </div>
                                  ))}
                              </div>
                            </div>
                          )}
                      </>
                    ) : (
                      <div className="text-center py-6 text-slate-400">
                        <Building className="w-8 h-8 mx-auto text-slate-300 mb-1.5" />
                        <p>Nenhum resumo de sincronização gravado até o momento.</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Após configurar a URL e Chave, clique em "Sincronizar Clientes Agora".
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Coluna 3: Guia de Integração em 3 Passos */}
              <div className="space-y-4">
                <Card className="border-slate-200 shadow-xs bg-slate-50/50">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      Guia de Configuração em 3 Passos
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      Siga as etapas para habilitar a comunicação segura com o Asaas.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs text-slate-600">
                    <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span> 1. URL Base
                        da API
                      </p>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        Informe o endereço do endpoint da sua conta. Em produção utilize{' '}
                        <code>https://api.asaas.com</code> ou sandbox{' '}
                        <code>https://api-sandbox.asaas.com</code> para testes.
                      </p>
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span> 2. Chave de
                        API (access_token)
                      </p>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        No painel Asaas, acesse{' '}
                        <strong>Configurações da conta &gt; Integrações &gt; Chaves de API</strong>{' '}
                        e gere uma chave. Cole no campo correspondente e salve. A chave fica
                        mascarada por segurança.
                      </p>
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-600"></span> 3. Testar
                        &amp; Sincronizar
                      </p>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        Clique em <strong>Testar Conexão</strong> para validar a autenticação.
                        Depois clique em <strong>Sincronizar Clientes Agora</strong> para criar ou
                        vincular clientes existentes pelo CPF/CNPJ.
                      </p>
                    </div>

                    <div className="p-2.5 bg-blue-50/60 rounded-lg border border-blue-200/60 text-[11px] text-blue-900 space-y-1">
                      <p className="font-bold flex items-center gap-1">
                        <Info className="w-3.5 h-3.5 text-blue-700" /> Regra anti-duplicidade:
                      </p>
                      <p className="text-slate-600 text-[10px] leading-relaxed">
                        Antes de criar um cliente no Asaas, o sistema busca na API se o CPF/CNPJ já
                        existe (<code>GET /v3/customers?cpfCnpj=...</code>). Se já existir, vincula
                        o <code>asaas_customer_id</code> sem criar duplicidade.
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </ErrorBoundary>
        </TabsContent>

        {/* TAB BANCO INTER (BOLETO E PIX) */}
        <TabsContent value="inter" className="space-y-6">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba Banco Inter"
            fallbackMessage="Ocorreu uma falha ao renderizar as configurações do Banco Inter."
            onReset={loadInterData}
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Colunas 1 e 2: Formulário e Ações */}
              <div className="lg:col-span-2 space-y-6">
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={
                              hasInterConfigured
                                ? 'bg-orange-50 text-orange-700 border-orange-200 text-[10px] font-bold'
                                : 'bg-slate-100 text-slate-700 border-slate-200 text-[10px] font-bold'
                            }
                          >
                            {hasInterConfigured
                              ? '● Banco Inter Conectado'
                              : '○ Configuração Pendente'}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="bg-orange-50 text-orange-700 border-orange-200 text-[10px] font-bold uppercase"
                          >
                            {interEnvironment === 'sandbox'
                              ? 'Ambiente Sandbox'
                              : 'Ambiente Produção'}
                          </Badge>
                          {interDefaultProvider === 'inter' && (
                            <Badge className="bg-orange-600 text-white text-[10px] font-bold">
                              Provedor Preferido
                            </Badge>
                          )}
                        </div>
                        <CardTitle className="text-lg font-bold text-slate-900 mt-1">
                          Integração com Banco Inter (Boleto &amp; Pix)
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                          Emissão de cobranças bancárias com mTLS, baixa automática de faturas e
                          chave Pix integrada.
                        </CardDescription>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleTestInterConnection}
                          disabled={interTesting || interLoading}
                          className="text-xs font-semibold"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 mr-1.5 ${interTesting ? 'animate-spin' : ''}`}
                          />
                          {interTesting ? 'Testando...' : 'Testar Conexão OAuth'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleSetPreferredProvider('inter')}
                          disabled={!hasInterConfigured || interDefaultProvider === 'inter'}
                          className="bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
                        >
                          {interDefaultProvider === 'inter'
                            ? '✓ Provedor Ativo'
                            : 'Definir como Preferido'}
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-5 space-y-5 text-xs">
                    {/* Alerta de Preferência de Pagamento */}
                    <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900 text-xs">
                          Provedor Padrão do Escritório para Novas Cobranças:
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {interDefaultProvider === 'inter'
                            ? 'Banco Inter está configurado como preferido para geração de cobranças.'
                            : 'Asaas está configurado como preferido para geração de cobranças.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant={interDefaultProvider === 'inter' ? 'default' : 'outline'}
                          onClick={() => handleSetPreferredProvider('inter')}
                          className={
                            interDefaultProvider === 'inter'
                              ? 'bg-orange-600 hover:bg-orange-700 text-white text-xs'
                              : 'text-xs'
                          }
                        >
                          Banco Inter
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={interDefaultProvider === 'asaas' ? 'default' : 'outline'}
                          onClick={() => handleSetPreferredProvider('asaas')}
                          className={
                            interDefaultProvider === 'asaas'
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white text-xs'
                              : 'text-xs'
                          }
                        >
                          Asaas
                        </Button>
                      </div>
                    </div>

                    {/* Feedback do Teste de Conexão */}
                    {interTestResult && (
                      <div
                        className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
                          interTestResult.success
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : interTestResult.status_code === 401
                              ? 'bg-rose-50 border-rose-300 text-rose-900'
                              : interTestResult.status_code === 403
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-rose-50 border-rose-200 text-rose-900'
                        }`}
                      >
                        {interTestResult.success ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-0.5">
                          <p className="font-semibold">
                            {interTestResult.success
                              ? 'Conexão com Banco Inter estabelecida com sucesso!'
                              : interTestResult.status_code === 401
                                ? 'Credenciais Inválidas no Banco Inter (HTTP 401)'
                                : interTestResult.status_code === 403
                                  ? 'Escopos insuficientes ou Acesso Negado (HTTP 403)'
                                  : 'Falha na Comunicação com Banco Inter'}
                          </p>
                          <p className="text-[11px] leading-relaxed">{interTestResult.message}</p>
                          {interTestResult.scope && (
                            <p className="text-[10px] font-mono text-slate-600 mt-1">
                              Escopos autorizados: {interTestResult.scope}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Formulário de Configuração do Inter */}
                    <form onSubmit={handleSaveInterConfig} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                            <span>URL Base da API do Banco Inter</span>
                            <span className="text-[10px] text-slate-400 font-normal">
                              Preenchida ao trocar o Ambiente — editável à mão
                            </span>
                          </Label>
                          <Input
                            value={interBaseUrl}
                            onChange={(e) => setInterBaseUrl(e.target.value)}
                            placeholder={INTER_PRODUCTION_BASE_URL}
                            className="font-mono text-xs"
                            required
                          />
                          <p className="text-[10px] text-slate-400">
                            Produção: <code>{INTER_PRODUCTION_BASE_URL}</code> | Sandbox:{' '}
                            <code>{INTER_SANDBOX_BASE_URL}</code>
                          </p>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">Ambiente</Label>
                          <Select
                            value={interEnvironment || 'production'}
                            onValueChange={(val: any) => handleInterEnvironmentChange(val)}
                          >
                            <SelectTrigger className="bg-white text-xs">
                              <SelectValue placeholder="Selecione o ambiente..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="production">Produção (Oficial)</SelectItem>
                              <SelectItem value="sandbox">Sandbox (Testes)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">
                            Número da Conta Corrente Inter (Opcional)
                          </Label>
                          <Input
                            value={interAccountNumberInput}
                            onChange={(e) => setInterAccountNumberInput(e.target.value)}
                            placeholder="Ex: 12345678-9"
                            className="font-mono text-xs"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">
                            Client ID da Aplicação Inter
                          </Label>
                          <Input
                            value={interClientId}
                            onChange={(e) => setInterClientId(e.target.value)}
                            placeholder="Ex: 9283e32b-34a1-43fd-88a2-..."
                            className="font-mono text-xs"
                            required
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                            <span>Client Secret da Aplicação Inter</span>
                            {interConfig?.has_client_secret && (
                              <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                Atual: {interConfig?.masked_client_secret}
                              </span>
                            )}
                          </Label>
                          <Input
                            type="password"
                            value={interClientSecretInput}
                            onChange={(e) => setInterClientSecretInput(e.target.value)}
                            placeholder={
                              interConfig?.has_client_secret
                                ? '●●●●●●●●●● (Digite para alterar)'
                                : 'Insira o Client Secret'
                            }
                            className="font-mono text-xs"
                          />
                        </div>

                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-xs font-semibold text-slate-800">
                            Chave Pix Vinculada à Conta Inter (Opcional)
                          </Label>
                          <Input
                            value={interPixKeyInput}
                            onChange={(e) => setInterPixKeyInput(e.target.value)}
                            placeholder="Ex: financeiro@escritorio.com.br ou CNPJ"
                            className="font-mono text-xs"
                          />
                          <p className="text-[10px] text-slate-400">
                            Utilizada para cobranças com QR Code Pix integrado no Banco Inter.
                          </p>
                        </div>

                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                            <span>Certificado Digital mTLS (.crt / .pem)</span>
                            {interConfig?.has_cert && (
                              <Badge
                                variant="outline"
                                className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200"
                              >
                                Certificado Salvo
                              </Badge>
                            )}
                          </Label>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-md px-2.5 py-1.5 cursor-pointer hover:bg-slate-50 transition-colors">
                              <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                              Anexar arquivo
                              <input
                                type="file"
                                accept=".crt,.pem,.cer,.key"
                                className="hidden"
                                onChange={(e) => handleInterCertificateFile(e, 'cert')}
                              />
                            </label>
                            <span className="text-[10px] text-slate-400">
                              ou cole o conteúdo PEM abaixo (.crt, .pem, .cer)
                            </span>
                          </div>
                          <Textarea
                            rows={3}
                            value={interCertPemInput}
                            onChange={(e) => setInterCertPemInput(e.target.value)}
                            placeholder={
                              interConfig?.has_cert
                                ? '-----BEGIN CERTIFICATE-----\n[Certificado já cadastrado no sistema. Anexe um arquivo ou cole novo conteúdo para substituir]\n-----END CERTIFICATE-----'
                                : '-----BEGIN CERTIFICATE-----\nAnexe o arquivo .crt/.pem ou cole o conteúdo completo do seu certificado público PEM\n-----END CERTIFICATE-----'
                            }
                            className="font-mono text-xs"
                          />
                        </div>

                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                            <span>Chave Privada mTLS (.key / .pem)</span>
                            {interConfig?.has_key && (
                              <Badge
                                variant="outline"
                                className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200"
                              >
                                Chave Privada Salva
                              </Badge>
                            )}
                          </Label>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-md px-2.5 py-1.5 cursor-pointer hover:bg-slate-50 transition-colors">
                              <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                              Anexar arquivo
                              <input
                                type="file"
                                accept=".key,.pem"
                                className="hidden"
                                onChange={(e) => handleInterCertificateFile(e, 'key')}
                              />
                            </label>
                            <span className="text-[10px] text-slate-400">
                              ou cole o conteúdo PEM abaixo (.key, .pem)
                            </span>
                          </div>
                          <Textarea
                            rows={3}
                            value={interKeyPemInput}
                            onChange={(e) => setInterKeyPemInput(e.target.value)}
                            placeholder={
                              interConfig?.has_key
                                ? '-----BEGIN PRIVATE KEY-----\n[Chave privada já cadastrada no sistema. Anexe um arquivo ou cole nova chave para substituir]\n-----END PRIVATE KEY-----'
                                : '-----BEGIN PRIVATE KEY-----\nAnexe o arquivo .key/.pem ou cole o conteúdo completo da sua chave privada PEM\n-----END PRIVATE KEY-----'
                            }
                            className="font-mono text-xs"
                          />
                        </div>

                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                            <span>Senha do Certificado (.pfx / .p12) — Opcional</span>
                          </Label>
                          <Input
                            type="password"
                            value={interPfxPasswordInput}
                            onChange={(e) => setInterPfxPasswordInput(e.target.value)}
                            placeholder="Somente se o certificado for enviado como .pfx/.p12"
                            className="font-mono text-xs"
                          />
                          <p className="text-[10px] text-slate-400">
                            Guardada junto ao certificado para import futuro (a plataforma ainda não
                            converte .pfx/.p12 para PEM automaticamente).
                          </p>
                        </div>

                        {/* Aviso honesto (R2): o certificado NÃO é enviado na requisição hoje */}
                        <div className="sm:col-span-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                          <p className="text-[11px] leading-relaxed text-amber-900 flex items-start gap-2">
                            <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                            <span>
                              <strong>Importante — limitação atual da plataforma:</strong> os
                              certificados ficam armazenados no sistema (registro e uso futuro), mas
                              <span className="font-semibold">
                                {' '}
                                ainda NÃO são enviados junto às requisições ao Banco Inter
                              </span>
                              . A infraestrutura de execução das chamadas ainda não suporta
                              autenticação mTLS com certificado de cliente, e o teste de conexão
                              continuará retornando a explicação de mTLS (e falhando) mesmo com
                              credenciais corretas, até que a plataforma suporte esse recurso.
                            </span>
                          </p>
                        </div>
                      </div>

                      {/* R1: path de endpoint separado da URL base + método HTTP do endpoint Inter */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-xs font-semibold text-slate-800">
                            Path do Endpoint (separado da URL Base)
                          </Label>
                          <Input
                            value={interEndpointPath}
                            onChange={(e) => setInterEndpointPath(e.target.value)}
                            placeholder="/banking/v2/webhooks/{tipoWebhook}"
                            className="font-mono text-xs"
                          />
                          <p className="text-[10px] text-slate-400">
                            Ex.: <code>/banking/v2/webhooks/{'{tipoWebhook}'}</code> — edite o path e
                            preencha os parâmetros como <code>{'{tipoWebhook}'}</code> conforme o
                            endpoint do Inter que será chamado. Mantido separado da URL base.
                          </p>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-800">
                            Método HTTP do Endpoint
                          </Label>
                          <Select
                            value={interHttpMethod}
                            onValueChange={(val: any) => setInterHttpMethod(val)}
                          >
                            <SelectTrigger className="bg-white text-xs">
                              <SelectValue placeholder="Selecione o método..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="PUT">PUT (ex.: cadastro de webhook)</SelectItem>
                              <SelectItem value="POST">POST (ex.: token OAuth)</SelectItem>
                              <SelectItem value="GET">GET (ex.: consultas)</SelectItem>
                              <SelectItem value="DELETE">DELETE (ex.: remover webhook)</SelectItem>
                            </SelectContent>
                          </Select>
                          <p className="text-[10px] text-slate-400">
                            O token OAuth do Inter é POST; cadastro de webhook é PUT.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        <div className="text-[11px] text-slate-500">
                          {interConfig?.last_sync ? (
                            <span>
                              Último handshake:{' '}
                              <strong>
                                {formatBRDateTime(interConfig?.last_sync, { fallback: 'Pendente' })}
                              </strong>
                            </span>
                          ) : (
                            <span>Nenhum teste de conexão executado ainda.</span>
                          )}
                        </div>

                        <Button
                          type="submit"
                          disabled={interSaving}
                          className="bg-orange-600 hover:bg-orange-700 text-white text-xs gap-1.5"
                        >
                          {interSaving ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          {interSaving ? 'Salvando...' : 'Salvar Configuração Banco Inter'}
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              </div>

              {/* Coluna 3: Guia e Requisitos */}
                <div className="space-y-4">
                  <Card className="border-slate-200 shadow-xs bg-slate-50/50">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-orange-600" />
                        Como Obter as Credenciais Inter
                      </CardTitle>
                      <CardDescription className="text-xs text-slate-500">
                        Requisitos da API de Cobrança e Pix do Banco Inter.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 text-xs text-slate-600">
                      <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                        <p className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-orange-600"></span> 1. Internet
                          Banking PJ
                        </p>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          Acesse sua conta PJ no Banco Inter e vá em{' '}
                          <strong>Conta Digital PJ &gt; Gestão de Acessos &gt; APIs</strong>.
                        </p>
                      </div>

                      <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                        <p className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-orange-600"></span> 2. Criar
                          Aplicação
                        </p>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          Crie uma nova aplicação e selecione os escopos de{' '}
                          <strong>Cobrança (Boleto)</strong> e <strong>Pix</strong>. Faça o download
                          do arquivo de certificados mTLS (.crt e .key).
                        </p>
                      </div>

                      <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                        <p className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-orange-600"></span> 3. Client
                          ID &amp; Secret
                        </p>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          Copie o Client ID e Client Secret gerados pelo Inter e cole nos campos ao
                          lado junto com o conteúdo dos certificados PEM.
                        </p>
                      </div>

                      <div className="p-2.5 bg-orange-50/60 rounded-lg border border-orange-200/60 text-[11px] text-orange-950 space-y-1">
                        <p className="font-bold flex items-center gap-1">
                          <Info className="w-3.5 h-3.5 text-orange-700" /> Bolepix e Baixa Automática:
                        </p>
                        <p className="text-slate-600 text-[10px] leading-relaxed">
                          As cobranças geradas geram tanto o código de barras tradicional quanto o QR
                          Code Pix Copia e Cola. Quando o cliente paga, a fatura recebe baixa
                          automática e gera o lançamento financeiro de receita.
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </div>
          </ErrorBoundary>
        </TabsContent>

        <TabsContent value="google" className="space-y-6">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba Google Calendar"
            fallbackMessage="Ocorreu um problema ao carregar os dados do Google Calendar. As demais abas do sistema continuam operando normalmente."
            onReset={loadGoogleStatus}
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Coluna 1 & 2: Status da Conexão & Credenciais OAuth */}
              <div className="lg:col-span-2 space-y-6">
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={
                              googleStatus?.status === 'conectado'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-bold'
                                : googleStatus?.status === 'expirado'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200 text-[10px] font-bold'
                                  : 'bg-slate-100 text-slate-700 border-slate-200 text-[10px] font-bold'
                            }
                          >
                            {googleStatus?.status === 'conectado'
                              ? '● Conectado & Sincronizando'
                              : googleStatus?.status === 'expirado'
                                ? '⚠ Sessão Expirada'
                                : '○ Desconectado'}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] font-bold"
                          >
                            Google Calendar API v3
                          </Badge>
                        </div>
                        <CardTitle className="text-lg font-bold text-slate-900 mt-1">
                          Vínculo Direto com Google Calendar
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                          Sincronização bidirecional em tempo real entre a aba Agenda do sistema e o
                          Google Agenda.
                        </CardDescription>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleSyncGoogleNow}
                          disabled={googleSyncing || googleStatus?.status !== 'conectado'}
                          className="text-xs font-semibold"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 mr-1.5 ${googleSyncing ? 'animate-spin' : ''}`}
                          />
                          {googleSyncing ? 'Sincronizando...' : 'Sincronizar Agora'}
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-5 space-y-5 text-xs">
                    {/* Card de Estado Conectado / Ação Principal */}
                    {googleStatus?.status === 'conectado' ? (
                      <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
                              <Calendar className="w-5 h-5" />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-emerald-950">
                                Conta Google Conectada
                              </p>
                              <p className="text-xs text-emerald-800 font-mono mt-0.5">
                                {googleStatus?.connected_email || 'Conta Principal (primary)'}
                              </p>
                            </div>
                          </div>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleDisconnectGoogle}
                            disabled={googleDisconnecting}
                            className="text-xs text-rose-700 border-rose-200 hover:bg-rose-50 hover:text-rose-800"
                          >
                            <Unlink className="w-3.5 h-3.5 mr-1" />
                            {googleDisconnecting ? 'Desconectando...' : 'Desconectar'}
                          </Button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-emerald-200/60 text-[11px] text-emerald-900">
                          <div>
                            <span className="text-emerald-700/80 block">Última Sincronização:</span>
                            <span className="font-semibold">
                              {formatBRDateTime(googleStatus?.last_sync, { fallback: 'Pendente' })}
                            </span>
                          </div>
                          <div>
                            <span className="text-emerald-700/80 block">
                              Eventos Sincronizados:
                            </span>
                            <span className="font-semibold">
                              {googleStatus?.synced_appointments_count ?? 0} compromisso(s)
                            </span>
                          </div>
                          <div>
                            <span className="text-emerald-700/80 block">
                              Sincronização Automática:
                            </span>
                            <span className="font-semibold">
                              Ativa (a cada 20 min + em tempo real)
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : googleStatus?.status === 'expirado' ? (
                      <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <AlertCircle className="w-8 h-8 text-amber-600 shrink-0" />
                            <div>
                              <p className="text-sm font-bold text-amber-950">
                                Sessão do Google Calendar Expirada
                              </p>
                              <p className="text-xs text-amber-800 mt-0.5">
                                {googleStatus?.last_error ||
                                  'A autorização do Google expirou ou foi revogada. É necessário reconectar para retomar a sincronização.'}
                              </p>
                            </div>
                          </div>

                          <Button
                            size="sm"
                            onClick={handleConnectGoogle}
                            disabled={googleLoading}
                            className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                          >
                            <RefreshCw className="w-3.5 h-3.5 mr-1" />
                            Reconectar Conta
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              Nenhuma conta Google conectada no momento
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {googleStatus?.configured
                                ? 'As credenciais OAuth estão configuradas. Clique no botão ao lado para autorizar o acesso.'
                                : 'Para conectar, informe as credenciais OAuth abaixo ou configure via variáveis de ambiente.'}
                            </p>
                          </div>

                          {googleStatus?.configured && (
                            <Button
                              onClick={handleConnectGoogle}
                              disabled={googleLoading}
                              className="bg-blue-900 hover:bg-blue-950 text-white text-xs font-semibold gap-1.5 shrink-0"
                            >
                              <Link2 className="w-3.5 h-3.5" />
                              {googleLoading ? 'Abrindo Google...' : 'Conectar com Google'}
                            </Button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* URI de Redirecionamento (Callback) para copiar */}
                    <div className="space-y-1.5 bg-blue-50/60 p-3.5 rounded-lg border border-blue-200/60">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                          <Plug className="w-4 h-4 text-blue-700" />
                          URI de Redirecionamento Autorizada (OAuth Callback)
                        </Label>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => copyGoogleCallback(googleStatus?.callback_url || '')}
                          className="h-7 text-[11px] text-blue-700 hover:text-blue-900 hover:bg-blue-100"
                        >
                          {copiedGoogleCallback ? (
                            <>
                              <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Copiado!
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 mr-1" /> Copiar URI
                            </>
                          )}
                        </Button>
                      </div>
                      <div className="p-2 bg-slate-900 text-slate-100 rounded-md font-mono text-[11px] break-all select-all">
                        {googleStatus?.callback_url || 'Carregando URL de callback...'}
                      </div>
                      <p className="text-[10px] text-slate-500">
                        Cadastre exatamente este endereço no campo{' '}
                        <strong>"URIs de redirecionamento autorizados"</strong> no console do Google
                        Cloud (APIs &amp; Serviços &gt; Credenciais).
                      </p>
                    </div>

                    {/* Formulário de Credenciais OAuth (caso não use secrets do ambiente) */}
                    <div className="space-y-3 pt-2 border-t border-slate-100">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                            <Key className="w-4 h-4 text-slate-700" />
                            Credenciais OAuth 2.0 do Google Cloud
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            {googleStatus?.using_env_credentials
                              ? '✓ Credenciais carregadas das variáveis de ambiente (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).'
                              : 'Insira o Client ID e Client Secret do seu projeto do Google Cloud caso não estejam configurados no ambiente.'}
                          </p>
                        </div>
                      </div>

                      <form onSubmit={handleSaveGoogleCreds} className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label className="text-xs font-semibold">Google Client ID</Label>
                            <Input
                              value={googleCredsForm.client_id}
                              onChange={(e) =>
                                setGoogleCredsForm({
                                  ...googleCredsForm,
                                  client_id: e.target.value,
                                })
                              }
                              placeholder={
                                googleStatus?.has_client_id
                                  ? '●●●●●●●●●● (configurado)'
                                  : 'Ex: 12345-abc.apps.googleusercontent.com'
                              }
                            />
                          </div>

                          <div className="space-y-1">
                            <Label className="text-xs font-semibold">Google Client Secret</Label>
                            <Input
                              type="password"
                              value={googleCredsForm.client_secret}
                              onChange={(e) =>
                                setGoogleCredsForm({
                                  ...googleCredsForm,
                                  client_secret: e.target.value,
                                })
                              }
                              placeholder={
                                googleStatus?.has_client_secret
                                  ? '●●●●●●●●●● (configurado)'
                                  : 'Ex: GOCSPX-xxxxxxxxxxxxx'
                              }
                            />
                          </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-1">
                          <Button
                            type="submit"
                            disabled={savingGoogleCreds}
                            className="bg-blue-900 hover:bg-blue-950 text-white text-xs gap-1.5"
                          >
                            <Save className="w-3.5 h-3.5" />
                            {savingGoogleCreds ? 'Salvando...' : 'Salvar Credenciais'}
                          </Button>
                        </div>
                      </form>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Coluna 3: Guia de Setup Passo a Passo */}
              <div className="space-y-4">
                <Card className="border-slate-200 shadow-xs bg-slate-50/50">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-blue-700" />
                      Como configurar no Google Cloud
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs text-slate-600">
                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-blue-600"></span> 1. Criar Projeto
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Acesse{' '}
                        <a
                          href="https://console.cloud.google.com"
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-600 hover:underline inline-flex items-center gap-0.5"
                        >
                          console.cloud.google.com <ExternalLink className="w-2.5 h-2.5" />
                        </a>{' '}
                        e crie um projeto (ex: <em>Vilamaior Contabilidade</em>).
                      </p>
                    </div>

                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-blue-600"></span> 2. Ativar
                        Calendar API
                      </p>
                      <p className="text-[11px] text-slate-500">
                        No menu <strong>APIs e Serviços &gt; Biblioteca</strong>, busque por{' '}
                        <strong>"Google Calendar API"</strong> e clique em <strong>Ativar</strong>.
                      </p>
                    </div>

                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-blue-600"></span> 3. Criar
                        Credenciais OAuth
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Vá em{' '}
                        <strong>Credenciais &gt; Criar credenciais &gt; ID do cliente OAuth</strong>
                        . Tipo de aplicativo: <strong>Aplicativo da Web</strong>.
                      </p>
                    </div>

                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-blue-600"></span> 4. Adicionar URI
                        de Callback
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Cole a <strong>URI de Redirecionamento Autorizada</strong> (botão copiar
                        acima) exatamente no campo do Google Cloud.
                      </p>
                    </div>

                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-emerald-600"></span> 5. Conectar
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Cole o <strong>Client ID</strong> e <strong>Client Secret</strong> no
                        formulário acima e clique em <strong>Conectar com Google</strong>.
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>

            {/* Histórico e Auditoria de Sincronizações */}
            <Card className="border-slate-200 shadow-xs bg-white">
              <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-blue-600" />
                    Histórico de Sincronizações do Google Calendar
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Auditoria de eventos enviados para o Google e importados da agenda externa.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="text-xs font-semibold">
                  {googleLogs.length} registro(s)
                </Badge>
              </CardHeader>
              <CardContent className="pt-4">
                {googleLogs.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-xs">
                    <Calendar className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                    Nenhuma sincronização registrada ainda.
                    <p className="text-slate-500 mt-1">
                      Conecte sua conta do Google Calendar para ativar a sincronização bidirecional.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                        <tr>
                          <th className="p-2.5">Status</th>
                          <th className="p-2.5">Direção</th>
                          <th className="p-2.5">Enviados (Push)</th>
                          <th className="p-2.5">Recebidos (Pull)</th>
                          <th className="p-2.5">Detalhes</th>
                          <th className="p-2.5">Data/Hora</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {googleLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-slate-50/70">
                            <td className="p-2.5">
                              <Badge
                                className={
                                  log.status === 'sucesso'
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                    : log.status === 'aviso'
                                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                                      : 'bg-rose-100 text-rose-800 border-rose-200'
                                }
                              >
                                {log.status === 'sucesso'
                                  ? '✓ Sucesso'
                                  : log.status === 'aviso'
                                    ? '⚠ Aviso'
                                    : '✕ Erro'}
                              </Badge>
                            </td>
                            <td className="p-2.5 font-medium">
                              {log.direction === 'inbound'
                                ? 'Google → Sistema'
                                : log.direction === 'outbound'
                                  ? 'Sistema → Google'
                                  : 'Bidirecional'}
                            </td>
                            <td className="p-2.5 font-mono">{log.events_pushed ?? 0}</td>
                            <td className="p-2.5 font-mono">{log.events_pulled ?? 0}</td>
                            <td
                              className="p-2.5 max-w-md truncate"
                              title={log.details || log.error_message}
                            >
                              {log.error_message ? (
                                <span className="text-rose-600 font-medium">
                                  {log.error_message}
                                </span>
                              ) : (
                                log.details || '-'
                              )}
                            </td>
                            <td className="p-2.5 text-slate-500">
                              {formatBRDateTime(log.created, { fallback: '-' })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </ErrorBoundary>
        </TabsContent>

        {/* TAB WHATSAPP & Ô VILA */}
        <TabsContent value="whatsapp" className="space-y-6">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba WhatsApp & Ô Vila"
            fallbackMessage="Ocorreu um problema ao carregar o módulo do WhatsApp. Suas conversas e dados continuam íntegros."
            onReset={loadData}
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Coluna 1 e 2: Formulário de Configuração & Modo de Operação */}
              <div className="lg:col-span-2 space-y-6">
                <Card className="border-slate-200 shadow-xs bg-white">
                  <CardHeader className="pb-3 border-b border-slate-100">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className="bg-green-50 text-green-700 border-green-200 text-[10px] font-bold"
                          >
                            Triagem + Escalonamento
                          </Badge>
                          <Badge
                            variant="outline"
                            className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] font-bold"
                          >
                            Agente Ô Vila!
                          </Badge>
                        </div>
                        <CardTitle className="text-lg font-bold text-slate-900 mt-1">
                          Conexão do WhatsApp & Agente Secretário
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                          Estrutura preparada para conexão futura. Conecte quando desejar sem
                          retrabalho.
                        </CardDescription>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleTestWhatsApp}
                          disabled={waTesting}
                          className="text-xs font-semibold"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 mr-1.5 ${waTesting ? 'animate-spin' : ''}`}
                          />
                          Testar Conexão
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-5">
                    <form onSubmit={handleSaveWhatsAppConfig} className="space-y-5 text-xs">
                      {/* Seleção do Modo de Conexão */}
                      <div className="space-y-2 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                        <Label className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <Radio className="w-4 h-4 text-green-600" />
                          Modo de Conexão com o WhatsApp
                        </Label>
                        <Select
                          value={waForm.provider || 'none'}
                          onValueChange={(val: any) => setWaForm({ ...waForm, provider: val })}
                        >
                          <SelectTrigger className="bg-white">
                            <SelectValue placeholder="Selecione o provedor..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">
                              Não conectado (apenas estrutura pronta — recomendado agora)
                            </SelectItem>
                            <SelectItem value="meta_cloud">
                              Meta WhatsApp Cloud API (Oficial / API do Facebook)
                            </SelectItem>
                            <SelectItem value="gateway">
                              Gateway próprio (Evolution API / Z-API / Baileys)
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          {waForm.provider === 'none'
                            ? '✅ Modo seguro ativo: O sistema e o Ô Vila realizam triagem, categorizam leads e clientes e escalonam casos críticos internamente sem depender de gateway ou custos extras.'
                            : waForm.provider === 'meta_cloud'
                              ? '🔗 Conexão direta com a Meta: mensagens de resposta automática são despachadas via Graph API oficial do WhatsApp Business.'
                              : '⚡ Conexão via Gateway alternativo: comunicação com a instância HTTP (ex: Evolution API) configurada no escritório.'}
                        </p>
                      </div>

                      {/* URL do Webhook Pública */}
                      <div className="space-y-1.5 bg-blue-50/60 p-3.5 rounded-lg border border-blue-200/60">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                            <Plug className="w-4 h-4 text-blue-700" />
                            URL do Webhook Backend (Para cadastrar no painel da Meta / Gateway)
                          </Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => copyToClipboard(webhookUrl)}
                            className="h-7 text-[11px] text-blue-700 hover:text-blue-900 hover:bg-blue-100"
                          >
                            {copiedWebhook ? (
                              <>
                                <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Copiado!
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 mr-1" /> Copiar URL
                              </>
                            )}
                          </Button>
                        </div>
                        <div className="p-2 bg-slate-900 text-slate-100 rounded-md font-mono text-[11px] break-all select-all">
                          {webhookUrl}
                        </div>
                        <p className="text-[10px] text-slate-500">
                          Responde automaticamente ao desafio <code>hub.challenge</code> (Meta) e
                          recebe eventos de mensagens.
                        </p>
                      </div>

                      {/* Campos dinâmicos conforme provedor */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <Label className="text-xs font-semibold">
                            Número do WhatsApp do Escritório
                          </Label>
                          <Input
                            value={waForm.sender_number || ''}
                            onChange={(e) =>
                              setWaForm({ ...waForm, sender_number: e.target.value })
                            }
                            placeholder="+55 67 99999-9999"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold">
                            Webhook Secret / Verify Token
                          </Label>
                          <Input
                            type="password"
                            value={waForm.webhook_secret || ''}
                            onChange={(e) =>
                              setWaForm({ ...waForm, webhook_secret: e.target.value })
                            }
                            placeholder="Token para validação do webhook"
                          />
                        </div>
                      </div>

                      {waForm.provider === 'meta_cloud' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 bg-slate-50 rounded-lg border border-slate-200">
                          <div className="space-y-1">
                            <Label className="text-xs font-semibold">
                              Phone Number ID (Meta Graph)
                            </Label>
                            <Input
                              value={waForm.phone_number_id || ''}
                              onChange={(e) =>
                                setWaForm({ ...waForm, phone_number_id: e.target.value })
                              }
                              placeholder="Ex: 104592039401928"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs font-semibold">
                              Token de Acesso Permanente (Meta)
                            </Label>
                            <Input
                              type="password"
                              value={waForm.api_token || ''}
                              onChange={(e) => setWaForm({ ...waForm, api_token: e.target.value })}
                              placeholder="EAAGm..."
                            />
                          </div>
                        </div>
                      )}

                      {waForm.provider === 'gateway' && (
                        <div className="space-y-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                          <div className="space-y-1">
                            <Label className="text-xs font-semibold">URL da API do Gateway</Label>
                            <Input
                              value={waForm.api_url || ''}
                              onChange={(e) => setWaForm({ ...waForm, api_url: e.target.value })}
                              placeholder="https://meu-gateway.com.br"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1">
                              <Label className="text-xs font-semibold">Nome da Instância</Label>
                              <Input
                                value={waForm.instance_name || ''}
                                onChange={(e) =>
                                  setWaForm({ ...waForm, instance_name: e.target.value })
                                }
                                placeholder="vilamaior-whatsapp"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs font-semibold">
                                API Key / Token do Gateway
                              </Label>
                              <Input
                                type="password"
                                value={waForm.api_token || ''}
                                onChange={(e) =>
                                  setWaForm({ ...waForm, api_token: e.target.value })
                                }
                                placeholder="Sua chave de acesso ao gateway"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Configurações do Agente Ô Vila para WhatsApp */}
                      <div className="space-y-3 pt-2 border-t border-slate-100">
                        <div className="flex items-center gap-2">
                          <Bot className="w-4 h-4 text-blue-800" />
                          <h4 className="font-bold text-slate-800 text-xs">
                            Comportamento do Agente Ô Vila! no WhatsApp
                          </h4>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold">
                            Saudação / Mensagem de Triagem Padrão
                          </Label>
                          <Textarea
                            rows={2}
                            value={waForm.default_greeting || ''}
                            onChange={(e) =>
                              setWaForm({ ...waForm, default_greeting: e.target.value })
                            }
                            placeholder="Olá! Agradecemos o contato com a Vilamaior Contabilidade..."
                            className="resize-none text-xs"
                          />
                          <p className="text-[10px] text-slate-400">
                            Utilizada caso o agente gere resposta sintética ou como fallback seguro
                            de primeiro contato.
                          </p>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold">
                            Palavras-chave de Escalonamento Imediato
                          </Label>
                          <Input
                            value={waForm.escalation_keywords || ''}
                            onChange={(e) =>
                              setWaForm({ ...waForm, escalation_keywords: e.target.value })
                            }
                            placeholder="urgente, multa, fiscal, autuação, prazo, rescisão"
                          />
                          <p className="text-[10px] text-slate-400">
                            Mensagens com estes termos são marcadas como prioridade alta e nunca
                            recebem resposta robótica sem intervenção do gestor.
                          </p>
                        </div>

                        {/* Toggle de Atendimento Automático Geral */}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                          <div>
                            <Label className="font-semibold text-xs text-slate-800">
                              Atendimento Automático do Ô Vila! (IA)
                            </Label>
                            <p className="text-[10px] text-slate-500">
                              Permite que o assistente Ô Vila! responda automaticamente mensagens no
                              WhatsApp
                            </p>
                          </div>
                          <Switch
                            checked={waForm.auto_reply_enabled ?? true}
                            onCheckedChange={(val) =>
                              setWaForm({ ...waForm, auto_reply_enabled: val })
                            }
                          />
                        </div>

                        {/* Nova opção: Atendimento a quem já mandou mensagem antes (contatos recorrentes) */}
                        {/* Quando auto_reply_enabled for false, este controle e todos os dependentes ficam atenuados e desabilitados */}
                        <div
                          className={`p-3 bg-slate-50/80 rounded-lg border border-slate-200/80 space-y-2 transition-opacity ${
                            waForm.auto_reply_enabled === false
                              ? 'opacity-50 pointer-events-none cursor-not-allowed'
                              : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <Label className="font-semibold text-xs text-slate-800 block">
                                Atender mensagens de quem já mandou mensagem antes?
                              </Label>
                              <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                                {waForm.auto_reply_enabled === false
                                  ? 'Desabilitado: o atendimento automático geral por IA está desligado.'
                                  : waForm.auto_reply_recurrent_contacts !== false
                                    ? 'O Ô Vila! responderá tanto novos contatos quanto contatos que já conversaram anteriormente.'
                                    : 'O Ô Vila! só responderá ao primeiro contato de cada pessoa. Mensagens subsequentes aguardarão atendimento humano manual na Caixa de Entrada.'}
                              </p>
                            </div>
                            <Switch
                              checked={waForm.auto_reply_recurrent_contacts ?? true}
                              disabled={waForm.auto_reply_enabled === false}
                              onCheckedChange={(val) =>
                                setWaForm({ ...waForm, auto_reply_recurrent_contacts: val })
                              }
                            />
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {waForm.auto_reply_enabled === false
                              ? '⊘ IA Desativada: todos os atendimentos serão manuais'
                              : waForm.auto_reply_recurrent_contacts !== false
                                ? '✓ Ativado: atende contatos recorrentes e novos'
                                : '✕ Desativado: atende apenas o 1º contato (primeira mensagem)'}
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                          <div>
                            <Label className="font-semibold text-xs text-slate-800">
                              Módulo Ativo
                            </Label>
                            <p className="text-[10px] text-slate-400">
                              Ativa o processamento pelo webhook
                            </p>
                          </div>
                          <Switch
                            checked={waForm.is_active}
                            onCheckedChange={(val) => setWaForm({ ...waForm, is_active: val })}
                          />
                        </div>
                      </div>

                      {waTestResult && (
                        <div
                          className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                            waTestResult.success
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : 'bg-rose-50 border-rose-200 text-rose-900'
                          }`}
                        >
                          {waTestResult.success ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <p className="font-semibold">
                              {waTestResult.connected
                                ? 'Comunicação Operacional'
                                : 'Estrutura Pronta (Aguardando Conexão)'}
                            </p>
                            <p className="text-[11px] mt-0.5 leading-relaxed">
                              {waTestResult.message}
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="flex justify-end pt-3 border-t border-slate-100">
                        <Button
                          type="submit"
                          disabled={waSaving}
                          className="bg-blue-900 hover:bg-blue-950 text-white text-xs gap-1.5"
                        >
                          {waSaving ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          {waSaving ? 'Salvando...' : 'Salvar Configuração do WhatsApp'}
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              </div>

              {/* Coluna 3: Card de Informações e Fluxo de Triagem */}
              <div className="space-y-4">
                <Card className="border-slate-200 shadow-xs bg-slate-50/50">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-blue-700" />
                      Fluxo: Triagem + Escalonamento
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs text-slate-600">
                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-emerald-500"></span> 1.
                        Identificação pelo Telefone
                      </p>
                      <p className="text-[11px] text-slate-500">
                        O sistema compara o número do remetente com a coleção <code>
                          users
                        </code> e
                        categoriza como:
                        <br />• <strong>Cliente Atual</strong>
                        <br />• <strong>Lead Qualificado</strong>
                        <br />• <strong>Lead Inativo</strong>
                      </p>
                    </div>

                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-blue-500"></span> 2. Avaliação de
                        Urgência
                      </p>
                      <p className="text-[11px] text-slate-500">
                        O agente nativo Ô Vila avalia a gravidade. Prazos fiscais, autos ou pedidos
                        de parecer técnico são classificados como <strong>Prioridade Alta</strong>.
                      </p>
                    </div>

                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-amber-500"></span> 3. Escalonamento
                        Seguro
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Em casos de alta prioridade, nenhuma resposta robótica automática é
                        disparada. O caso fica com status <strong>"Encaminhada"</strong> e aciona o
                        sino do gestor.
                      </p>
                    </div>

                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-purple-500"></span> 4. Conexão
                        Futura Simples
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Quando o escritório registrar a conta oficial Meta ou gateway, basta
                        preencher os tokens acima e salvar. O fluxo inteiro continuará funcionando
                        sem qualquer alteração de código.
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>

            {/* Histórico de Mensagens do WhatsApp */}
            <Card className="border-slate-200 shadow-xs bg-white">
              <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-green-600" />
                    Histórico de Mensagens & Triagem do WhatsApp
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Mensagens recebidas via webhook ou enviadas internamente, com classificação e
                    status de escalonamento.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="text-xs font-semibold">
                  {waMessages.length} registro(s)
                </Badge>
              </CardHeader>
              <CardContent className="pt-4">
                {waMessages.length === 0 ? (
                  <div className="text-center py-10 text-slate-400 text-xs">
                    <Bot className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    Nenhuma mensagem registrada na fila do WhatsApp ainda.
                    <p className="text-slate-500 mt-1">
                      As mensagens recebidas via webhook ou enviadas no sistema aparecerão aqui com
                      status de triagem.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                        <tr>
                          <th className="p-2.5">Direção</th>
                          <th className="p-2.5">Contato / Cliente</th>
                          <th className="p-2.5">Telefone</th>
                          <th className="p-2.5">Conteúdo</th>
                          <th className="p-2.5">Classificação</th>
                          <th className="p-2.5">Prioridade</th>
                          <th className="p-2.5">Status</th>
                          <th className="p-2.5">Data/Hora</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {waMessages.map((m) => {
                          const isInbound = m.direction === 'inbound'
                          const isHigh = m.priority === 'alta'
                          const isEscalated = m.status === 'encaminhada'

                          return (
                            <tr key={m.id} className="hover:bg-slate-50/70">
                              <td className="p-2.5">
                                {isInbound ? (
                                  <Badge
                                    variant="outline"
                                    className="border-blue-200 bg-blue-50 text-blue-700 text-[10px] gap-1"
                                  >
                                    <ArrowDownLeft className="w-3 h-3 text-blue-600" /> Entrada
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="border-purple-200 bg-purple-50 text-purple-700 text-[10px] gap-1"
                                  >
                                    <ArrowUpRight className="w-3 h-3 text-purple-600" /> Saída
                                  </Badge>
                                )}
                              </td>
                              <td className="p-2.5 font-medium text-slate-900">
                                {m.expand?.client_id?.name || m.contact_name || 'Desconhecido'}
                                {m.expand?.client_id?.tax_id && (
                                  <span className="block text-[10px] text-slate-400 font-mono">
                                    {m.expand?.client_id?.tax_id}
                                  </span>
                                )}
                              </td>
                              <td className="p-2.5 font-mono text-slate-600">{m.phone || '-'}</td>
                              <td className="p-2.5 max-w-xs truncate" title={m.content}>
                                {m.content}
                              </td>
                              <td className="p-2.5">
                                <Badge
                                  variant="outline"
                                  className={
                                    m.classification === 'cliente_atual'
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                      : m.classification === 'lead_qualificado'
                                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                                        : m.classification === 'lead_inativo'
                                          ? 'border-slate-200 bg-slate-50 text-slate-700'
                                          : 'border-slate-200 text-slate-500'
                                  }
                                >
                                  {m.classification === 'cliente_atual'
                                    ? 'Cliente Atual'
                                    : m.classification === 'lead_qualificado'
                                      ? 'Lead Qualificado'
                                      : m.classification === 'lead_inativo'
                                        ? 'Lead Inativo'
                                        : 'Desconhecido'}
                                </Badge>
                              </td>
                              <td className="p-2.5">
                                <Badge
                                  className={
                                    isHigh
                                      ? 'bg-rose-100 text-rose-800 border-rose-200'
                                      : m.priority === 'media'
                                        ? 'bg-amber-100 text-amber-800 border-amber-200'
                                        : 'bg-slate-100 text-slate-700 border-slate-200'
                                  }
                                >
                                  {isHigh && (
                                    <Flame className="w-3 h-3 mr-0.5 inline text-rose-600" />
                                  )}
                                  {m.priority?.toUpperCase() || 'BAIXA'}
                                </Badge>
                              </td>
                              <td className="p-2.5">
                                <Badge
                                  variant="outline"
                                  className={
                                    isEscalated
                                      ? 'border-rose-300 bg-rose-50 text-rose-800 font-bold'
                                      : m.status === 'triada' || m.status === 'respondida'
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                        : m.status === 'recebida'
                                          ? 'border-blue-200 bg-blue-50 text-blue-800'
                                          : 'border-slate-200 bg-slate-50 text-slate-600'
                                  }
                                >
                                  {m.status === 'encaminhada'
                                    ? '⚠️ Escalonada'
                                    : m.status === 'triada'
                                      ? '✓ Triada'
                                      : m.status === 'respondida'
                                        ? '✓ Respondida'
                                        : m.status === 'recebida'
                                          ? 'Recebida'
                                          : m.status}
                                </Badge>
                              </td>
                              <td className="p-2.5 text-slate-500">
                                {m.created ? formatBRDate(m.created) : '-'}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </ErrorBoundary>
        </TabsContent>

        {/* TAB 1: 6 SERVIÇOS EXTERNOS */}
        <TabsContent value="services" className="space-y-4">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba Serviços Fiscais"
            fallbackMessage="Ocorreu um problema ao carregar a listagem de serviços fiscais conectados."
            onReset={loadData}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {TARGET_SERVICES.map((s) => {
                const saved = integrations.find((i) => i.service === s.service)
                const isConnected = saved?.status === 'conectado' && saved?.enabled

                return (
                  <Card
                    key={s.service}
                    className="border border-slate-200 shadow-xs hover:shadow-md transition-all flex flex-col justify-between bg-white"
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Badge
                            variant="outline"
                            className="text-[10px] uppercase font-bold text-blue-900 border-blue-200 bg-blue-50/50 mb-1.5"
                          >
                            {s.tag}
                          </Badge>
                          <CardTitle className="text-base font-bold text-slate-900">
                            {s.name}
                          </CardTitle>
                        </div>
                        <div>
                          {isConnected ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Conectado
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                              <XCircle className="w-3 h-3 text-slate-400" /> Desconectado
                            </span>
                          )}
                        </div>
                      </div>
                      <CardDescription className="text-xs text-slate-600 leading-relaxed mt-2 min-h-[44px]">
                        {s.description}
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="pt-0 space-y-3">
                      <div className="text-[11px] bg-slate-50 p-2 rounded-md border border-slate-100 space-y-1 font-mono text-slate-600 break-all">
                        <div className="flex items-center justify-between text-[10px] text-slate-400 font-sans uppercase font-bold">
                          <span>Endpoint Base</span>
                          {saved?.enabled && (
                            <span className="text-emerald-700 font-semibold lowercase">ativo</span>
                          )}
                        </div>
                        <p className="truncate">{saved?.base_url || s.suggestedUrl}</p>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400">
                          {saved?.last_sync
                            ? `Sync: ${formatBRTime(saved.last_sync)}`
                            : 'Sem sincronização recente'}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openConfigModal(s)}
                          className="text-xs font-semibold h-8 border-slate-300 hover:bg-blue-50 hover:text-blue-900"
                        >
                          Configurar
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          </ErrorBoundary>
        </TabsContent>

        {/* TAB 2: DOCUMENTOS FISCAIS */}
        <TabsContent value="fiscal" className="space-y-4">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba Documentos Fiscais"
            fallbackMessage="Ocorreu uma instabilidade ao listar as notas fiscais."
            onReset={loadData}
          >
            <Card className="border-slate-200 shadow-xs bg-white">
              <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <CardTitle className="text-base font-bold text-slate-900">
                    Documentos & Notas Fiscais
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Histórico de NF-e e NFS-e emitidas ou recebidas via integrações.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  onClick={() => setOpenEmitDialog(true)}
                  className="bg-blue-900 hover:bg-blue-950 text-white text-xs gap-1.5"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Nova Nota Fiscal
                </Button>
              </CardHeader>
              <CardContent className="pt-4">
                {fiscalDocs.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    <FileCheck className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    Nenhum documento fiscal registrado ainda.
                    <div className="mt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setOpenEmitDialog(true)}
                        className="text-xs"
                      >
                        Cadastrar ou emitir primeira nota
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                        <tr>
                          <th className="p-2.5">Tipo</th>
                          <th className="p-2.5">Número</th>
                          <th className="p-2.5">Cliente / Tomador</th>
                          <th className="p-2.5">Data Emissão</th>
                          <th className="p-2.5">Valor (R$)</th>
                          <th className="p-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {fiscalDocs.map((doc) => (
                          <tr key={doc.id} className="hover:bg-slate-50/70">
                            <td className="p-2.5">
                              <Badge
                                variant="outline"
                                className={
                                  doc.type === 'NF-e'
                                    ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                                    : 'border-cyan-200 bg-cyan-50 text-cyan-800'
                                }
                              >
                                {doc.type}
                              </Badge>
                            </td>
                            <td className="p-2.5 font-mono font-semibold text-slate-900">
                              {doc.number || '-'}
                            </td>
                            <td className="p-2.5 font-medium text-slate-900">
                              {doc.expand?.client_id?.name || 'Cliente'}
                              {doc.expand?.client_id?.tax_id && (
                                <span className="block text-[11px] text-slate-400 font-mono">
                                  {doc.expand?.client_id?.tax_id}
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 text-slate-500">
                              {doc.issue_date ? formatBRDate(doc.issue_date) : '-'}
                            </td>
                            <td className="p-2.5 font-bold text-slate-900">
                              {new Intl.NumberFormat('pt-BR', {
                                style: 'currency',
                                currency: 'BRL',
                              }).format(doc.value || 0)}
                            </td>
                            <td className="p-2.5">
                              <Badge
                                className={
                                  doc.status === 'autorizada'
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                    : doc.status === 'pendente_envio'
                                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                                      : 'bg-slate-100 text-slate-700 border-slate-200'
                                }
                              >
                                {doc.status === 'pendente_envio' ? 'Pendente de Envio' : doc.status}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </ErrorBoundary>
        </TabsContent>

        {/* TAB 3: WEBHOOK DE ENTRADA */}
        <TabsContent value="webhook" className="space-y-4">
          <ErrorBoundary
            inline
            fallbackTitle="Instabilidade na aba Webhook Fiscal"
            fallbackMessage="Ocorreu um erro ao carregar as informações do Webhook Fiscal."
          >
            <Card className="border-slate-200 shadow-xs bg-white">
              <CardHeader>
                <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Plug className="w-5 h-5 text-blue-900" />
                  Endpoint de Webhook para Recepção Automática
                </CardTitle>
                <CardDescription className="text-xs text-slate-600 leading-relaxed">
                  Configure este endpoint nas plataformas externas (SIEG HUB, SEFAZ, e-Social ou
                  integradores de XML) para receber notas fiscais e dados trabalhistas
                  automaticamente no sistema da Vilamaior.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="p-3 bg-slate-900 text-slate-100 rounded-lg font-mono text-[11px] space-y-1">
                  <span className="text-emerald-400 font-bold">POST</span>{' '}
                  <span>{`${import.meta.env.VITE_POCKETBASE_URL || ''}/backend/v1/integrations/webhook/fiscal`}</span>
                </div>

                <div className="p-3.5 bg-blue-50/70 border border-blue-100 rounded-lg text-slate-700 space-y-2">
                  <p className="font-bold text-blue-950 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-blue-700" /> Como funciona a recepção
                    automática:
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600">
                    <li>
                      O serviço externo envia o JSON com o CNPJ do cliente e dados da NF-e / NFS-e.
                    </li>
                    <li>
                      O webhook valida a carga e localiza o cliente no sistema Vilamaior pelo CNPJ
                      informado.
                    </li>
                    <li>
                      Cria automaticamente o documento na pasta do cliente (coleção Documentos).
                    </li>
                    <li>
                      Gera o registro financeiro na coleção Transações quando houver valor cobrado.
                    </li>
                    <li>
                      Grava o registro de auditoria da importação com data e identificador do
                      serviço.
                    </li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          </ErrorBoundary>
        </TabsContent>
      </Tabs>

      {/* MODAL CONFIGURAR SERVIÇO */}
      <ErrorBoundary
        inline
        fallbackTitle="Erro no modal de configuração de serviço"
        fallbackMessage="Não foi possível exibir o modal de edição deste conector fiscal."
      >
        {editingService && (
          <Dialog open={!!editingService} onOpenChange={() => setEditingService(null)}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Key className="w-5 h-5 text-blue-900" />
                  Configurar {editingService.name}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Preencha a Base URL e credenciais de acesso fornecidas pelo serviço externo.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3.5 text-xs py-2">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Base URL do Serviço (API)</Label>
                  <Input
                    value={formData.base_url}
                    onChange={(e) => setFormData({ ...formData, base_url: e.target.value })}
                    placeholder="https://api.servico.com.br"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">API Key / Token</Label>
                    <Input
                      type="password"
                      value={formData.api_key}
                      onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
                      placeholder="Chave pública ou token"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">API Secret / Webhook Secret</Label>
                    <Input
                      type="password"
                      value={formData.api_secret}
                      onChange={(e) => setFormData({ ...formData, api_secret: e.target.value })}
                      placeholder="Chave secreta"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold">
                    Certificado Digital (A1 / Arquivo)
                  </Label>
                  <Input
                    value={formData.certificate_filename}
                    onChange={(e) =>
                      setFormData({ ...formData, certificate_filename: e.target.value })
                    }
                    placeholder="Nome do arquivo ou identificador do certificado na nuvem"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="enabled-toggle"
                    checked={formData.enabled}
                    onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                    className="rounded border-slate-300 text-blue-900 focus:ring-blue-900 w-4 h-4"
                  />
                  <Label htmlFor="enabled-toggle" className="cursor-pointer font-medium text-xs">
                    Ativar integração para sincronização contínua
                  </Label>
                </div>

                {testResult && (
                  <div
                    className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                      testResult.success
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    {testResult.success ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <span>{testResult.message}</span>
                  </div>
                )}
              </div>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleTestConnection}
                  disabled={testing}
                  className="text-xs mr-auto"
                >
                  {testing ? (
                    <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Plug className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  {testing ? 'Testando conexão...' : 'Testar Conexão'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditingService(null)}
                  className="text-xs"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveConfig}
                  disabled={saving}
                  className="bg-blue-900 hover:bg-blue-950 text-white text-xs"
                >
                  {saving ? 'Salvando...' : 'Salvar Configuração'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </ErrorBoundary>

      {/* MODAL CONFIRMAÇÃO DE SINCRONIZAÇÃO ASAAS */}
      <ErrorBoundary
        inline
        fallbackTitle="Erro no modal de sincronização Asaas"
        fallbackMessage="Não foi possível abrir o modal de sincronização."
      >
        <Dialog open={asaasConfirmSyncOpen} onOpenChange={setAsaasConfirmSyncOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-emerald-600" />
                Sincronizar Clientes com Asaas
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Esta ação enviará todos os clientes cadastrados para o Asaas.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2 text-xs text-slate-600">
              <p>
                O sistema fará a varredura de todos os usuários com papel <strong>Cliente</strong> e
                enviará Nome, CPF/CNPJ, E-mail, Telefone e Endereço para a API do Asaas.
              </p>
              <div className="p-3 bg-amber-50 rounded-md border border-amber-200 text-amber-900">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" /> Regra do Asaas:
                </p>
                <p className="text-[11px] mt-1 leading-relaxed">
                  Clientes sem CPF ou CNPJ cadastrado serão ignorados automaticamente para evitar
                  rejeição na API.
                </p>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setAsaasConfirmSyncOpen(false)}
                disabled={asaasSyncing}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSyncAsaasCustomers}
                disabled={asaasSyncing}
                className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs gap-1.5"
              >
                {asaasSyncing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                {asaasSyncing ? 'Sincronizando clientes...' : 'Confirmar e Sincronizar'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </ErrorBoundary>

      {/* MODAL EMITIR NOTA FISCAL */}
      <ErrorBoundary
        inline
        fallbackTitle="Erro no diálogo de emissão fiscal"
        fallbackMessage="Não foi possível exibir o formulário de emissão de nota fiscal."
      >
        <Dialog open={openEmitDialog} onOpenChange={setOpenEmitDialog}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-blue-900" />
                Emitir Documento Fiscal
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Gere o registro fiscal no sistema. A transmissão direta à SEFAZ depende da conexão
                ativa na aba de serviços.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleEmitInvoice} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Cliente / Tomador do Serviço</Label>
                <Select
                  value={emitForm.client_id || undefined}
                  onValueChange={(val) => setEmitForm({ ...emitForm, client_id: val })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o cliente..." />
                  </SelectTrigger>
                  <SelectContent>
                    {clients
                      .filter((c) => Boolean(c && c.id && String(c.id).trim()))
                      .map((c, index) => {
                        const safeId = (c.id && String(c.id).trim()) || `client-${index}`
                        return (
                          <SelectItem key={safeId} value={safeId}>
                            {c.name || 'Cliente sem nome'} {c.tax_id ? `(${c.tax_id})` : ''}
                          </SelectItem>
                        )
                      })}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Modelo Fiscal</Label>
                  <Select
                    value={emitForm.type || 'NFS-e'}
                    onValueChange={(val: any) => setEmitForm({ ...emitForm, type: val })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NFS-e">NFS-e (Serviços)</SelectItem>
                      <SelectItem value="NF-e">NF-e (Produtos / Mercadorias)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Número / RPS (opcional)</Label>
                  <Input
                    value={emitForm.number}
                    onChange={(e) => setEmitForm({ ...emitForm, number: e.target.value })}
                    placeholder="Ex: 1052"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Valor Total dos Serviços (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  required
                  value={emitForm.value}
                  onChange={(e) => setEmitForm({ ...emitForm, value: e.target.value })}
                  placeholder="0,00"
                />
              </div>

              {/* Aviso visual obrigatório conforme especificação */}
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 space-y-1 text-xs">
                <p className="font-bold flex items-center gap-1.5 text-amber-950">
                  <AlertCircle className="w-4 h-4 text-amber-600" /> Aviso de Envio SEFAZ:
                </p>
                <p className="text-[11px] leading-relaxed">
                  Este registro será criado com status <strong>"Pendente de Envio"</strong>. O envio
                  e transmissão em lote à SEFAZ ou Prefeitura dependem de conectar o serviço com
                  credenciais e certificado na aba <strong>Integrações</strong>.
                </p>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setOpenEmitDialog(false)}
                  className="text-xs"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={emitting}
                  className="bg-blue-900 hover:bg-blue-950 text-white text-xs"
                >
                  {emitting ? 'Registrando...' : 'Registrar Emissão'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </ErrorBoundary>
    </div>
  )
}
export default Integracoes
