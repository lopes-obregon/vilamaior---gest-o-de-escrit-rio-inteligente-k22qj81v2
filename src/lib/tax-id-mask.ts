/**
 * Máscara LGPD de CPF/CNPJ (item 10 do mapa 16/12) — UMA fonte para todas as
 * telas de consulta (listagens e detalhes de clientes e contratos).
 *
 * Regras:
 * - Por padrão, TODO documento é exibido mascarado (***.***.XXX-** / **.***.XXX/**-**);
 * - Revelação total apenas por clique explícito do usuário (botão "Revelar");
 * - Cada revelação grava trilha de auditoria (quem, qual documento, quando);
 * - A minuta de contrato IMPRESSA NUNCA é mascarada (documento precisa completo).
 */
import { onlyDigits, formatCpf, formatCnpj } from './document-validator'
import { auditService } from '@/services/audit'

/** Últimos 4 dígitos visíveis (padrão de mercado para CPF/CNPJ mascarado). */
export function maskTaxId(value?: string | null): string {
  const d = onlyDigits(value || '')
  if (d.length === 11) return `***.***.***-${d.slice(-2)}`
  if (d.length === 14) return `**.***.***/****-${d.slice(-2)}`
  if (!d) return ''
  // Documento com formato inesperado: mantém só os 2 últimos dígitos.
  return `••••••••${d.slice(-2)}`
}

/** Mascara, mas preserva a classe de documento (rótulo CPF/CNPJ quando identificável). */
export function maskTaxIdLabeled(value?: string | null): string {
  const d = onlyDigits(value || '')
  if (d.length === 11) return `CPF ***.***.***-${d.slice(-2)}`
  if (d.length === 14) return `CNPJ **.***.***/****-${d.slice(-2)}`
  const masked = maskTaxId(value)
  return masked ? `Doc ${masked}` : ''
}

/**
 * Revela o documento completo com máscara de formatação (CPF/CNPJ) e grava
 * auditoria da revelação. Sempre async: a trilha vai para audit_logs.
 */
export async function revealTaxId(
  value: string | undefined | null,
  context: {
    entityType: 'cliente' | 'contrato' | 'escritorio'
    entityId: string
    entityName?: string
  },
): Promise<string> {
  const d = onlyDigits(value || '')
  const formatted = d.length === 11 ? formatCpf(d) : d.length === 14 ? formatCnpj(d) : value || ''
  try {
    await auditService.logCustomAudit({
      collectionName: context.entityType === 'cliente' ? 'users' : 'contracts',
      recordId: context.entityId || 'desconhecido',
      action: 'view' as never,
      origin: 'web',
      changes: {},
      details:
        `LGPD: documento fiscal revelado por clique (${context.entityType}` +
        `${context.entityName ? ` "${context.entityName}"` : ''}, id ${context.entityId || '—'}).`,
    })
  } catch (err) {
    // Auditoria falhou: NÃO revela (LGPD exige trilha). Mensagem em português.
    console.warn('[tax-id-mask] Falha ao registrar auditoria da revelação:', err)
    throw new Error(
      'Não foi possível registrar a revelação na auditoria. Tente novamente — a exibição completa exige registro em auditoria (LGPD).',
    )
  }
  return formatted
}
