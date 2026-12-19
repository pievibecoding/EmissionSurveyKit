import {
  Activity,
  ClipboardList,
  FileBarChart2,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BoilerApiClient } from './api/client';
import {
  DEFAULT_GAUGE_RANGES,
  DEFAULT_SETTINGS,
  GAUGE_RANGES_STORAGE_KEY,
  LIVE_WINDOW_MINUTES,
  POLL_INTERVAL_MS,
  SAMPLE_STEP_SECONDS,
  SESSION_AMBIENT_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
} from './config/appConfig';
import { LiveView } from './screens/LiveView';
import { SessionDetailView } from './screens/SessionDetailView';
import { SessionQuickStats, SessionsView } from './screens/SessionsView';
import { SettingsView } from './screens/SettingsView';
import {
  AppSettings,
  CreateSessionPayload,
  GaugeRangeConfig,
  GaugeRangesMap,
  Kit,
  ParameterKey,
  Reading,
  ScreenId,
  SurveySession,
  WakeStatus,
} from './types/telemetry';
import { calculateCombustionEfficiency, normalizeReadings } from './utils/calculations';

function loadStoredSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      limits: {
        ...DEFAULT_SETTINGS.limits,
        ...(parsed.limits ?? {}),
      },
      combustion: {
        ...DEFAULT_SETTINGS.combustion,
        ...(parsed.combustion ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadSessionAmbientMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(SESSION_AMBIENT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function cloneDefaultRanges(): GaugeRangesMap {
  return {
    o2: { ...DEFAULT_GAUGE_RANGES.o2 },
    co2: { ...DEFAULT_GAUGE_RANGES.co2 },
    co: { ...DEFAULT_GAUGE_RANGES.co },
    nox: { ...DEFAULT_GAUGE_RANGES.nox },
    flue_temp: { ...DEFAULT_GAUGE_RANGES.flue_temp },
    fuel_flow: { ...DEFAULT_GAUGE_RANGES.fuel_flow },
  };
}

function loadStoredGaugeRanges(): { data: Record<string, GaugeRangesMap>; persisted: boolean } {
  try {
    const raw = localStorage.getItem(GAUGE_RANGES_STORAGE_KEY);
    if (!raw) return { data: {}, persisted: false };
    const parsed = JSON.parse(raw) as Record<string, GaugeRangesMap>;
    return { data: parsed && typeof parsed === 'object' ? parsed : {}, persisted: true };
  } catch {
    return { data: {}, persisted: false };
  }
}

const NAV_ITEMS: Array<{ id: ScreenId; label: string; icon: typeof Activity }> = [
  { id: 'live', label: 'Live View', icon: Activity },
  { id: 'sessions', label: 'Sessions', icon: ClipboardList },
  { id: 'report', label: 'Report', icon: FileBarChart2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(loadStoredSettings);
  const [sessionAmbientMap, setSessionAmbientMap] = useState<Record<string, number>>(
    loadSessionAmbientMap,
  );
  // Gauge ranges are kept in memory by default unless "Save ranges in this browser" is checked.
  const initialRanges = useMemo(loadStoredGaugeRanges, []);
  const [gaugeRangesByKit, setGaugeRangesByKit] = useState<Record<string, GaugeRangesMap>>(
    initialRanges.data,
  );
  const [persistRanges, setPersistRanges] = useState<boolean>(initialRanges.persisted);
  // Security requirement: X-API-Key is held strictly in memory (never localStorage).
  const [apiKey, setApiKey] = useState<string>('');
  const [screen, setScreen] = useState<ScreenId>('live');
  const [paused, setPaused] = useState<boolean>(false);

  const [kits, setKits] = useState<Kit[]>([]);
  const [selectedKitId, setSelectedKitId] = useState<string>('');
  const [latestReading, setLatestReading] = useState<Reading | null>(null);
  const [historyReadings, setHistoryReadings] = useState<Reading[]>([]);
  const [sessions, setSessions] = useState<SurveySession[]>([]);
  const [quickStatsBySession, setQuickStatsBySession] = useState<
    Record<string, SessionQuickStats>
  >({});

  const [selectedReportSession, setSelectedReportSession] = useState<SurveySession | null>(null);
  const [reportReadings, setReportReadings] = useState<Reading[]>([]);
  const [reportLoading, setReportLoading] = useState<boolean>(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const [liveLoading, setLiveLoading] = useState<boolean>(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [sessionBusy, setSessionBusy] = useState<boolean>(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [wakeStatus, setWakeStatus] = useState<WakeStatus>({
    waking: false,
    attempt: 0,
    elapsedSec: 0,
    maxWaitSec: 60,
    message: '',
  });

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(SESSION_AMBIENT_STORAGE_KEY, JSON.stringify(sessionAmbientMap));
    } catch {
      // ignore storage errors
    }
  }, [sessionAmbientMap]);

  useEffect(() => {
    try {
      if (persistRanges) {
        localStorage.setItem(GAUGE_RANGES_STORAGE_KEY, JSON.stringify(gaugeRangesByKit));
      } else {
        localStorage.removeItem(GAUGE_RANGES_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [persistRanges, gaugeRangesByKit]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  const clientRef = useRef<BoilerApiClient | null>(null);
  if (!clientRef.current) {
    clientRef.current = new BoilerApiClient({
      apiBaseUrl: settings.apiBaseUrl,
      apiKey,
      mockMode: settings.mockMode,
      onWakeStatusChange: setWakeStatus,
    });
  }

  useEffect(() => {
    clientRef.current?.updateConfig({
      apiBaseUrl: settings.apiBaseUrl,
      apiKey,
      mockMode: settings.mockMode,
      onWakeStatusChange: setWakeStatus,
    });
  }, [settings.apiBaseUrl, settings.mockMode, apiKey]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleChangeSessionAmbientTemp = useCallback((sessionId: string, tempC: number | null) => {
    setSessionAmbientMap((prev) => {
      const next = { ...prev };
      if (tempC === null) {
        delete next[sessionId];
      } else {
        next[sessionId] = tempC;
      }
      return next;
    });
  }, []);

  const currentKitRanges: GaugeRangesMap = useMemo(
    () => gaugeRangesByKit[selectedKitId] ?? cloneDefaultRanges(),
    [gaugeRangesByKit, selectedKitId],
  );

  const handleUpdateGaugeRange = useCallback(
    (paramKey: ParameterKey, next: GaugeRangeConfig) => {
      const kitKey = selectedKitId || '__default__';
      setGaugeRangesByKit((prev) => {
        const base = prev[kitKey] ?? cloneDefaultRanges();
        return {
          ...prev,
          [kitKey]: {
            ...base,
            [paramKey]: next,
          },
        };
      });
    },
    [selectedKitId],
  );

  const handleResetGaugeRanges = useCallback(() => {
    const kitKey = selectedKitId || '__default__';
    setGaugeRangesByKit((prev) => ({
      ...prev,
      [kitKey]: cloneDefaultRanges(),
    }));
  }, [selectedKitId]);

  const fetchKits = useCallback(async () => {
    const client = clientRef.current;
    if (!client) return;
    setLiveLoading(true);
    setLiveError(null);
    try {
      const list = await client.getKits();
      setKits(list);
      setSelectedKitId((prev) => {
        if (prev && list.some((k) => k.kit_id === prev)) return prev;
        return list[0]?.kit_id ?? '';
      });
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Unable to reach server.');
    } finally {
      setLiveLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchKits();
  }, [fetchKits, settings.mockMode, settings.apiBaseUrl]);

  const fetchLiveData = useCallback(async (kitId: string, showSpinner = false) => {
    const client = clientRef.current;
    if (!client || !kitId) return;
    if (showSpinner) setLiveLoading(true);
    try {
      const toIso = new Date().toISOString();
      const fromIso = new Date(Date.now() - LIVE_WINDOW_MINUTES * 60_000).toISOString();
      const [latest, history] = await Promise.all([
        client.getLatestReading(kitId),
        client.getReadings(kitId, fromIso, toIso, SAMPLE_STEP_SECONDS),
      ]);

      // Merge latest into history, sorting by ts and dropping duplicate (kit_id + ts)
      const merged = normalizeReadings([...history, latest], kitId);
      const newest = merged.length > 0 ? merged[merged.length - 1] : latest;

      setLatestReading(newest);
      setHistoryReadings(merged);
      setLiveError(null);

      setKits((prev) =>
        prev.map((k) =>
          k.kit_id === kitId ? { ...k, last_seen: newest.ts ?? k.last_seen } : k,
        ),
      );
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Failed to fetch live readings.');
    } finally {
      if (showSpinner) setLiveLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedKitId) return;
    fetchLiveData(selectedKitId, true);
  }, [selectedKitId, fetchLiveData, settings.mockMode, settings.apiBaseUrl]);

  useEffect(() => {
    if (!selectedKitId || paused) return;
    const id = setInterval(() => {
      fetchLiveData(selectedKitId, false);
    }, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [selectedKitId, paused, fetchLiveData]);

  // Fetch sessions AND compute quick stats using the EXACT SAME step as Report screen
  const fetchSessions = useCallback(
    async (kitId: string) => {
      const client = clientRef.current;
      if (!client || !kitId) return;
      try {
        const list = await client.getSessions(kitId);
        setSessions(list);
        setSessionError(null);

        const entries = await Promise.all(
          list.slice(0, 12).map(async (sess) => {
            try {
              const endIso = sess.end_ts ?? new Date().toISOString();
              // Same 4s step used by Report screen so sample counts always match (e.g. 45m = 675)
              const rows = await client.getReadings(
                sess.kit_id ?? kitId,
                sess.start_ts,
                endIso,
                SAMPLE_STEP_SECONDS,
              );
              const ambient = sessionAmbientMap[sess.id] ?? settings.combustion.ambientTempC;
              const combCfg = { ...settings.combustion, ambientTempC: ambient };

              let o2Sum = 0;
              let o2N = 0;
              let coSum = 0;
              let coN = 0;
              let effSum = 0;
              let effN = 0;
              let maxT = -Infinity;

              for (const r of rows) {
                if (r.o2 !== null) {
                  o2Sum += r.o2;
                  o2N++;
                }
                if (r.co !== null) {
                  coSum += r.co;
                  coN++;
                }
                if (r.flue_temp !== null && r.flue_temp > maxT) {
                  maxT = r.flue_temp;
                }
                const eff = calculateCombustionEfficiency(r.flue_temp, r.o2, combCfg);
                if (eff !== null) {
                  effSum += eff;
                  effN++;
                }
              }
              const qs: SessionQuickStats = {
                avgO2: o2N > 0 ? o2Sum / o2N : null,
                avgCo: coN > 0 ? coSum / coN : null,
                maxTemp: maxT > -Infinity ? maxT : null,
                avgEff: effN > 0 ? effSum / effN : null,
                sampleCount: rows.length,
              };
              return [sess.id, qs] as const;
            } catch {
              return null;
            }
          }),
        );

        const map: Record<string, SessionQuickStats> = {};
        for (const item of entries) {
          if (item) map[item[0]] = item[1];
        }
        setQuickStatsBySession(map);
      } catch (err) {
        setSessionError(err instanceof Error ? err.message : 'Unable to load sessions.');
      }
    },
    [settings.combustion, sessionAmbientMap],
  );

  useEffect(() => {
    if (!selectedKitId) return;
    fetchSessions(selectedKitId);
  }, [selectedKitId, fetchSessions, settings.mockMode, settings.apiBaseUrl]);

  const loadReportReadings = useCallback(
    async (session: SurveySession) => {
      const client = clientRef.current;
      if (!client) return;
      setReportLoading(true);
      setReportError(null);
      try {
        const endIso = session.end_ts ?? new Date().toISOString();
        // Exact same 4s base step (API client auto-scales step only if span exceeds ~1500 points)
        const rows = await client.getReadings(
          session.kit_id ?? selectedKitId,
          session.start_ts,
          endIso,
          SAMPLE_STEP_SECONDS,
        );
        setReportReadings(rows);
      } catch (err) {
        setReportError(err instanceof Error ? err.message : 'Failed to load session readings.');
      } finally {
        setReportLoading(false);
      }
    },
    [selectedKitId],
  );

  const handleOpenReport = useCallback(
    (session: SurveySession) => {
      setSelectedReportSession(session);
      setScreen('report');
      loadReportReadings(session);
    },
    [loadReportReadings],
  );

  useEffect(() => {
    if (screen === 'report' && !selectedReportSession && sessions.length > 0) {
      const latest = sessions[0];
      setSelectedReportSession(latest);
      loadReportReadings(latest);
    }
  }, [screen, selectedReportSession, sessions, loadReportReadings]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.end_ts === null) ?? null,
    [sessions],
  );

  const handleStartSession = async (payload: CreateSessionPayload) => {
    const client = clientRef.current;
    if (!client) return;
    setSessionBusy(true);
    setSessionError(null);
    try {
      await client.startSession(payload);
      await fetchSessions(payload.kit_id);
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Failed to start session.');
    } finally {
      setSessionBusy(false);
    }
  };

  const handleStopSession = async (sessionId: string) => {
    const client = clientRef.current;
    if (!client) return;
    setSessionBusy(true);
    setSessionError(null);
    try {
      const stopped = await client.stopSession(sessionId);
      await fetchSessions(selectedKitId);
      if (selectedReportSession?.id === stopped.id) {
        setSelectedReportSession(stopped);
      }
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Failed to stop session.');
    } finally {
      setSessionBusy(false);
    }
  };

  const handleTestConnection = async (): Promise<{ ok: boolean; message: string }> => {
    const client = clientRef.current;
    if (!client) return { ok: false, message: 'Client not initialized.' };
    client.resetConnectionState();
    try {
      const list = await client.getKits();
      return { ok: true, message: `Connected · ${list.length} kit(s) returned.` };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Connection failed.' };
    }
  };

  const handleSwitchToMockMode = () => {
    updateSettings({ mockMode: true });
    setWakeStatus({
      waking: false,
      attempt: 0,
      elapsedSec: 0,
      maxWaitSec: 60,
      message: '',
    });
    setLiveError(null);
  };

  const toggleTheme = () => {
    updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F9] text-[#141923] dark:bg-[#0B0F14] dark:text-[#F1F5F9]">
      {/* Dark Navy Industrial Top Navigation Bar (#1B2A6B) with Red Active Underline (#E31E24) */}
      <header className="sticky top-0 z-30 h-14 bg-[#1B2A6B] text-white border-b border-[#121D4D]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-6">
          {/* Zone 1: Original small red square mark + Brand Wordmark */}
          <button
            type="button"
            onClick={() => setScreen('live')}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 min-w-0"
          >
            <span
              className="h-7 w-7 rounded-sm bg-[#E31E24] text-white font-mono text-xs font-bold inline-flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              ES
            </span>
            <span className="text-sm sm:text-base font-bold tracking-tight truncate">
              Boiler Emission Survey Kit
            </span>
          </button>

          {/* Zone 2: Desktop Single-Line Navigation */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-6 h-full">
            {NAV_ITEMS.map((item) => {
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScreen(item.id)}
                  className={`relative h-full inline-flex items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-white' : 'text-white/75 hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span
                      className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#E31E24]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={settings.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-white/25 bg-white/10 hover:bg-white/20 text-white transition-colors min-h-[38px] min-w-[38px] whitespace-nowrap shrink-0"
          >
            {settings.theme === 'dark' ? (
              <>
                <Sun className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-5 pb-20 md:pb-8">
        {screen === 'live' && (
          <LiveView
            kits={kits}
            selectedKitId={selectedKitId}
            onSelectKit={setSelectedKitId}
            latestReading={latestReading}
            historyReadings={historyReadings}
            activeSession={activeSession}
            settings={settings}
            gaugeRanges={currentKitRanges}
            paused={paused}
            onTogglePause={() => setPaused((prev) => !prev)}
            onManualRefresh={() => fetchLiveData(selectedKitId, true)}
            loading={liveLoading}
            error={liveError}
            wakeStatus={wakeStatus}
            onSwitchToMockMode={handleSwitchToMockMode}
            onOpenSessions={() => setScreen('sessions')}
            nowMs={nowMs}
          />
        )}

        {screen === 'sessions' && (
          <SessionsView
            kits={kits}
            selectedKitId={selectedKitId}
            onSelectKit={setSelectedKitId}
            sessions={sessions}
            activeSession={activeSession}
            quickStatsBySession={quickStatsBySession}
            onStartSession={handleStartSession}
            onStopSession={handleStopSession}
            onViewReport={handleOpenReport}
            settings={settings}
            nowMs={nowMs}
            busy={sessionBusy}
            error={sessionError}
          />
        )}

        {screen === 'report' && (
          <SessionDetailView
            session={selectedReportSession}
            availableSessions={sessions}
            onSelectSession={handleOpenReport}
            kits={kits}
            readings={reportReadings}
            loading={reportLoading}
            error={reportError}
            settings={settings}
            sessionAmbientTempC={
              selectedReportSession ? (sessionAmbientMap[selectedReportSession.id] ?? null) : null
            }
            onChangeSessionAmbientTemp={handleChangeSessionAmbientTemp}
            onBack={() => setScreen('sessions')}
            nowMs={nowMs}
          />
        )}

        {screen === 'settings' && (
          <SettingsView
            settings={settings}
            apiKey={apiKey}
            kits={kits}
            selectedKitId={selectedKitId}
            onSelectKit={setSelectedKitId}
            gaugeRanges={currentKitRanges}
            persistRanges={persistRanges}
            onTogglePersistRanges={setPersistRanges}
            onUpdateGaugeRange={handleUpdateGaugeRange}
            onResetGaugeRanges={handleResetGaugeRanges}
            onUpdateSettings={updateSettings}
            onUpdateApiKey={setApiKey}
            onTestConnection={handleTestConnection}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#121D4D] bg-[#1B2A6B] text-white pb-safe"
      >
        <div className="grid grid-cols-4 h-14">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setScreen(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  active ? 'text-white' : 'text-white/65'
                }`}
              >
                {active && (
                  <span
                    className="absolute top-0 left-3 right-3 h-[2.5px] bg-[#E31E24]"
                    aria-hidden="true"
                  />
                )}
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
