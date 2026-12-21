import { Request } from 'express';
import { query } from '../config/database';

export async function logAudit(
  req: Request | null,
  action: string,
  resource: string,
  resourceId: string | null = null,
  details: Record<string, unknown> = {}
): Promise<void> {
  try {
    await query(
      `INSERT INTO audit_logs (user_id, username, role_code, action, resource, resource_id, details, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)`,
      [
        req?.user?.id || null,
        req?.user?.username || 'system',
        req?.user?.role || 'system',
        action,
        resource,
        resourceId,
        JSON.stringify(details),
        req?.ip || null,
        req?.headers?.['user-agent'] || null,
      ]
    );
  } catch (err) {
    console.error('[Audit] Failed to record audit log:', err);
  }
}
