import type { SignalStatus } from '../types/wall';

export function fmtUsd(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toFixed(0)}`;
}

export function fmtPrice(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (v === 0) return '0';
  if (v >= 1) return v.toFixed(4);
  if (v >= 0.001) return v.toFixed(6);
  return v.toExponential(3);
}

export function fmtPct(v: number | null | undefined, plus = false): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const sign = plus && v > 0 ? '+' : '';
  return `${sign}${v.toFixed(1)}%`;
}

export function shortAddr(addr: string | null | undefined): string {
  if (!addr) return '—';
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 5)}…${addr.slice(-4)}`;
}

export function fmtAgeMin(ageMin: number | null | undefined): string {
  if (ageMin == null || !Number.isFinite(ageMin)) return '—';
  if (ageMin < 60) return `${Math.round(ageMin)}p`;
  const h = ageMin / 60;
  if (h < 24) return `${h.toFixed(1)}h`;
  return `${(h / 24).toFixed(1)}d`;
}

export function fmtRelativeTime(isoOrMs: string | number | null | undefined): string {
  if (!isoOrMs) return 'Chưa có';
  const ms = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ms)) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s trước`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}p trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h trước`;
  return `${Math.floor(diffHour / 24)}d trước`;
}

export function statusMeta(status: SignalStatus | string): {
  label: string;
  textClass: string;
} {
  switch (status) {
    case 'SIGNAL':
      return { label: 'SIGNAL · Đạt chuẩn', textClass: 'text-emerald-400' };
    case 'WATCH':
      return { label: 'WATCH · Theo dõi', textClass: 'text-amber-400' };
    case 'WALL_EATEN':
      return { label: 'WALL_EATEN · Ăn tường', textClass: 'text-emerald-300' };
    case 'NEAR_FRONT':
      return { label: 'NEAR_FRONT · Sát mép tường', textClass: 'text-amber-300' };
    case 'WALL_PULLED':
      return { label: 'WALL_PULLED · Rút tường', textClass: 'text-rose-400' };
    case 'STOP_ZONE':
      return { label: 'STOP_ZONE · Chạm SL', textClass: 'text-rose-400' };
    case 'EXPIRED':
      return { label: 'EXPIRED · Hết hạn', textClass: 'text-slate-400' };
    default:
      return { label: 'SKIP · Loại', textClass: 'text-slate-400' };
  }
}

export function debotUrl(mint: string): string {
  return `https://debot.ai/token/solana/${encodeURIComponent(mint)}`;
}

export function debotWalletUrl(owner: string): string {
  return `https://debot.ai/address/solana/${encodeURIComponent(owner)}`;
}

export function fmtTimeRemaining(expiresAtIso: string | null | undefined): string {
  if (!expiresAtIso) return '3 ngày';
  const ms = Date.parse(expiresAtIso) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return 'Sắp hết hạn';
  const totalMin = Math.floor(ms / 60000);
  if (totalMin < 60) return `Còn ${Math.max(1, totalMin)}p`;
  const totalHours = Math.floor(totalMin / 60);
  if (totalHours < 24) return `Còn ${totalHours}h`;
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `Còn ${days}n ${remHours}h` : `Còn ${days}n`;
}
