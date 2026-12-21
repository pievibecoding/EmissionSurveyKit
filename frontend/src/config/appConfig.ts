import {
  AppSettings,
  CombustionConfig,
  FuelFlowUnit,
  FuelType,
  ParameterKey,
  SurveyLimits,
} from '../types/telemetry';

/**
 * Default REST backend base URL.
 *
 * To point this dashboard at your deployed backend (e.g. Render, Railway, Fly.io):
 *   1. Edit DEFAULT_API_BASE_URL below, OR
 *   2. Set VITE_API_BASE_URL in your .env file / Render Static Site environment variables.
 *
 * Omit any trailing slash (e.g. "https://boiler-api.onrender.com").
 */
export const DEFAULT_API_BASE_URL: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:8000';

export const POLL_INTERVAL_MS = 4000;
export const LIVE_WINDOW_MINUTES = 10;
export const SERVER_WAKE_TIMEOUT_MS = 60_000;
export const MAX_CHART_POINTS = 1500;
export const SAMPLE_STEP_SECONDS = 4;

/**
 * Fuel presets for Siegert net combustion efficiency (flue loss only).
 * Formula: qA = (T_flue - T_ambient) * (A2 / (21 - O2) + B); Efficiency = 100 - qA
 * Verify coefficients against your applicable standard (e.g. EN 12952 / BS 845 / DIN).
 */
export const FUEL_PRESETS: Record<
  FuelType,
  { label: string; siegertA2: number; siegertB: number; defaultRefO2: number }
> = {
  natural_gas: {
    label: 'Natural gas',
    siegertA2: 0.66,
    siegertB: 0.009,
    defaultRefO2: 3.0,
  },
  light_oil: {
    label: 'Light oil',
    siegertA2: 0.68,
    siegertB: 0.007,
    defaultRefO2: 3.0,
  },
  heavy_oil: {
    label: 'Heavy oil',
    siegertA2: 0.68,
    siegertB: 0.007,
    defaultRefO2: 3.0,
  },
};

export const DEFAULT_COMBUSTION: CombustionConfig = {
  fuelType: 'natural_gas',
  siegertA2: FUEL_PRESETS.natural_gas.siegertA2,
  siegertB: FUEL_PRESETS.natural_gas.siegertB,
  ambientTempC: 25,
  referenceO2: FUEL_PRESETS.natural_gas.defaultRefO2,
};

/**
 * Fuel flow unit conversions relative to canonical backend unit (kg/h).
 */
export const FUEL_FLOW_UNITS: Record<
  FuelFlowUnit,
  { label: string; factorFromKgH: number; decimals: number }
> = {
  'kg/h': { label: 'kg/h', factorFromKgH: 1, decimals: 1 },
  't/h': { label: 't/h', factorFromKgH: 0.001, decimals: 3 },
  'Nm³/h': { label: 'Nm³/h', factorFromKgH: 1.39, decimals: 1 },
  'L/h': { label: 'L/h', factorFromKgH: 1.18, decimals: 1 },
  'MMBtu/h': { label: 'MMBtu/h', factorFromKgH: 0.047, decimals: 2 },
};

export interface ParameterMeta {
  key: ParameterKey;
  symbol: string;
  label: string;
  shortLabel: string;
  pdfLabel: string;   // ASCII-safe label for jsPDF (no Unicode subscripts)
  unit: string;
  decimals: number;
  gaugeMin: number;
  gaugeMax: number;
  color: string; // canonical Autoflame/EGA-inspired color
  colorDark: string; // dark-mode high-contrast stroke when needed
  badgeTextColor: string;
}

export const PARAMETER_META: Record<ParameterKey, ParameterMeta> = {
  o2: {
    key: 'o2',
    symbol: 'O₂',
    label: 'Oxygen (O₂)',
    shortLabel: 'O₂',
    pdfLabel: 'Oxygen (O2)',
    unit: '%',
    decimals: 2,
    gaugeMin: 0,
    gaugeMax: 21,
    color: '#1E88E5',
    colorDark: '#42A5F5',
    badgeTextColor: '#FFFFFF',
  },
  co2: {
    key: 'co2',
    symbol: 'CO₂',
    label: 'Carbon Dioxide (CO₂)',
    shortLabel: 'CO₂',
    pdfLabel: 'Carbon Dioxide (CO2)',
    unit: '%',
    decimals: 2,
    gaugeMin: 0,
    gaugeMax: 16,
    color: '#2B2B2B',
    colorDark: '#CBD5E1',
    badgeTextColor: '#FFFFFF',
  },
  co: {
    key: 'co',
    symbol: 'CO',
    label: 'Carbon Monoxide (CO)',
    shortLabel: 'CO',
    pdfLabel: 'Carbon Monoxide (CO)',
    unit: 'ppm',
    decimals: 0,
    gaugeMin: 0,
    gaugeMax: 400,
    color: '#E31E24',
    colorDark: '#EF4444',
    badgeTextColor: '#FFFFFF',
  },
  nox: {
    key: 'nox',
    symbol: 'NOx',
    label: 'Nitrogen Oxides (NOx)',
    shortLabel: 'NOx',
    pdfLabel: 'Nitrogen Oxides (NOx)',
    unit: 'ppm',
    decimals: 0,
    gaugeMin: 0,
    gaugeMax: 150,
    color: '#F5A800',
    colorDark: '#FBBF24',
    badgeTextColor: '#1A1A1A',
  },
  flue_temp: {
    key: 'flue_temp',
    symbol: 'T',
    label: 'Flue Gas Temp',
    shortLabel: 'Flue Temp',
    pdfLabel: 'Flue Gas Temp',
    unit: '°C',
    decimals: 1,
    gaugeMin: 0,
    gaugeMax: 350,
    color: '#E8590C',
    colorDark: '#FB7128',
    badgeTextColor: '#FFFFFF',
  },
  fuel_flow: {
    key: 'fuel_flow',
    symbol: 'FF',
    label: 'Fuel Flow',
    shortLabel: 'Fuel Flow',
    pdfLabel: 'Fuel Flow',
    unit: 'kg/h',
    decimals: 1,
    gaugeMin: 0,
    gaugeMax: 600,
    color: '#C9A400',
    colorDark: '#E0BD1F',
    badgeTextColor: '#1A1A1A',
  },
};

export const CALC_LINE_COLOR_LIGHT = '#5A6D82';
export const CALC_LINE_COLOR_DARK = '#94A3B8';
export const CALC_SECONDARY_COLOR_LIGHT = '#3F5873';
export const CALC_SECONDARY_COLOR_DARK = '#CBD5E1';

export const PARAMETER_ORDER: ParameterKey[] = [
  'o2',
  'co2',
  'co',
  'nox',
  'flue_temp',
  'fuel_flow',
];

export const DEFAULT_SURVEY_LIMITS: SurveyLimits = {
  o2_min: null,
  o2_max: null,
  co_max: null,
  co2_max: null,
  nox_max: null,
  flue_temp_max: null,
  fuel_flow_max: null,
};

export const DEFAULT_GAUGE_RANGES: Record<ParameterKey, { min: number; max: number; auto: boolean }> = {
  o2: { min: 0, max: 21, auto: false },
  co2: { min: 0, max: 16, auto: false },
  co: { min: 0, max: 400, auto: false },
  nox: { min: 0, max: 150, auto: false },
  flue_temp: { min: 0, max: 350, auto: false },
  fuel_flow: { min: 0, max: 600, auto: false },
};

export const DEFAULT_SETTINGS: AppSettings = {
  apiBaseUrl: DEFAULT_API_BASE_URL,
  mockMode: false,
  fuelFlowUnit: 'kg/h',
  theme: 'light', // Default LIGHT theme matching Autoflame Mk8 / EGA EVO screens
  limits: { ...DEFAULT_SURVEY_LIMITS },
  combustion: { ...DEFAULT_COMBUSTION },
};

export const SETTINGS_STORAGE_KEY = 'besk_monitor_settings_v3';
export const SESSION_AMBIENT_STORAGE_KEY = 'besk_session_ambient_v1';
export const GAUGE_RANGES_STORAGE_KEY = 'besk_gauge_ranges_by_kit_v1';
