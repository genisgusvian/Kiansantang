import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { resolveAssetUrl } from '../services/api';

interface LogoCitaITBProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  className?: string;
}

const DEFAULT_LOGO_URL = '/logo-cita-itb.png';

export const LogoCitaITB: React.FC<LogoCitaITBProps> = ({
  size = 'md',
  showText = false,
  className = '',
}) => {
  const { identity } = useAuth();
  const logoSrc = resolveAssetUrl(identity.logo_url) || DEFAULT_LOGO_URL;
  const imgClass =
    size === 'sm'
      ? 'h-5 max-w-[96px]'
      : size === 'lg'
      ? 'h-12 max-w-[260px]'
      : 'h-9 max-w-[190px]';
  const wrapPad = size === 'sm' ? 'px-2 py-1 rounded-lg' : size === 'lg' ? 'px-3.5 py-2 rounded-xl' : 'px-2.5 py-1.5 rounded-xl';

  return (
    <div className={`inline-flex items-center gap-2.5 min-w-0 ${className}`}>
      <div
        className={`inline-flex items-center justify-center bg-white/95 border border-slate-200/70 shadow-sm shrink-0 ${wrapPad}`}
        title="CITA ITB — Center for Instrumentation Technology and Automation"
      >
        <img
          src={logoSrc}
          alt="Logo Resmi CITA ITB"
          className={`${imgClass} w-auto object-contain`}
        />
      </div>
      {showText && (
        <div className="leading-tight min-w-0">
          <div className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white truncate">
            {identity.platform_name}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            by {identity.developed_by}
          </div>
        </div>
      )}
    </div>
  );
};
