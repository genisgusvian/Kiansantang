import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface CircularGaugeProps {
  label: string;
  value: number | null | undefined;
  previousValue?: number | null;
  unit: string;
  min?: number;
  max: number;
  warningThreshold?: number;
  criticalThreshold?: number;
  accentColor?: string;
  digits?: number;
  lastUpdated?: string | null;
}

export const CircularGauge: React.FC<CircularGaugeProps> = ({
  label,
  value,
  previousValue,
  unit,
  min = 0,
  max,
  warningThreshold,
  criticalThreshold,
  accentColor = '#007AFF',
  digits = 1,
}) => {
  const unavailable = value === null || value === undefined || Number.isNaN(value);
  const clamped = unavailable ? 0 : Math.min(Math.max((value - min) / Math.max(max - min, 0.0001), 0), 1);

  let strokeColor = accentColor;
  if (!unavailable) {
    if (criticalThreshold !== undefined && value >= criticalThreshold) strokeColor = '#FF453A';
    else if (warningThreshold !== undefined && value >= warningThreshold) strokeColor = '#FF9F0A';
  }

  let trend: 'up' | 'down' | 'flat' = 'flat';
  if (!unavailable && previousValue !== null && previousValue !== undefined) {
    if (value - previousValue > 0.05) trend = 'up';
    else if (previousValue - value > 0.05) trend = 'down';
  }

  return (
    <div className="glass-card p-4 flex flex-col items-center justify-between transition hover:border-appleBlue/35">
      <div className="w-full flex items-center justify-between mb-1">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">{label}</span>
        {!unavailable && (
          <span
            className={`inline-flex items-center text-[10px] font-medium ${
              trend === 'up' ? 'text-sysGreen' : trend === 'down' ? 'text-warnAmber' : 'text-slate-400'
            }`}
          >
            {trend === 'up' ? (
              <TrendingUp className="w-3.5 h-3.5" />
            ) : trend === 'down' ? (
              <TrendingDown className="w-3.5 h-3.5" />
            ) : (
              <Minus className="w-3 h-3" />
            )}
          </span>
        )}
      </div>

      <svg viewBox="0 0 160 112" className="w-full max-w-[175px]">
        <path
          d="M 20 92 A 60 60 0 1 1 140 92"
          fill="none"
          stroke="currentColor"
          className="text-slate-300/35 dark:text-white/10"
          strokeWidth="11"
          strokeLinecap="round"
        />
        {!unavailable && (
          <path
            d="M 20 92 A 60 60 0 1 1 140 92"
            fill="none"
            stroke={strokeColor}
            strokeWidth="11"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${(clamped * 100).toFixed(2)} 100`}
            style={{ transition: 'stroke-dasharray 550ms cubic-bezier(0.22, 1, 0.36, 1), stroke 300ms ease' }}
          />
        )}
        <text
          x="80"
          y="66"
          textAnchor="middle"
          className="fill-slate-900 dark:fill-white font-semibold tabular-nums"
          fontSize={unavailable ? '18' : '24'}
        >
          {unavailable
            ? '—'
            : value.toLocaleString('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits })}
        </text>
        <text x="80" y="84" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400" fontSize="11">
          {unavailable ? 'Belum ada data' : unit}
        </text>
      </svg>

      <div className="w-full flex items-center justify-between text-[10px] text-slate-400 tabular-nums mt-1">
        <span>{min}</span>
        <span>Max {max} {unit}</span>
      </div>
    </div>
  );
};
