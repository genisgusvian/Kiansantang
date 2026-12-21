export function formatWIB(isoString: string | null | undefined, includeDate = true): string {
  if (!isoString) return 'Belum tersedia';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'N/A';

  const options: Intl.DateTimeFormatOptions = includeDate
    ? {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }
    : {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      };

  return `${new Intl.DateTimeFormat('id-ID', options).format(date)} WIB`;
}

export function formatNum(val: number | null | undefined, digits = 2, suffix = ''): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return `${val.toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}${suffix ? ' ' + suffix : ''}`;
}

export function formatPowerAuto(watts: number | null | undefined): string {
  if (watts === null || watts === undefined || Number.isNaN(watts)) return '—';
  if (Math.abs(watts) >= 1000) {
    return `${(watts / 1000).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kW`;
  }
  return `${watts.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} W`;
}

export function formatEnergyAuto(kwh: number | null | undefined): string {
  if (kwh === null || kwh === undefined || Number.isNaN(kwh)) return '—';
  if (Math.abs(kwh) < 1) {
    return `${(kwh * 1000).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Wh`;
  }
  return `${kwh.toLocaleString('id-ID', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} kWh`;
}
