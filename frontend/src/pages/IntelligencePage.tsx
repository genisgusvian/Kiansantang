import React, { useEffect, useState } from 'react';
import { Brain, AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import { apiRequest } from '../services/api';
import { formatWIB } from '../utils/format';

interface IntelSummary {
  turbine_id: string;
  turbine_code: string;
  turbine_name: string;
  classification: string;
  summary_id: string;
  recommendations: string[];
}

interface AnomalyRow {
  id: string;
  turbine_code: string;
  turbine_name: string;
  detected_at: string;
  anomaly_type: string;
  severity: string;
  description: string;
  recommendation: string | null;
  detection_source: string;
}

export const IntelligencePage: React.FC = () => {
  const [summaries, setSummaries] = useState<IntelSummary[]>([]);
  const [anomalies, setAnomalies] = useState<AnomalyRow[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ summaries: IntelSummary[]; anomalies: AnomalyRow[] }>('/analytics/intelligence');
      setSummaries(res.summaries);
      setAnomalies(res.anomalies);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="p-4 lg:p-6 pb-24 md:pb-8 max-w-[1500px] mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Brain className="w-5 h-5 text-appleBlue" /> KIANSANTANG Intelligence
          </h2>
          <p className="text-xs text-slate-400">
            Analisis otomatis berbasis aturan statistik & integrasi layanan inferensi Support Vector Machine (SVM) Python.
          </p>
        </div>
        <button onClick={load} disabled={loading} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-appleBlue text-white text-xs font-semibold">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Perbarui Analisis
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {summaries.map((s) => {
          const badge =
            s.classification === 'Optimal'
              ? 'bg-sysGreen/15 text-sysGreen'
              : s.classification === 'Inefficient'
              ? 'bg-warnAmber/15 text-warnAmber'
              : s.classification === 'Anomaly' || s.classification === 'Offline'
              ? 'bg-critRed/15 text-critRed'
              : 'bg-slate-500/20 text-slate-300';
          return (
            <div key={s.turbine_id} className="glass-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">{s.turbine_name}</h3>
                  <div className="text-[11px] font-mono text-appleBlue">{s.turbine_code}</div>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${badge}`}>
                  {s.classification}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{s.summary_id}</p>
              <div className="pt-2 border-t border-white/10">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">Rekomendasi Pemeriksaan</div>
                <ul className="space-y-1 text-xs text-slate-400">
                  {s.recommendations.map((r, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-windCyan mt-0.5 shrink-0" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })}
      </div>

      {anomalies.length > 0 && (
        <div className="glass-card p-5 space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-warnAmber" /> Riwayat Indikasi Anomali (Perlu Verifikasi Lapangan)
          </h3>
          <div className="space-y-2">
            {anomalies.map((a) => (
              <div key={a.id} className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">
                    {a.turbine_code} · <span className="text-warnAmber">{a.anomaly_type}</span> ({a.detection_source})
                  </div>
                  <div className="text-slate-400 mt-0.5">{a.recommendation || a.description}</div>
                </div>
                <div className="text-[11px] text-slate-400 shrink-0">{formatWIB(a.detected_at)}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
