import {
  FUEL_FLOW_UNITS,
  PARAMETER_META,
} from '../config/appConfig';
import {
  ChartMetricKey,
  CombustionConfig,
  FuelFlowUnit,
  GaugeRangeConfig,
  ParameterKey,
  ParameterStats,
  Reading,
  SurveyLimits,
} from '../types/telemetry';

/**
 * Excess Air (%) from measured dry O2 (%):
 *   excess_air = (21 / (21 - O2) - 1) × 100
 */
export function calculateExcessAirPercent(o2Percent: number | null | undefined): number | null {
  if (o2Percent === null || o2Percent === undefined || !Number.isFinite(o2Percent)) {
    return null;
  }
  if (o2Percent < 0 || o2Percent >= 20.9) return null;
  return (21 / (21 - o2Percent) - 1) * 100;
}

/**
 * ============================================================================
 * SIEGERT COMBUSTION EFFICIENCY (NET, FLUE LOSS ONLY)
 * ============================================================================
 * Formula:
 *   qA = (T_flue - T_ambient) × (A2 / (21 - O2) + B)
 *   Efficiency (%) = 100 - qA
 *
 * Excludes radiation, convection, and unburned losses.
 * Defaults: Natural gas A2=0.66, B=0.009; Oil A2=0.68, B=0.007.
 * Verify coefficients against your applicable standard.
 */
export function calculateCombustionEfficiency(
  flueTempC: number | null | undefined,
  o2Percent: number | null | undefined,
  config: Pick<CombustionConfig, 'ambientTempC' | 'siegertA2' | 'siegertB'>,
): number | null {
  if (
    flueTempC === null ||
    flueTempC === undefined ||
    o2Percent === null ||
    o2Percent === undefined ||
    !Number.isFinite(flueTempC) ||
    !Number.isFinite(o2Percent)
  ) {
    return null;
  }
  if (o2Percent < 0 || o2Percent >= 20.9 || flueTempC < 0) return null;

  const deltaT = Math.max(0, flueTempC - config.ambientTempC);
  const qA = deltaT * (config.siegertA2 / (21 - o2Percent) + config.siegertB);
  const efficiency = 100 - qA;
  return Math.max(0, Math.min(100, efficiency));
}

/**
 * Reference-O2 gas correction:
 *   C_ref = C_meas × (21 - O2_ref) / (21 - O2)
 */
export function calculateCorrectedToRefO2(
  measuredPpm: number | null | undefined,
  o2Percent: number | null | undefined,
  referenceO2: number,
): number | null {
  if (
    measuredPpm === null ||
    measuredPpm === undefined ||
    o2Percent === null ||
    o2Percent === undefined ||
    !Number.isFinite(measuredPpm) ||
    !Number.isFinite(o2Percent) ||
    !Number.isFinite(referenceO2)
  ) {
    return null;
  }
  if (o2Percent < 0 || o2Percent >= 20.9 || referenceO2 < 0 || referenceO2 >= 21) {
    return null;
  }
  return measuredPpm * ((21 - referenceO2) / (21 - o2Percent));
}

export function convertFuelFlow(
  valueKgH: number | null | undefined,
  targetUnit: FuelFlowUnit,
): number | null {
  if (valueKgH === null || valueKgH === undefined || !Number.isFinite(valueKgH)) {
    return null;
  }
  return valueKgH * FUEL_FLOW_UNITS[targetUnit].factorFromKgH;
}

export function getDisplayMetricValue(
  reading: Reading,
  key: ChartMetricKey,
  fuelFlowUnit: FuelFlowUnit,
  combustion: CombustionConfig,
): number | null {
  if (key === 'fuel_flow') {
    return convertFuelFlow(reading.fuel_flow, fuelFlowUnit);
  }
  if (key === 'excess_air') {
    return calculateExcessAirPercent(reading.o2);
  }
  if (key === 'efficiency') {
    return calculateCombustionEfficiency(reading.flue_temp, reading.o2, combustion);
  }
  if (key === 'co_ref') {
    return calculateCorrectedToRefO2(reading.co, reading.o2, combustion.referenceO2);
  }
  if (key === 'nox_ref') {
    return calculateCorrectedToRefO2(reading.nox, reading.o2, combustion.referenceO2);
  }
  return reading[key];
}

export function getSurveyLimitState(
  key: ParameterKey,
  rawValue: number | null | undefined,
  limits: SurveyLimits,
  fuelFlowUnit: FuelFlowUnit,
): { exceeded: boolean; reason: 'HIGH' | 'LOW' | null; limitValue: number | null } {
  if (rawValue === null || rawValue === undefined || !Number.isFinite(rawValue)) {
    return { exceeded: false, reason: null, limitValue: null };
  }

  if (key === 'o2') {
    if (limits.o2_max !== null && rawValue > limits.o2_max) {
      return { exceeded: true, reason: 'HIGH', limitValue: limits.o2_max };
    }
    if (limits.o2_min !== null && rawValue < limits.o2_min) {
      return { exceeded: true, reason: 'LOW', limitValue: limits.o2_min };
    }
    return {
      exceeded: false,
      reason: null,
      limitValue: limits.o2_max ?? limits.o2_min ?? null,
    };
  }

  if (key === 'co' && limits.co_max !== null && rawValue > limits.co_max) {
    return { exceeded: true, reason: 'HIGH', limitValue: limits.co_max };
  }
  if (key === 'co2' && limits.co2_max !== null && rawValue > limits.co2_max) {
    return { exceeded: true, reason: 'HIGH', limitValue: limits.co2_max };
  }
  if (key === 'nox' && limits.nox_max !== null && rawValue > limits.nox_max) {
    return { exceeded: true, reason: 'HIGH', limitValue: limits.nox_max };
  }
  if (key === 'flue_temp' && limits.flue_temp_max !== null && rawValue > limits.flue_temp_max) {
    return { exceeded: true, reason: 'HIGH', limitValue: limits.flue_temp_max };
  }
  if (key === 'fuel_flow') {
    if (limits.fuel_flow_max !== null) {
      const converted = convertFuelFlow(rawValue, fuelFlowUnit);
      if (converted !== null && converted > limits.fuel_flow_max) {
        return { exceeded: true, reason: 'HIGH', limitValue: limits.fuel_flow_max };
      }
    }
    return { exceeded: false, reason: null, limitValue: limits.fuel_flow_max };
  }

  const maxMap: Record<Exclude<ParameterKey, 'o2' | 'fuel_flow'>, number | null> = {
    co: limits.co_max,
    co2: limits.co2_max,
    nox: limits.nox_max,
    flue_temp: limits.flue_temp_max,
  };
  return { exceeded: false, reason: null, limitValue: maxMap[key] };
}

export function getMetricMeta(
  key: ChartMetricKey,
  fuelFlowUnit: FuelFlowUnit,
  refO2 = 3,
): { symbol: string; label: string; pdfLabel: string; shortLabel: string; unit: string; decimals: number } {
  if (key === 'excess_air') {
    return {
      symbol: 'EA',
      label: 'Excess Air',
      pdfLabel: 'Excess Air',
      shortLabel: 'Excess Air',
      unit: '%',
      decimals: 1,
    };
  }
  if (key === 'efficiency') {
    return {
      symbol: 'η',
      label: 'Efficiency (Siegert)',
      pdfLabel: 'Efficiency (Siegert)',
      shortLabel: 'Efficiency',
      unit: '%',
      decimals: 1,
    };
  }
  if (key === 'co_ref') {
    return {
      symbol: 'CO',
      label: `CO @ ${refO2}% O₂`,
      pdfLabel: `CO @ ${refO2}% O2`,
      shortLabel: `CO @ ref O₂`,
      unit: 'ppm',
      decimals: 0,
    };
  }
  if (key === 'nox_ref') {
    return {
      symbol: 'NOx',
      label: `NOx @ ${refO2}% O₂`,
      pdfLabel: `NOx @ ${refO2}% O2`,
      shortLabel: `NOx @ ref O₂`,
      unit: 'ppm',
      decimals: 0,
    };
  }
  if (key === 'fuel_flow') {
    return {
      symbol: 'FF',
      label: 'Fuel Flow',
      pdfLabel: 'Fuel Flow',
      shortLabel: 'Fuel Flow',
      unit: FUEL_FLOW_UNITS[fuelFlowUnit].label,
      decimals: FUEL_FLOW_UNITS[fuelFlowUnit].decimals,
    };
  }
  const meta = PARAMETER_META[key];
  return {
    symbol: meta.symbol,
    label: meta.label,
    pdfLabel: meta.pdfLabel,
    shortLabel: meta.shortLabel,
    unit: meta.unit,
    decimals: meta.decimals,
  };
}

export function computeSessionStats(
  readings: Reading[],
  fuelFlowUnit: FuelFlowUnit,
  limits: SurveyLimits,
  combustion: CombustionConfig,
): ParameterStats[] {
  const keys: ChartMetricKey[] = [
    'o2',
    'co2',
    'co',
    'nox',
    'flue_temp',
    'fuel_flow',
    'excess_air',
    'efficiency',
    'co_ref',
    'nox_ref',
  ];

  return keys.map((key) => {
    const meta = getMetricMeta(key, fuelFlowUnit, combustion.referenceO2);
    const isCalc =
      key === 'excess_air' ||
      key === 'efficiency' ||
      key === 'co_ref' ||
      key === 'nox_ref';

    let min = Infinity;
    let max = -Infinity;
    let sum = 0;
    let validCount = 0;
    let limitCount = 0;

    for (const r of readings) {
      const value = getDisplayMetricValue(r, key, fuelFlowUnit, combustion);
      if (value !== null && Number.isFinite(value)) {
        if (value < min) min = value;
        if (value > max) max = value;
        sum += value;
        validCount++;
      }

      if (
        key === 'o2' ||
        key === 'co' ||
        key === 'co2' ||
        key === 'nox' ||
        key === 'flue_temp' ||
        key === 'fuel_flow'
      ) {
        if (getSurveyLimitState(key, r[key], limits, fuelFlowUnit).exceeded) {
          limitCount++;
        }
      }
    }

    return {
      key,
      symbol: meta.symbol,
      label: meta.label,
      unit: meta.unit,
      min: validCount > 0 ? min : null,
      max: validCount > 0 ? max : null,
      avg: validCount > 0 ? sum / validCount : null,
      validCount,
      totalCount: readings.length,
      limitCount,
      isCalculated: isCalc,
    };
  });
}

/**
 * Sorts readings ascending by timestamp and drops duplicates by (kit_id + ts).
 * Keeps the last arrived record for an identical key.
 */
export function normalizeReadings(readings: Reading[], fallbackKitId?: string): Reading[] {
  const dedup = new Map<string, Reading>();
  for (const r of readings) {
    const ms = new Date(r.ts).getTime();
    if (Number.isNaN(ms)) continue;
    const normalizedTs = new Date(ms).toISOString();
    const kitKey = r.kit_id ?? fallbackKitId ?? '';
    dedup.set(`${kitKey}::${normalizedTs}`, {
      ...r,
      kit_id: r.kit_id ?? fallbackKitId,
      ts: normalizedTs,
    });
  }
  return Array.from(dedup.values()).sort(
    (a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime(),
  );
}

/**
 * Bucket-averages readings down to at most maxPoints entries while preserving nulls
 * when an entire bucket contains no valid measurement.
 */
export function downsampleReadings(readings: Reading[], maxPoints = 1500): Reading[] {
  if (readings.length <= maxPoints) return readings;
  const bucketSize = readings.length / maxPoints;
  const result: Reading[] = [];

  for (let i = 0; i < maxPoints; i++) {
    const start = Math.floor(i * bucketSize);
    const end = Math.min(readings.length, Math.floor((i + 1) * bucketSize));
    if (start >= end) continue;
    const slice = readings.slice(start, end);

    const avgField = (key: ParameterKey): number | null => {
      let sum = 0;
      let count = 0;
      for (const r of slice) {
        const v = r[key];
        if (v !== null && Number.isFinite(v)) {
          sum += v;
          count++;
        }
      }
      return count > 0 ? sum / count : null;
    };

    const mid = slice[Math.floor(slice.length / 2)];
    result.push({
      kit_id: mid.kit_id,
      ts: mid.ts,
      o2: avgField('o2'),
      co: avgField('co'),
      co2: avgField('co2'),
      nox: avgField('nox'),
      flue_temp: avgField('flue_temp'),
      fuel_flow: avgField('fuel_flow'),
    });
  }

  return result;
}

/**
 * Resolves the active display range for a gauge / live chart axis.
 * When Auto is enabled, scales to the valid readings in the last 10-minute window
 * with ~15% padding, without altering or filtering any underlying data.
 */
export function resolveGaugeRange(
  paramKey: ParameterKey,
  config: GaugeRangeConfig,
  readings: Reading[],
  fuelFlowUnit: FuelFlowUnit,
): { min: number; max: number; isAuto: boolean } {
  const fallbackMin = config.min;
  const fallbackMax = config.max > config.min ? config.max : config.min + 1;

  if (!config.auto || readings.length === 0) {
    return { min: fallbackMin, max: fallbackMax, isAuto: config.auto };
  }

  let minV = Infinity;
  let maxV = -Infinity;
  for (const r of readings) {
    const raw = r[paramKey];
    const val = paramKey === 'fuel_flow' ? convertFuelFlow(raw, fuelFlowUnit) : raw;
    if (val !== null && Number.isFinite(val)) {
      if (val < minV) minV = val;
      if (val > maxV) maxV = val;
    }
  }

  if (!Number.isFinite(minV) || !Number.isFinite(maxV)) {
    return { min: fallbackMin, max: fallbackMax, isAuto: true };
  }

  const span = maxV - minV;
  const minSpan =
    paramKey === 'o2' || paramKey === 'co2'
      ? 1
      : paramKey === 'fuel_flow' && fuelFlowUnit === 't/h'
        ? 0.05
        : 10;
  const effSpan = Math.max(span, minSpan);
  const pad = effSpan * 0.15;

  const rawMin = minV >= 0 ? Math.max(0, minV - pad) : minV - pad;
  const rawMax = maxV + pad;
  const roundDigits =
    paramKey === 'fuel_flow' && fuelFlowUnit === 't/h'
      ? 3
      : effSpan < 10
        ? 1
        : 0;
  const f = 10 ** roundDigits;

  const roundedMin = Math.floor(rawMin * f) / f;
  let roundedMax = Math.ceil(rawMax * f) / f;
  if (roundedMax <= roundedMin) {
    roundedMax = roundedMin + 1 / f;
  }

  return { min: roundedMin, max: roundedMax, isAuto: true };
}

