import { ConnectionStatus } from '../types/telemetry';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Fixed ISO-like display format: YYYY-MM-DD HH:mm:ss (no locale-dependent month names).
 */
export function formatDateTimeFixed(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

export function formatClockTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatNumber(
  value: number | null | undefined,
  decimals = 1,
  fallback = '—',
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return fallback;
  }
  return value.toFixed(decimals);
}

/**
 * Parses numeric text accepting both comma ("1,5") and dot ("1.5") decimal separators.
 * Returns null if blank or invalid.
 */
export function parseDecimalInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function formatDuration(startIso: string, endIso: string | null, nowMs = Date.now()): string {
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : nowMs;
  if (Number.isNaN(start) || Number.isNaN(end)) return '—';
  const totalSec = Math.max(0, Math.floor((end - start) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`;
}

export function formatRelativeAge(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return 'Never';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Unknown';
  const ageSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (ageSec < 2) return 'Just now';
  if (ageSec < 60) return `${ageSec}s ago`;
  const mins = Math.floor(ageSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

/**
 * Online if newest reading < 15s, Delayed if 15s–60s, Offline after 60s.
 */
export function getConnectionStatus(
  lastSeenIso: string | null | undefined,
  nowMs = Date.now(),
): ConnectionStatus {
  if (!lastSeenIso) return 'offline';
  const ts = new Date(lastSeenIso).getTime();
  if (Number.isNaN(ts)) return 'offline';
  const ageSec = (nowMs - ts) / 1000;
  if (ageSec < 15) return 'online';
  if (ageSec < 60) return 'delayed';
  return 'offline';
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'survey-report'
  );
}
