import { MAX_CHART_POINTS, SAMPLE_STEP_SECONDS } from '../config/appConfig';
import { CreateSessionPayload, Kit, Reading, SurveySession } from '../types/telemetry';
import { downsampleReadings, normalizeReadings } from '../utils/calculations';

/**
 * ============================================================================
 * SINGLE-FILE MOCK DATA GENERATOR
 * ============================================================================
 * Produces realistic boiler flue-gas telemetry at 4-second resolution so a
 * 45-minute session yields ~675 samples consistently across Sessions and Report.
 */

interface KitProfile {
  kit_id: string;
  name: string;
  baseO2: number;
  baseCo: number;
  baseNox: number;
  baseFlueTemp: number;
  baseFuelFlow: number;
  offsetMs: number;
  dropoutRate: number;
  spikePhase: number;
}

const KIT_PROFILES: KitProfile[] = [
  {
    kit_id: 'KIT-01',
    name: 'Boiler House A - Main Stack',
    baseO2: 3.8,
    baseCo: 58,
    baseNox: 52,
    baseFlueTemp: 186,
    baseFuelFlow: 295,
    offsetMs: 1_500, // Online (< 15s)
    dropoutRate: 0.02,
    spikePhase: 0.4,
  },
  {
    kit_id: 'KIT-02',
    name: 'Utility Annex - Aux Boiler',
    baseO2: 5.4,
    baseCo: 112,
    baseNox: 68,
    baseFlueTemp: 218,
    baseFuelFlow: 182,
    offsetMs: 28_000, // Data delayed (15s-60s)
    dropoutRate: 0.06,
    spikePhase: 1.7,
  },
  {
    kit_id: 'KIT-03',
    name: 'Standby Unit - Reserve Stack',
    baseO2: 4.5,
    baseCo: 42,
    baseNox: 44,
    baseFlueTemp: 162,
    baseFuelFlow: 145,
    offsetMs: 14 * 60_000, // Offline (> 60s)
    dropoutRate: 0.04,
    spikePhase: 2.9,
  },
];

function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x) - 0.5;
}

function roundTo(val: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}

function getProfile(kitId: string): KitProfile {
  return KIT_PROFILES.find((k) => k.kit_id === kitId) ?? KIT_PROFILES[0];
}

function synthesizeReading(kitId: string, timestampMs: number): Reading {
  const p = getProfile(kitId);
  const tSec = timestampMs / 1000;
  const seed = Math.floor(tSec / SAMPLE_STEP_SECONDS) + kitId.charCodeAt(kitId.length - 1) * 1000;

  const loadCycle = Math.sin(tSec / 38 + p.spikePhase) * 0.5 + Math.sin(tSec / 170) * 0.35;
  const transientWindow = Math.sin(tSec / 95 + p.spikePhase * 1.4);
  const coSpike = transientWindow > 0.84 ? (transientWindow - 0.84) * 760 : 0;

  const rawO2 = Math.max(
    0.8,
    Math.min(18.5, p.baseO2 - loadCycle * 0.85 + seededNoise(seed + 1) * 0.45),
  );
  const rawCo2 = Math.max(
    1.2,
    Math.min(14.0, 11.8 * (1 - rawO2 / 20.9) + seededNoise(seed + 2) * 0.16),
  );
  const rawCo = Math.max(
    4,
    p.baseCo + coSpike + (rawO2 < 2.8 ? 45 : 0) + seededNoise(seed + 3) * 18,
  );
  const rawNox = Math.max(
    8,
    p.baseNox + loadCycle * 11 + (rawO2 > 5.0 ? 8 : 0) + seededNoise(seed + 4) * 6,
  );
  const rawTemp = Math.max(
    85,
    p.baseFlueTemp + loadCycle * 14 + (rawO2 - p.baseO2) * 4.5 + seededNoise(seed + 5) * 3.2,
  );
  const rawFuel = Math.max(
    45,
    p.baseFuelFlow + loadCycle * 42 + seededNoise(seed + 6) * 8,
  );

  const dropRoll = Math.abs(seededNoise(seed + 19)) * 2;
  const o2 = dropRoll < p.dropoutRate * 0.35 ? null : roundTo(rawO2, 2);
  const co =
    dropRoll >= p.dropoutRate * 0.35 && dropRoll < p.dropoutRate * 0.9
      ? null
      : roundTo(rawCo, 0);
  const co2 = o2 === null ? null : roundTo(rawCo2, 2);
  const nox =
    dropRoll >= p.dropoutRate * 0.9 && dropRoll < p.dropoutRate * 1.35
      ? null
      : roundTo(rawNox, 0);
  const flue_temp = roundTo(rawTemp, 1);
  const fuel_flow =
    dropRoll >= p.dropoutRate * 1.35 && dropRoll < p.dropoutRate * 1.65
      ? null
      : roundTo(rawFuel, 1);

  return {
    kit_id: p.kit_id,
    ts: new Date(timestampMs).toISOString(),
    o2,
    co,
    co2,
    nox,
    flue_temp,
    fuel_flow,
  };
}

function buildInitialSessions(): SurveySession[] {
  // Snap baseline to 4s grid so sample counts stay exact and stable
  const now = Math.floor(Date.now() / 4000) * 4000;
  const min = 60_000;
  const hr = 3_600_000;

  return [
    {
      id: 'sess-1042',
      kit_id: 'KIT-01',
      name: 'Morning High-Fire Baseline',
      site: 'Northgate Steam Plant',
      boiler: 'B-01 Cleaver-Brooks 600HP',
      start_ts: new Date(now - 3 * hr - 25 * min).toISOString(),
      end_ts: new Date(now - 2 * hr - 40 * min).toISOString(), // exactly 45 min = 675 samples
      notes: 'Natural gas steady load at 82% firing rate. Burner damper verified prior to sampling.',
    },
    {
      id: 'sess-1039',
      kit_id: 'KIT-01',
      name: 'Post-Tune Low-NOx Check',
      site: 'Northgate Steam Plant',
      boiler: 'B-01 Cleaver-Brooks 600HP',
      start_ts: new Date(now - 26 * hr).toISOString(),
      end_ts: new Date(now - 25 * hr - 15 * min).toISOString(), // exactly 45 min = 675 samples
      notes: 'Follow-up after O2 trim linkage recalibration. Ambient temp 24 C, barometric 101.2 kPa.',
    },
    {
      id: 'sess-1034',
      kit_id: 'KIT-02',
      name: 'Quarterly Stack Check',
      site: 'East Annex Facility',
      boiler: 'AUX-02 Firetube 300HP',
      start_ts: new Date(now - 5 * hr).toISOString(),
      end_ts: new Date(now - 4 * hr - 15 * min).toISOString(), // exactly 45 min = 675 samples
      notes: 'Brief CO excursion observed during steam header demand ramp. Probe filter replaced after run.',
    },
    {
      id: 'sess-1028',
      kit_id: 'KIT-03',
      name: 'Cold Standby Verification',
      site: 'Westside Utility Block',
      boiler: 'RES-03 Watertube 450HP',
      start_ts: new Date(now - 48 * hr).toISOString(),
      end_ts: new Date(now - 47 * hr - 20 * min).toISOString(), // 40 min = 600 samples
      notes: 'Warm-up and steady-state check prior to seasonal switchover.',
    },
  ];
}

let mockSessions: SurveySession[] = buildInitialSessions();
let sessionSeq = 1043;

export function mockGetKits(): Kit[] {
  const now = Date.now();
  return KIT_PROFILES.map((p) => ({
    kit_id: p.kit_id,
    name: p.name,
    last_seen: new Date(now - p.offsetMs).toISOString(),
  }));
}

export function mockGetLatestReading(kitId: string): Reading {
  const p = getProfile(kitId);
  const tsMs = Date.now() - p.offsetMs;
  const bucketMs = Math.floor(tsMs / (SAMPLE_STEP_SECONDS * 1000)) * (SAMPLE_STEP_SECONDS * 1000);
  return synthesizeReading(p.kit_id, bucketMs);
}

export function mockGetReadings(
  kitId: string,
  fromIso: string,
  toIso: string,
  stepSec = SAMPLE_STEP_SECONDS,
): Reading[] {
  const p = getProfile(kitId);
  const fromMs = new Date(fromIso).getTime();
  const toMs = Math.min(new Date(toIso).getTime(), Date.now() - Math.min(p.offsetMs, 1000));
  if (Number.isNaN(fromMs) || Number.isNaN(toMs) || fromMs >= toMs) {
    return [];
  }

  const baseStepMs = Math.max(SAMPLE_STEP_SECONDS, stepSec) * 1000;
  // Generate exact 4s-grid (or requested step) readings, using [from, to) so 45m @ 4s = 675 samples
  const rawReadings: Reading[] = [];
  const start = Math.ceil(fromMs / baseStepMs) * baseStepMs;
  for (let t = start; t < toMs; t += baseStepMs) {
    rawReadings.push(synthesizeReading(p.kit_id, t));
  }

  const normalized = normalizeReadings(rawReadings, p.kit_id);
  return downsampleReadings(normalized, MAX_CHART_POINTS);
}

export function mockGetSessions(kitId: string): SurveySession[] {
  return mockSessions
    .filter((s) => !kitId || s.kit_id === kitId)
    .sort((a, b) => new Date(b.start_ts).getTime() - new Date(a.start_ts).getTime())
    .map((s) => ({ ...s }));
}

export function mockCreateSession(payload: CreateSessionPayload): SurveySession {
  const nowIso = new Date().toISOString();
  mockSessions = mockSessions.map((s) =>
    s.kit_id === payload.kit_id && s.end_ts === null ? { ...s, end_ts: nowIso } : s,
  );

  const created: SurveySession = {
    id: `sess-${sessionSeq++}`,
    kit_id: payload.kit_id,
    name: payload.name.trim(),
    site: payload.site.trim(),
    boiler: payload.boiler.trim(),
    start_ts: nowIso,
    end_ts: null,
    notes: payload.notes.trim(),
  };
  mockSessions = [created, ...mockSessions];
  return { ...created };
}

export function mockStopSession(sessionId: string): SurveySession {
  const nowIso = new Date().toISOString();
  let updated: SurveySession | null = null;
  mockSessions = mockSessions.map((s) => {
    if (s.id === sessionId) {
      updated = { ...s, end_ts: s.end_ts ?? nowIso };
      return updated;
    }
    return s;
  });
  if (!updated) {
    throw new Error(`Session ${sessionId} not found`);
  }
  return updated;
}
