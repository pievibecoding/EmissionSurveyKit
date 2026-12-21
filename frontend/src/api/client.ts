import { MAX_CHART_POINTS, SAMPLE_STEP_SECONDS, SERVER_WAKE_TIMEOUT_MS } from '../config/appConfig';
import {
  CreateSessionPayload,
  Kit,
  Reading,
  SurveySession,
  WakeStatus,
} from '../types/telemetry';
import { downsampleReadings, normalizeReadings } from '../utils/calculations';
import {
  mockCreateSession,
  mockGetKits,
  mockGetLatestReading,
  mockGetReadings,
  mockGetSessions,
  mockStopSession,
} from './mockGenerator';

/**
 * ============================================================================
 * TYPED REST API CLIENT
 * ============================================================================
 * Single file implementing the full backend contract:
 *   - GET  /api/kits
 *   - GET  /api/readings/latest?kit_id=X
 *   - GET  /api/readings?kit_id=X&from=ISO&to=ISO&step=seconds
 *   - GET  /api/sessions?kit_id=X
 *   - POST /api/sessions
 *   - POST /api/sessions/:id/stop
 *
 * Security note: X-API-Key is held strictly in memory by the client and is
 * never written to localStorage or URL query parameters.
 */

export interface ClientConfig {
  apiBaseUrl: string;
  apiKey: string; // in-memory only
  mockMode: boolean;
  onWakeStatusChange?: (status: WakeStatus) => void;
}

const RETRY_DELAY_MS = 3500;
const REQUEST_TIMEOUT_MS = 12_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function isRetryableWakeError(status?: number, err?: unknown): boolean {
  if (status === 502 || status === 503 || status === 504 || status === 429) {
    return true;
  }
  if (err instanceof DOMException && err.name === 'AbortError') {
    return true;
  }
  if (err instanceof TypeError) {
    return true;
  }
  return false;
}

export class BoilerApiClient {
  private hasConnectedOnce = false;
  private config: ClientConfig;

  constructor(config: ClientConfig) {
    this.config = config;
  }

  public updateConfig(next: ClientConfig): void {
    const baseChanged =
      normalizeBaseUrl(next.apiBaseUrl) !== normalizeBaseUrl(this.config.apiBaseUrl);
    const modeChanged = next.mockMode !== this.config.mockMode;
    this.config = next;
    if (baseChanged || modeChanged) {
      this.hasConnectedOnce = false;
    }
  }

  public resetConnectionState(): void {
    this.hasConnectedOnce = false;
  }

  private emitWake(status: WakeStatus): void {
    this.config.onWakeStatusChange?.(status);
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    allowWakeRetry = false,
  ): Promise<T> {
    const baseUrl = normalizeBaseUrl(this.config.apiBaseUrl);
    if (!baseUrl) {
      throw new Error('API_BASE_URL is empty. Configure it in Settings or src/config/appConfig.ts.');
    }

    const url = `${baseUrl}${path}`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers as Record<string, string> | undefined),
    };

    if (this.config.apiKey.trim()) {
      headers['X-API-Key'] = this.config.apiKey.trim();
    }

    const shouldRetryColdStart = allowWakeRetry || !this.hasConnectedOnce;
    const startedAt = Date.now();
    const maxWaitSec = Math.round(SERVER_WAKE_TIMEOUT_MS / 1000);
    let attempt = 0;

    while (true) {
      attempt += 1;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      try {
        const res = await fetch(url, {
          ...init,
          headers,
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (!res.ok) {
          if (shouldRetryColdStart && isRetryableWakeError(res.status)) {
            const elapsedMs = Date.now() - startedAt;
            if (elapsedMs + RETRY_DELAY_MS < SERVER_WAKE_TIMEOUT_MS) {
              this.emitWake({
                waking: true,
                attempt,
                elapsedSec: Math.floor(elapsedMs / 1000),
                maxWaitSec,
                message: 'Waking up server…',
              });
              await sleep(RETRY_DELAY_MS);
              continue;
            }
          }

          let serverMsg = '';
          try {
            const text = await res.text();
            serverMsg = text ? `: ${text.slice(0, 140)}` : '';
          } catch {
            // ignore body read error
          }
          if (res.status === 401 || res.status === 403) {
            throw new Error(`Authentication failed (HTTP ${res.status}). Check X-API-Key in Settings.`);
          }
          throw new Error(`Backend request failed (HTTP ${res.status})${serverMsg}`);
        }

        const data = (await res.json()) as T;
        this.hasConnectedOnce = true;
        this.emitWake({
          waking: false,
          attempt: 0,
          elapsedSec: 0,
          maxWaitSec,
          message: '',
        });
        return data;
      } catch (err) {
        clearTimeout(timeoutId);
        const elapsedMs = Date.now() - startedAt;

        if (
          shouldRetryColdStart &&
          isRetryableWakeError(undefined, err) &&
          elapsedMs + 1000 < SERVER_WAKE_TIMEOUT_MS
        ) {
          this.emitWake({
            waking: true,
            attempt,
            elapsedSec: Math.floor(elapsedMs / 1000),
            maxWaitSec,
            message: 'Waking up server…',
          });
          await sleep(Math.min(RETRY_DELAY_MS, Math.max(500, SERVER_WAKE_TIMEOUT_MS - elapsedMs)));
          continue;
        }

        this.emitWake({
          waking: false,
          attempt: 0,
          elapsedSec: 0,
          maxWaitSec,
          message: '',
        });

        if (err instanceof Error && err.name !== 'AbortError') {
          throw err;
        }
        throw new Error(
          `Server did not respond within ${maxWaitSec}s. Check API_BASE_URL or try Mock Mode.`,
        );
      }
    }
  }

  /** GET /api/kits */
  public async getKits(): Promise<Kit[]> {
    if (this.config.mockMode) {
      return mockGetKits();
    }
    return this.request<Kit[]>('/api/kits', { method: 'GET' }, true);
  }

  /** GET /api/readings/latest?kit_id=X */
  public async getLatestReading(kitId: string): Promise<Reading> {
    if (this.config.mockMode) {
      return mockGetLatestReading(kitId);
    }
    const qs = new URLSearchParams({ kit_id: kitId });
    return this.request<Reading>(`/api/readings/latest?${qs.toString()}`, { method: 'GET' });
  }

  /**
   * GET /api/readings?kit_id=X&from=ISO&to=ISO&step=seconds
   * Automatically caps live-mode queries at ~1500 points via step, and
   * sorts ascending + deduplicates by (kit_id + ts) for out-of-order resilience.
   */
  public async getReadings(
    kitId: string,
    fromIso: string,
    toIso: string,
    stepSec = SAMPLE_STEP_SECONDS,
  ): Promise<Reading[]> {
    if (this.config.mockMode) {
      return mockGetReadings(kitId, fromIso, toIso, stepSec);
    }

    const fromMs = new Date(fromIso).getTime();
    const toMs = new Date(toIso).getTime();
    const spanSec =
      !Number.isNaN(fromMs) && !Number.isNaN(toMs) && toMs > fromMs
        ? Math.floor((toMs - fromMs) / 1000)
        : 0;
    const effectiveStep = Math.max(
      SAMPLE_STEP_SECONDS,
      stepSec,
      spanSec > 0 ? Math.ceil(spanSec / MAX_CHART_POINTS) : SAMPLE_STEP_SECONDS,
    );

    const qs = new URLSearchParams({
      kit_id: kitId,
      from_ts: fromIso,
      to_ts: toIso,
      step: String(effectiveStep),
    });
    const raw = await this.request<Reading[]>(`/api/readings?${qs.toString()}`, { method: 'GET' });
    return downsampleReadings(normalizeReadings(raw, kitId), MAX_CHART_POINTS);
  }

  /** GET /api/sessions?kit_id=X */
  public async getSessions(kitId: string): Promise<SurveySession[]> {
    if (this.config.mockMode) {
      return mockGetSessions(kitId);
    }
    const qs = new URLSearchParams({ kit_id: kitId });
    return this.request<SurveySession[]>(`/api/sessions?${qs.toString()}`, { method: 'GET' });
  }

  /** POST /api/sessions */
  public async startSession(payload: CreateSessionPayload): Promise<SurveySession> {
    if (this.config.mockMode) {
      return mockCreateSession(payload);
    }
    return this.request<SurveySession>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  /** POST /api/sessions/:id/stop */
  public async stopSession(sessionId: string): Promise<SurveySession> {
    if (this.config.mockMode) {
      return mockStopSession(sessionId);
    }
    return this.request<SurveySession>(
      `/api/sessions/${encodeURIComponent(sessionId)}/stop`,
      { method: 'POST' },
    );
  }
}
