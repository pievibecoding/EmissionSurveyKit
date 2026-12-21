import { Eye, EyeOff, Moon, RotateCcw, Sun } from 'lucide-react';
import { useState } from 'react';
import { DecimalInput } from '../components/DecimalInput';
import { RegisterMapTable } from '../components/RegisterMapTable';
import {
  DEFAULT_API_BASE_URL,
  DEFAULT_COMBUSTION,
  DEFAULT_GAUGE_RANGES,
  DEFAULT_SURVEY_LIMITS,
  FUEL_FLOW_UNITS,
  FUEL_PRESETS,
  PARAMETER_META,
  PARAMETER_ORDER,
} from '../config/appConfig';
import {
  AppSettings,
  FuelFlowUnit,
  FuelType,
  GaugeRangeConfig,
  GaugeRangesMap,
  Kit,
  ParameterKey,
  SurveyLimits,
} from '../types/telemetry';
import { parseDecimalInput } from '../utils/formatters';

interface SettingsViewProps {
  settings: AppSettings;
  apiKey: string; // strictly in memory
  kits: Kit[];
  selectedKitId: string;
  onSelectKit: (kitId: string) => void;
  gaugeRanges: GaugeRangesMap;
  persistRanges: boolean;
  onTogglePersistRanges: (persist: boolean) => void;
  onUpdateGaugeRange: (paramKey: ParameterKey, next: GaugeRangeConfig) => void;
  onResetGaugeRanges: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateApiKey: (value: string) => void;
  onTestConnection: () => Promise<{ ok: boolean; message: string }>;
}

const LIMIT_FIELDS: Array<{
  key: keyof SurveyLimits;
  label: string;
  unitHint: (fuelUnit: FuelFlowUnit) => string;
}> = [
  { key: 'o2_min', label: 'O₂ Low Limit', unitHint: () => '%' },
  { key: 'o2_max', label: 'O₂ High Limit', unitHint: () => '%' },
  { key: 'co_max', label: 'CO High Limit', unitHint: () => 'ppm' },
  { key: 'co2_max', label: 'CO₂ High Limit', unitHint: () => '%' },
  { key: 'nox_max', label: 'NOx High Limit', unitHint: () => 'ppm' },
  { key: 'flue_temp_max', label: 'Flue Temp High Limit', unitHint: () => '°C' },
  { key: 'fuel_flow_max', label: 'Fuel Flow High Limit', unitHint: (u) => u },
];

export function SettingsView({
  settings,
  apiKey,
  kits,
  selectedKitId,
  onSelectKit,
  gaugeRanges,
  persistRanges,
  onTogglePersistRanges,
  onUpdateGaugeRange,
  onResetGaugeRanges,
  onUpdateSettings,
  onUpdateApiKey,
  onTestConnection,
}: SettingsViewProps) {
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [rangeErrors, setRangeErrors] = useState<Partial<Record<ParameterKey, string>>>({});
  const [draftRanges, setDraftRanges] = useState<
    Partial<Record<ParameterKey, { min?: string; max?: string }>>
  >({});

  const handleLimitChange = (key: keyof SurveyLimits, val: number | null) => {
    onUpdateSettings({
      limits: {
        ...settings.limits,
        [key]: val,
      },
    });
  };

  const handleFuelChange = (fuelType: FuelType) => {
    const preset = FUEL_PRESETS[fuelType];
    onUpdateSettings({
      combustion: {
        ...settings.combustion,
        fuelType,
        siegertA2: preset.siegertA2,
        siegertB: preset.siegertB,
        referenceO2: preset.defaultRefO2,
      },
    });
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const result = await onTestConnection();
    setTestResult(result);
    setTesting(false);
  };

  const inputClass =
    'w-full px-3 py-2 text-sm font-mono tabular-nums rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-[#F1F5F9] min-h-[42px]';

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Data Source & Mock Mode */}
      <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] p-5 space-y-4">
        <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-[#141923] dark:text-[#F1F5F9]">
            Data Source & API Connection
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Communicates only with your REST backend. No database credentials are used in the browser.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#141923] dark:text-[#F1F5F9]">Mock Mode</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Generates realistic flue gas readings every 4 seconds for offline preview.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.mockMode}
            onClick={() => onUpdateSettings({ mockMode: !settings.mockMode })}
            className={`self-start sm:self-center px-4 py-2 rounded border text-sm font-semibold min-h-[40px] whitespace-nowrap shrink-0 ${
              settings.mockMode
                ? 'border-[#1B2A6B] bg-[#1B2A6B] text-white'
                : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-slate-200'
            }`}
          >
            {settings.mockMode ? 'ON (Mock Data)' : 'OFF (Live API)'}
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="api-base-url" className="text-sm font-medium text-[#141923] dark:text-[#F1F5F9]">
              API Base URL
            </label>
            <button
              type="button"
              onClick={() => onUpdateSettings({ apiBaseUrl: DEFAULT_API_BASE_URL })}
              className="text-xs font-mono text-[#1E88E5] hover:underline"
            >
              Reset to config default
            </button>
          </div>
          <input
            id="api-base-url"
            type="url"
            value={settings.apiBaseUrl}
            onChange={(e) => onUpdateSettings({ apiBaseUrl: e.target.value })}
            placeholder="https://your-boiler-api.onrender.com"
            className={inputClass}
          />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Default defined in <span className="font-mono">src/config/appConfig.ts</span> (or{' '}
            <span className="font-mono">VITE_API_BASE_URL</span>).
          </p>
        </div>

        {/* API Key – collapsed by default, only needed for direct API debugging */}
        <details className="group">
          <summary className="cursor-pointer text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 select-none list-none flex items-center gap-1.5">
            <span className="transition-transform group-open:rotate-90">▶</span>
            Advanced – API Key
          </summary>
          <div className="mt-3 space-y-1.5">
            <label htmlFor="api-key-input" className="block text-sm font-medium text-[#141923] dark:text-[#F1F5F9]">
              API Key (<span className="font-mono text-xs">X-API-Key</span> header)
            </label>
            <div className="relative">
              <input
                id="api-key-input"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => onUpdateApiKey(e.target.value)}
                autoComplete="off"
                placeholder="Enter backend API key"
                className={`${inputClass} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Stored in memory only — never written to localStorage and cleared on page reload.
            </p>
          </div>
        </details>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={testing || settings.mockMode}
            onClick={handleTest}
            className="px-4 py-2 text-sm font-medium rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-[#F1F5F9] hover:bg-slate-200/70 dark:hover:bg-[#222D3D] disabled:opacity-50 min-h-[40px]"
          >
            {testing ? 'Testing Connection…' : 'Test Live API'}
          </button>
          {settings.mockMode && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Disable Mock Mode to test your live backend.
            </span>
          )}
          {testResult && (
            <span
              className={`text-xs font-mono ${
                testResult.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#E31E24] dark:text-red-400'
              }`}
            >
              {testResult.message}
            </span>
          )}
        </div>
      </section>

      {/* Fuel & Siegert Efficiency Coefficients */}
      <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-[#141923] dark:text-[#F1F5F9]">
              Fuel & Siegert Efficiency Parameters
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Calculated – Siegert, flue loss only, excludes radiation losses. Verify against your standard.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ combustion: { ...DEFAULT_COMBUSTION } })}
            className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-100 dark:hover:bg-[#19222E] min-h-[36px]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="sm:col-span-2 lg:col-span-3">
            <label htmlFor="fuel-preset-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Fuel
            </label>
            <div className="grid grid-cols-3 gap-2 max-w-lg">
              {(Object.keys(FUEL_PRESETS) as FuelType[]).map((ft) => {
                const active = settings.combustion.fuelType === ft;
                return (
                  <button
                    key={ft}
                    type="button"
                    onClick={() => handleFuelChange(ft)}
                    className={`px-3 py-2 text-xs sm:text-sm font-medium rounded border transition-colors min-h-[40px] ${
                      active
                        ? 'border-[#1B2A6B] bg-[#1B2A6B] text-white'
                        : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-slate-200'
                    }`}
                  >
                    {FUEL_PRESETS[ft].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="coeff-a2" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Siegert A2
            </label>
            <DecimalInput
              id="coeff-a2"
              value={settings.combustion.siegertA2}
              onChangeValue={(val) => {
                if (val !== null) {
                  onUpdateSettings({ combustion: { ...settings.combustion, siegertA2: val } });
                }
              }}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="coeff-b" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Siegert B
            </label>
            <DecimalInput
              id="coeff-b"
              value={settings.combustion.siegertB}
              onChangeValue={(val) => {
                if (val !== null) {
                  onUpdateSettings({ combustion: { ...settings.combustion, siegertB: val } });
                }
              }}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="ambient-temp" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Combustion air / ambient temperature (°C)
            </label>
            <DecimalInput
              id="ambient-temp"
              value={settings.combustion.ambientTempC}
              onChangeValue={(val) => {
                if (val !== null) {
                  onUpdateSettings({ combustion: { ...settings.combustion, ambientTempC: val } });
                }
              }}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="ref-o2" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Reference O₂ (%) for CO / NOx correction
            </label>
            <DecimalInput
              id="ref-o2"
              value={settings.combustion.referenceO2}
              onChangeValue={(val) => {
                if (val !== null && val >= 0 && val < 21) {
                  onUpdateSettings({ combustion: { ...settings.combustion, referenceO2: val } });
                }
              }}
              className={inputClass}
            />
          </div>
        </div>

        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
          qA = (T_flue − T_ambient) × (A2 / (21 − O₂) + B) · Efficiency = 100 − qA · Verify against your standard. Both &quot;1,5&quot; and &quot;1.5&quot; decimals accepted.
        </p>
      </section>

      {/* Units & Theme */}
      <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] p-5 space-y-4">
        <h2 className="text-base font-semibold text-[#141923] dark:text-[#F1F5F9] pb-3 border-b border-slate-200 dark:border-slate-800">
          Units & Display
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="fuel-flow-unit" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Fuel Flow Unit
            </label>
            <select
              id="fuel-flow-unit"
              value={settings.fuelFlowUnit}
              onChange={(e) => onUpdateSettings({ fuelFlowUnit: e.target.value as FuelFlowUnit })}
              className={inputClass}
            >
              {(Object.keys(FUEL_FLOW_UNITS) as FuelFlowUnit[]).map((unit) => (
                <option key={unit} value={unit}>
                  {FUEL_FLOW_UNITS[unit].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Theme</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'light' })}
                className={`inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded border min-h-[42px] ${
                  settings.theme === 'light'
                    ? 'border-[#1B2A6B] bg-[#1B2A6B] text-white'
                    : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-slate-700 dark:text-slate-300'
                }`}
              >
                <Sun className="h-4 w-4" aria-hidden="true" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'dark' })}
                className={`inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded border min-h-[42px] ${
                  settings.theme === 'dark'
                    ? 'border-[#1B2A6B] bg-[#1B2A6B] text-white'
                    : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-slate-700 dark:text-slate-300'
                }`}
              >
                <Moon className="h-4 w-4" aria-hidden="true" />
                <span>Dark</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Gauge Ranges (Display Only) */}
      <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-[#141923] dark:text-[#F1F5F9]">
              Gauge ranges
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Affects only the gauge arc and Live trend chart Y axis. Never clips, filters, or alters stored data, tables, CSV, or PDF.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDraftRanges({});
              setRangeErrors({});
              onResetGaugeRanges();
            }}
            className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-100 dark:hover:bg-[#19222E] min-h-[36px] whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset to defaults</span>
          </button>
        </div>

        {/* Per-kit selector + Save in browser checkbox */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {kits.length > 1 ? (
            <div className="flex items-center gap-2">
              <label
                htmlFor="ranges-kit-select"
                className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap"
              >
                Applying to kit
              </label>
              <select
                id="ranges-kit-select"
                value={selectedKitId}
                onChange={(e) => {
                  setDraftRanges({});
                  setRangeErrors({});
                  onSelectKit(e.target.value);
                }}
                className="px-2.5 py-1.5 text-xs font-mono rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-[#F1F5F9] min-h-[36px]"
              >
                {kits.map((k) => (
                  <option key={k.kit_id} value={k.kit_id}>
                    {k.kit_id} — {k.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div />
          )}

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={persistRanges}
              onChange={(e) => onTogglePersistRanges(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-[#1B2A6B]"
            />
            <span>Save ranges in this browser</span>
          </label>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-[#D5DBE3] dark:border-[#243041] rounded">
          {PARAMETER_ORDER.map((key) => {
            const meta = PARAMETER_META[key];
            const current = gaugeRanges[key] ?? DEFAULT_GAUGE_RANGES[key];
            const unit = key === 'fuel_flow' ? FUEL_FLOW_UNITS[settings.fuelFlowUnit].label : meta.unit;
            const draft = draftRanges[key];
            const minText = draft?.min ?? String(current.min);
            const maxText = draft?.max ?? String(current.max);
            const rowError = rangeErrors[key];

            const commitBound = (bound: 'min' | 'max', raw: string) => {
              if (raw !== '' && !/^-?[0-9]*[.,]?[0-9]*$/.test(raw)) {
                return;
              }
              setDraftRanges((prev) => ({
                ...prev,
                [key]: { ...prev[key], [bound]: raw },
              }));
              const parsed = parseDecimalInput(raw);
              if (parsed === null) {
                setRangeErrors((prev) => ({
                  ...prev,
                  [key]: `Enter a valid number for ${bound.toUpperCase()}.`,
                }));
                return;
              }
              const nextMin = bound === 'min' ? parsed : current.min;
              const nextMax = bound === 'max' ? parsed : current.max;
              if (nextMax <= nextMin) {
                setRangeErrors((prev) => ({
                  ...prev,
                  [key]: 'Max must be greater than Min. Previous value kept.',
                }));
                return;
              }
              setRangeErrors((prev) => {
                const copy = { ...prev };
                delete copy[key];
                return copy;
              });
              onUpdateGaugeRange(key, { ...current, min: nextMin, max: nextMax });
            };

            const revertDraft = () => {
              setDraftRanges((prev) => {
                const copy = { ...prev };
                delete copy[key];
                return copy;
              });
              // Clear invalid error once reverted to previous valid stored value
              setRangeErrors((prev) => {
                const copy = { ...prev };
                delete copy[key];
                return copy;
              });
            };

            return (
              <div key={key} className="p-3 sm:px-4 space-y-1.5">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <div className="sm:col-span-4 flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-6 w-6 rounded-full inline-flex items-center justify-center text-[9px] font-bold font-mono shrink-0"
                      style={{ backgroundColor: meta.color, color: meta.badgeTextColor }}
                      aria-hidden="true"
                    >
                      {meta.symbol}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#141923] dark:text-[#F1F5F9] truncate">
                        {meta.label}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        Unit: {unit}
                      </p>
                    </div>
                  </div>

                  <div className="sm:col-span-3 flex items-center gap-2">
                    <label
                      htmlFor={`range-min-${key}`}
                      className="text-xs text-slate-500 dark:text-slate-400 w-8 shrink-0"
                    >
                      Min
                    </label>
                    <input
                      id={`range-min-${key}`}
                      type="text"
                      inputMode="decimal"
                      disabled={current.auto}
                      value={minText}
                      onChange={(e) => commitBound('min', e.target.value)}
                      onBlur={() => {
                        const parsed = parseDecimalInput(minText);
                        if (parsed === null || current.max <= parsed) {
                          revertDraft();
                        }
                      }}
                      className={`${inputClass} py-1.5 min-h-[38px] disabled:opacity-50`}
                    />
                  </div>

                  <div className="sm:col-span-3 flex items-center gap-2">
                    <label
                      htmlFor={`range-max-${key}`}
                      className="text-xs text-slate-500 dark:text-slate-400 w-8 shrink-0"
                    >
                      Max
                    </label>
                    <input
                      id={`range-max-${key}`}
                      type="text"
                      inputMode="decimal"
                      disabled={current.auto}
                      value={maxText}
                      onChange={(e) => commitBound('max', e.target.value)}
                      onBlur={() => {
                        const parsed = parseDecimalInput(maxText);
                        if (parsed === null || parsed <= current.min) {
                          revertDraft();
                        }
                      }}
                      className={`${inputClass} py-1.5 min-h-[38px] disabled:opacity-50`}
                    />
                  </div>

                  <div className="sm:col-span-2 flex sm:justify-end">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={current.auto}
                      onClick={() => {
                        revertDraft();
                        onUpdateGaugeRange(key, { ...current, auto: !current.auto });
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors min-h-[36px] whitespace-nowrap ${
                        current.auto
                          ? 'border-[#1B2A6B] bg-[#1B2A6B] text-white'
                          : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Auto: {current.auto ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                {rowError && (
                  <p className="text-xs font-mono text-[#E31E24] dark:text-red-400">{rowError}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Optional Reference Limits */}
      <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-[#141923] dark:text-[#F1F5F9]">
              Optional reference limits
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Not for regulatory compliance. Leave blank to disable.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ limits: { ...DEFAULT_SURVEY_LIMITS } })}
            className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-100 dark:hover:bg-[#19222E] min-h-[36px]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear all</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {LIMIT_FIELDS.map((field) => (
            <div key={field.key}>
              <label htmlFor={`limit-${field.key}`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {field.label}{' '}
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  ({field.unitHint(settings.fuelFlowUnit)})
                </span>
              </label>
              <DecimalInput
                id={`limit-${field.key}`}
                value={settings.limits[field.key]}
                onChangeValue={(val) => handleLimitChange(field.key, val)}
                placeholder="Disabled"
                className={inputClass}
              />
            </div>
          ))}
        </div>
      </section>
      {/* Register Map – commissioning debug tab */}
      {!settings.mockMode && (
        <section className="rounded-md border border-[#D5DBE3] dark:border-[#243041] bg-white dark:bg-[#121821] p-5">
          <RegisterMapTable
            apiBaseUrl={settings.apiBaseUrl}
            apiKey={apiKey}
            kitId={selectedKitId}
          />
        </section>
      )}
    </div>
  );
}
