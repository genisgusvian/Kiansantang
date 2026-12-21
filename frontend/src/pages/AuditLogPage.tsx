import React, { useEffect, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { apiRequest } from '../services/api';
import { formatWIB } from '../utils/format';

interface AuditRow {
  id: number;
  username: string;
  role_code: string;
  action: string;
  resource: string;
  resource_id: string | null;
  ip_address: string | null;
  created_at: string;
}

export const AuditLogPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditRow[]>([]);

  useEffect(() => {
    apiRequest<{ logs: AuditRow[] }>('/audit').then((r) => setLogs(r.logs)).catch(() => {});
  }, []);

  return (
    <div className="p-4 lg:p-6 pb-24 md:pb-8 max-w-[1400px] mx-auto space-y-5">
      <div>
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <ScrollText className="w-5 h-5 text-appleBlue" /> Audit Log Aktivitas Sistem
        </h2>
        <p className="text-xs text-slate-400">Catatan keamanan login, perubahan konfigurasi, ekspor data, dan manajemen turbin.</p>
      </div>

      <div className="glass-card overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="border-b border-white/10 text-[11px] uppercase text-slate-400">
            <tr>
              <th className="p-3">Waktu (WIB)</th>
              <th className="p-3">Pengguna</th>
              <th className="p-3">Role</th>
              <th className="p-3">Aksi</th>
              <th className="p-3">Resource</th>
              <th className="p-3">IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {logs.map((l) => (
              <tr key={l.id} className="hover:bg-white/5">
                <td className="p-3 tabular-nums">{formatWIB(l.created_at)}</td>
                <td className="p-3 font-mono font-semibold">{l.username}</td>
                <td className="p-3 text-slate-400">{l.role_code}</td>
                <td className="p-3 text-windCyan font-mono">{l.action}</td>
                <td className="p-3">{l.resource} {l.resource_id ? `(${l.resource_id})` : ''}</td>
                <td className="p-3 font-mono text-slate-400">{l.ip_address || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
