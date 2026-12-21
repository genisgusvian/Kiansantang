import { query } from '../config/database';
import { wsHub } from './websocketService';

export type Severity = 'info' | 'normal' | 'warning' | 'critical';

const recentAlertCache = new Map<string, number>();
const COOLDOWN_MS = 60_000; // Cegah spam notifikasi identik dalam 60 detik

export async function createNotification(params: {
  turbineId?: string | null;
  severity: Severity;
  category: string;
  title: string;
  message: string;
  isDemo?: boolean;
  dedupKey?: string;
}): Promise<void> {
  if (params.dedupKey) {
    const last = recentAlertCache.get(params.dedupKey) || 0;
    if (Date.now() - last < COOLDOWN_MS) return;
    recentAlertCache.set(params.dedupKey, Date.now());
  }

  try {
    const res = await query(
      `INSERT INTO notifications (turbine_id, severity, category, title, message, is_demo)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, turbine_id, severity, category, title, message, is_read, is_demo, created_at`,
      [
        params.turbineId || null,
        params.severity,
        params.category,
        params.title,
        params.message,
        Boolean(params.isDemo),
      ]
    );
    if (res.rows[0]) {
      wsHub.broadcastSystemEvent('notification', res.rows[0]);
    }
  } catch (err) {
    console.error('[Notifications] Insert error:', err);
  }
}
