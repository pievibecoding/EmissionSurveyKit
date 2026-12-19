export interface Kit {
  kit_id: string;
  name: string;
  last_seen: string | null;
}

export interface Reading {
  kit_id?: string;
  ts: string;
  o2: number | null;
  co: number | null;
  co2: number | null;
  nox: number | null;
  flue_temp: number | null;
  fuel_flow: number | null;
}

export interface SurveySession {
  id: string;
  kit_id?: string;
  name: string;
  site: string;
  boiler: string;
  start_ts: string;
  end_ts: string | null;
  notes: string;
}

export interface CreateSessionPayload {
  kit_id: string;
  name: string;
  site: string;
  boiler: string;
  notes: string;
}

export type ParameterKey = 'o2' | 'co' | 'co2' | 'nox' | 'flue_temp' | 'fuel_flow';
export type CalculatedKey = 'excess_air' | 'efficiency' | 'co_ref' | 'nox_ref';
export type ChartMetricKey = ParameterKey | CalculatedKey;

export type FuelType = 'natural_gas' | 'light_oil' | 'heavy_oil';
export type FuelFlowUnit = 'kg/h' | 't/h' | 'Nm³/h' | 'L/h' | 'MMBtu/h';

export type ConnectionStatus = 'online' | 'delayed' | 'offline';

export type ThemeMode = 'light' | 'dark';

export type ScreenId = 'live' | 'sessions' | 'report' | 'settings';

export interface SurveyLimits {
  o2_min: number | null;
  o2_max: number | null;
  co_max: number | null;
  co2_max: number | null;
  nox_max: number | null;
  flue_temp_max: number | null;
  fuel_flow_max: number | null;
}

export interface CombustionConfig {
  fuelType: FuelType;
  siegertA2: number;
  siegertB: number;
  ambientTempC: number;
  referenceO2: number;
}

export interface GaugeRangeConfig {
  min: number;
  max: number;
  auto: boolean;
}

export type GaugeRangesMap = Record<ParameterKey, GaugeRangeConfig>;

export interface AppSettings {
  apiBaseUrl: string;
  mockMode: boolean;
  fuelFlowUnit: FuelFlowUnit;
  theme: ThemeMode;
  limits: SurveyLimits;
  combustion: CombustionConfig;
}

export interface ParameterStats {
  key: ChartMetricKey;
  symbol: string;
  label: string;
  unit: string;
  min: number | null;
  max: number | null;
  avg: number | null;
  coRefAvg?: number | null;
  noxRefAvg?: number | null;
  validCount: number;
  totalCount: number;
  limitCount: number;
  isCalculated: boolean;
}

export interface WakeStatus {
  waking: boolean;
  attempt: number;
  elapsedSec: number;
  maxWaitSec: number;
  message: string;
}
