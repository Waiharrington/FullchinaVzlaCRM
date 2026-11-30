import { client, fetchRows } from './client'
import type { AuditLog, SystemActivityLog } from './types'

export async function getAuditLogs(limit = 200, allPages = false): Promise<AuditLog[]> {
  const rows = await fetchRows(() => {
  const query = client()
  .from('audit_logs')
  .select('id,occurred_at,actor_name,module,action,details,severity')
  .order('occurred_at', { ascending: false })
  .limit(allPages ? 500 : limit)
    return query
  }, allPages)
  return rows.map((r) => ({
    id: r.id as string,
    occurredAt: r.occurred_at as string,
    actorName: r.actor_name as string,
    module: r.module as string,
    action: r.action as string,
    details: (r.details as string) ?? null,
    severity: r.severity as AuditLog['severity'],
  }))
}

/** El ingreso con PIN deja registros técnicos que no son cambios del negocio. */
const TECHNICAL_TABLES = ['pin_credentials', 'pin_rate_limits']

export async function getSystemActivityLogs(offset = 0, limit = 100, range: { from?: string; to?: string } = {}): Promise<SystemActivityLog[]> {
  let query = client()
    .from('system_activity_logs')
    .select('id,occurred_at,actor_name,module,action,entity_table,entity_id,entity_label,changed_fields,changes,context')
    .not('entity_table', 'in', `(${TECHNICAL_TABLES.join(',')})`)
    // De los avisos de envío por WhatsApp solo interesan los que fallan.
    .or('entity_table.neq.whatsapp_messages,action.neq.UPDATE,context->>status.eq.failed')
  if (range.from) query = query.gte('occurred_at', range.from)
  if (range.to) query = query.lt('occurred_at', range.to)

  const { data, error } = await query
    .order('occurred_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + limit - 1)

  if (error) throw error
  return ((data ?? []) as Record<string, unknown>[]).map(row => ({
    id: String(row.id),
    occurredAt: String(row.occurred_at),
    actorName: String(row.actor_name ?? 'Sistema'),
    module: String(row.module ?? 'Sistema'),
    action: row.action as SystemActivityLog['action'],
    entityTable: String(row.entity_table),
    entityId: row.entity_id == null ? null : String(row.entity_id),
    entityLabel: row.entity_label == null ? null : String(row.entity_label),
    changedFields: Array.isArray(row.changed_fields) ? row.changed_fields.map(String) : [],
    changes: row.changes && typeof row.changes === 'object' ? row.changes as SystemActivityLog['changes'] : {},
    context: row.context && typeof row.context === 'object' ? row.context as SystemActivityLog['context'] : {},
  }))
}

// --- Helpers -----------------------------------------------------------------

// --- Proveedores -------------------------------------------------------------

