import { WebSocketServer, WebSocket } from 'ws';
import http from 'http';
import { query } from '../config/database';
import { SESSION_COOKIE_NAME } from '../middleware/auth';
import { RoleCode } from '../types';

interface ClientMeta {
  ws: WebSocket;
  role: RoleCode;
  allowedTurbineIds: string[] | null;
}

class WebSocketHub {
  private wss: WebSocketServer | null = null;
  private clients = new Set<ClientMeta>();

  init(server: http.Server): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', async (ws, req) => {
      try {
        const cookieHeader = req.headers.cookie || '';
        const cookies = Object.fromEntries(
          cookieHeader.split(';').map((c) => {
            const idx = c.indexOf('=');
            if (idx === -1) return ['', ''];
            return [c.slice(0, idx).trim(), decodeURIComponent(c.slice(idx + 1).trim())];
          })
        );
        let queryToken = '';
        if (req.url) {
          try {
            const parsedUrl = new URL(req.url, 'http://localhost');
            queryToken = parsedUrl.searchParams.get('token') || '';
          } catch {
            // ignore malformed url
          }
        }
        const sid = cookies[SESSION_COOKIE_NAME] || queryToken;
        if (!sid) {
          ws.close(4401, 'Unauthorized');
          return;
        }

        const res = await query<{ role_code: RoleCode; allowed_turbine_ids: string[] | null }>(
          `SELECT s.role_code, u.allowed_turbine_ids
           FROM user_sessions s
           LEFT JOIN users u ON u.id = s.user_id
           WHERE s.session_id = $1 AND s.expires_at > NOW()`,
          [sid]
        );

        if (res.rows.length === 0) {
          ws.close(4401, 'Session expired');
          return;
        }

        const meta: ClientMeta = {
          ws,
          role: res.rows[0].role_code,
          allowedTurbineIds: res.rows[0].allowed_turbine_ids,
        };
        this.clients.add(meta);

        ws.send(JSON.stringify({ type: 'connected', role: meta.role, timestamp: new Date().toISOString() }));

        ws.on('close', () => this.clients.delete(meta));
        ws.on('error', () => this.clients.delete(meta));
      } catch {
        ws.close(4500, 'Internal Error');
      }
    });
  }

  broadcastTelemetry(payload: {
    turbine_id: string;
    turbine_code: string;
    guest_visible: boolean;
    data: Record<string, unknown>;
  }): void {
    const serialized = JSON.stringify({ type: 'telemetry', payload: payload.data });
    for (const client of this.clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (client.role === 'guest' && !payload.guest_visible) continue;
      if (
        client.allowedTurbineIds &&
        client.allowedTurbineIds.length > 0 &&
        !client.allowedTurbineIds.includes(payload.turbine_id)
      ) {
        continue;
      }
      client.ws.send(serialized);
    }
  }

  broadcastSystemEvent(type: string, payload: Record<string, unknown>, adminOnly = false): void {
    const serialized = JSON.stringify({ type, payload });
    for (const client of this.clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (adminOnly && client.role !== 'super_admin') continue;
      client.ws.send(serialized);
    }
  }
}

export const wsHub = new WebSocketHub();
