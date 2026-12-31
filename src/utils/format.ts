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
    case 'TIME_STOP':
      return { label: 'TIME_STOP · Mất đà', textClass: 'text-amber-300' };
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

export function mainDexLabel(dex: string | null | undefined): string {
  const d = String(dex || '').toLowerCase();
  if (!d) return '—';
  if (d.includes('pumpswap')) return 'PumpSwap';
  if (d.includes('pumpfun') || d === 'pump') return 'Pump.fun';
  if (d.includes('dlmm')) return 'Meteora DLMM';
  if (d.includes('damm')) return 'Meteora DAMM v2';
  if (d.includes('dbc')) return 'Meteora DBC';
  if (d === 'meteora') return 'Meteora';
  if (d.includes('clmm')) return 'Raydium CLMM';
  if (d.includes('launchlab')) return 'Raydium LaunchLab';
  if (d.includes('cpmm')) return 'Raydium CPMM';
  if (d.includes('raydium')) return 'Raydium';
  if (d.includes('orca')) return 'Orca';
  return dex || '—';
}

export function assessMainFlow(m: {
  vol5m?: number;
  vol1h: number;
  liqUsd: number;
  bs: number;
  buys5m?: number;
  sells5m?: number;
  volAccel?: number | null;
  chg5m: number;
}): { label: string; short: string; cls: string; note: string } {
  const accel =
    m.volAccel != null
      ? m.volAccel
      : m.vol5m != null && m.vol1h > 0
        ? m.vol5m / (m.vol1h / 12)
        : null;
  const bs5m =
    m.buys5m != null && m.sells5m != null
      ? m.sells5m > 0
        ? m.buys5m / m.sells5m
        : m.buys5m > 0
          ? 2
          : null
      : null;
  const turnover = m.liqUsd > 0 ? m.vol1h / m.liqUsd : 0;

  let pts = 0;
  if (accel != null) {
    if (accel >= 1.35) pts += 2;
    else if (accel >= 0.8) pts += 1;
    else if (accel < 0.45) pts -= 2;
    else pts -= 1;
  }
  if (bs5m != null) {
    if (bs5m >= 1.15) pts += 2;
    else if (bs5m >= 0.9) pts += 1;
    else if (bs5m < 0.65) pts -= 2;
    else pts -= 1;
  } else {
    if (m.bs >= 1.15) pts += 1;
    else if (m.bs < 0.75) pts -= 1;
  }
  if (turnover >= 1.0) pts += 1;
  else if (turnover < 0.15) pts -= 1;
  if (m.chg5m <= -12) pts -= 1;

  if (pts >= 2) {
    return {
      label: 'Dòng tiền pool chính khỏe',
      short: 'Tiền khỏe',
      cls: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
      note: 'Volume 5p và lực mua đang giữ nhịp tốt so với 1h.',
    };
  }
  if (pts <= -2) {
    return {
      label: 'Dòng tiền pool chính yếu / đang nguội',
      short: 'Tiền yếu',
      cls: 'text-rose-300 border-rose-500/30 bg-rose-500/10',
      note: 'Volume 5p tụt hoặc lực bán đang áp đảo ở pool chính.',
    };
  }
  return {
    label: 'Dòng tiền pool chính trung tính',
    short: 'Trung tính',
    cls: 'text-amber-200 border-amber-500/30 bg-amber-500/10',
    note: 'Thanh khoản còn hoạt động, cần theo dõi thêm nhịp mua 5p.',
  };
}

export function revivalStageMeta(stage: 'BASE' | 'EARLY' | 'MOMENTUM' | 'EXTENDED' | 'DUMPING'): {
  label: string;
  textClass: string;
  badgeClass: string;
} {
  switch (stage) {
    case 'EARLY':
      return {
        label: 'Chớm bật',
        textClass: 'text-emerald-300',
        badgeClass: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
      };
    case 'BASE':
      return {
        label: 'Đang tích lũy',
        textClass: 'text-sky-300',
        badgeClass: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
      };
    case 'MOMENTUM':
      return {
        label: 'Đang chạy',
        textClass: 'text-amber-300',
        badgeClass: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
      };
    case 'DUMPING':
      return {
        label: 'Đang xả',
        textClass: 'text-rose-400',
        badgeClass: 'text-rose-400 border-rose-500/45 bg-rose-500/15',
      };
    default:
      return {
        label: 'Đã bay xa',
        textClass: 'text-rose-300',
        badgeClass: 'text-rose-300 border-rose-500/40 bg-rose-500/10',
      };
  }
}

export function estimateSafeTradeSize(liqUsd: number | null | undefined): {
  safeUsd: number;
  maxUsd: number;
  lowLiquidity: boolean;
} | null {
  if (liqUsd == null || !Number.isFinite(liqUsd) || liqUsd <= 0) return null;
  // Constant-product AMM: side reserve ≈ LP/2, so ~1% price impact ≈ LP * 0.005, ~2% ≈ LP * 0.01
  const safeUsd = Math.max(10, Math.round(liqUsd * 0.005));
  const maxUsd = Math.max(20, Math.round(liqUsd * 0.01));
  return { safeUsd, maxUsd, lowLiquidity: liqUsd < 15000 };
}

export function assessBotVolume(m: {
  vol5m?: number;
  buys5m?: number;
  sells5m?: number;
  chg5m?: number;
}): {
  level: 'ORGANIC' | 'MIXED' | 'BOT_LIKELY';
  label: string;
  avgTradeUsd5m: number | null;
  cls: string;
  note: string;
} {
  const vol5m = m.vol5m ?? 0;
  const buys5m = m.buys5m ?? 0;
  const sells5m = m.sells5m ?? 0;
  const chg5m = m.chg5m ?? 0;
  const tx5m = buys5m + sells5m;
  const avgTradeUsd5m = tx5m > 0 && vol5m > 0 ? vol5m / tx5m : null;
  const balanceRatio = tx5m > 0 ? Math.min(buys5m, sells5m) / Math.max(buys5m, sells5m, 1) : 0;

  if (
    (tx5m >= 6 && balanceRatio >= 0.78 && vol5m >= 500 && avgTradeUsd5m != null && avgTradeUsd5m >= 120) ||
    (tx5m >= 12 && Math.abs(chg5m) <= 2.5 && vol5m >= 1500)
  ) {
    return {
      level: 'BOT_LIKELY',
      label: 'Nghi vol bot / đảo nhanh',
      avgTradeUsd5m,
      cls: 'text-rose-300 border-rose-500/35 bg-rose-500/10',
      note: 'Mua/Bán 5p gần cân bằng với volume lớn — dễ có bot scalper/bump đảo tay.',
    };
  }
  if (tx5m >= 8 && balanceRatio >= 0.65 && Math.abs(chg5m) <= 4) {
    return {
      level: 'MIXED',
      label: 'Vol 2 chiều đan xen',
      avgTradeUsd5m,
      cls: 'text-amber-200 border-amber-500/30 bg-amber-500/10',
      note: 'Nhịp mua/bán 5p giằng co, nên chờ nến bứt rõ hướng.',
    };
  }
  return {
    level: 'ORGANIC',
    label: 'Dòng tiền sạch',
    avgTradeUsd5m,
    cls: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
    note: 'Chưa thấy dấu hiệu bot đảo vol bất thường ở khung 5p.',
  };
}

export function paperStatusMeta(status: string): { label: string; cls: string } {
  switch (status) {
    case 'WIN_TP':
      return { label: 'Chốt TP', cls: 'text-emerald-300' };
    case 'WIN_TRAIL':
      return { label: 'Trailing lãi', cls: 'text-emerald-400' };
    case 'LOSS_SL':
      return { label: 'Chạm SL', cls: 'text-rose-400' };
    case 'TIME_STOP':
      return { label: 'Mất đà (Time-stop)', cls: 'text-amber-300' };
    default:
      return { label: 'Đang mở', cls: 'text-sky-300' };
  }
}
