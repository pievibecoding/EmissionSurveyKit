'use client'
import { Check, Pencil, RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface RegisterEntry {
  manual_addr: number;
  field_name:  string;
  label:       string;
  fc:          number;
  scale:       number;
  signed:      boolean;
  unit:        string | null;
  is_active:   boolean;
  updated_at:  string;
}

interface RawReading {
  raw_registers: Record<string, number> | null;
  [key: string]: unknown;
}

interface RegisterMapTableProps {
  apiBaseUrl: string;
  apiKey:     string;
  kitId:      string;
}

function scaled(raw: number | undefined, entry: RegisterEntry): string {
  if (raw === undefined) return '—';
  let v = raw;
  if (entry.signed && v >= 0x8000) v = v - 0x10000;
  return (v * entry.scale).toFixed(
    entry.scale < 1 ? String(entry.scale).replace(/^.*\./, '').length : 0
  );
}

export function RegisterMapTable({ apiBaseUrl, apiKey, kitId }: RegisterMapTableProps) {
  const [entries, setEntries]     = useState<RegisterEntry[]>([]);
  const [rawData, setRawData]     = useState<Record<string, number> | null>(null);
  const [editRow, setEditRow]     = useState<number | null>(null);
  const [draft, setDraft]         = useState<Partial<RegisterEntry>>({});
  const [saving, setSaving]       = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [loading, setLoading]     = useState(true);

  const headers = { 'X-API-Key': apiKey, 'Content-Type': 'application/json' };

  async function fetchAll() {
    setLoading(true);
    setError(null);
    try {
      const [mapRes, rawRes] = await Promise.all([
        fetch(`${apiBaseUrl}/api/register-map`),
        fetch(`${apiBaseUrl}/api/readings/latest-raw?kit_id=${encodeURIComponent(kitId)}`),
      ]);
      if (mapRes.ok) setEntries(await mapRes.json());
      if (rawRes.ok) {
        const r: RawReading = await rawRes.json();
        setRawData(r.raw_registers ?? null);
      }
    } catch (e) {
      setError('Failed to load register map');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchAll(); }, [apiBaseUrl, kitId]);

  function startEdit(entry: RegisterEntry) {
    setEditRow(entry.manual_addr);
    setDraft({ label: entry.label, field_name: entry.field_name, scale: entry.scale,
               signed: entry.signed, unit: entry.unit ?? '', is_active: entry.is_active });
  }

  async function saveEdit(addr: number) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/api/register-map/${addr}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          label:      draft.label,
          field_name: draft.field_name,
          scale:      Number(draft.scale),
          signed:     draft.signed,
          unit:       draft.unit || null,
          is_active:  draft.is_active,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      await fetchAll();
      setEditRow(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  const inputCls = 'w-full px-2 py-1 text-xs font-mono rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F4F6F9] dark:bg-[#19222E] text-[#141923] dark:text-[#F1F5F9]';

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#141923] dark:text-[#F1F5F9]">
            Register Map
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Raw values from latest reading · Scale applied by backend · Click ✏️ to edit
          </p>
        </div>
        <button
          type="button"
          onClick={fetchAll}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-100 dark:hover:bg-[#19222E] min-h-[36px]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {error && (
        <p className="text-xs text-[#E31E24] font-mono">{error}</p>
      )}

      {loading ? (
        <p className="text-xs text-slate-500 py-4 text-center">Loading…</p>
      ) : (
        <div className="overflow-x-auto rounded border border-[#D5DBE3] dark:border-[#243041]">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="bg-[#1B2A6B] text-white text-left">
                {['Addr', 'FC', 'Field Name', 'Label', 'Scale', 'Signed', 'Unit', 'Raw', 'Scaled', 'Active', ''].map(h => (
                  <th key={h} className="px-3 py-2 font-semibold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {entries.map((entry) => {
                const rawVal = rawData?.[String(entry.manual_addr)];
                const isEditing = editRow === entry.manual_addr;
                const rowCls = `transition-colors ${isEditing
                  ? 'bg-blue-50 dark:bg-blue-950/20'
                  : 'bg-white dark:bg-[#121821] hover:bg-slate-50 dark:hover:bg-[#17202B]'}`;

                return (
                  <tr key={entry.manual_addr} className={rowCls}>
                    {/* Manual Address */}
                    <td className="px-3 py-2 tabular-nums font-semibold text-[#1B2A6B] dark:text-blue-300 whitespace-nowrap">
                      {entry.manual_addr}
                    </td>
                    {/* FC */}
                    <td className="px-3 py-2 text-slate-500 whitespace-nowrap">
                      FC0{entry.fc}
                    </td>
                    {/* Field Name */}
                    <td className="px-3 py-2">
                      {isEditing
                        ? <input className={inputCls} value={draft.field_name ?? ''} onChange={e => setDraft(d => ({...d, field_name: e.target.value}))} />
                        : <span className="text-slate-600 dark:text-slate-300">{entry.field_name}</span>}
                    </td>
                    {/* Label */}
                    <td className="px-3 py-2">
                      {isEditing
                        ? <input className={inputCls} value={draft.label ?? ''} onChange={e => setDraft(d => ({...d, label: e.target.value}))} />
                        : entry.label}
                    </td>
                    {/* Scale */}
                    <td className="px-3 py-2 tabular-nums">
                      {isEditing
                        ? <input className={`${inputCls} w-20`} type="number" step="any" value={draft.scale ?? ''} onChange={e => setDraft(d => ({...d, scale: parseFloat(e.target.value)}))} />
                        : entry.scale}
                    </td>
                    {/* Signed */}
                    <td className="px-3 py-2 text-center">
                      {isEditing
                        ? <input type="checkbox" checked={draft.signed ?? false} onChange={e => setDraft(d => ({...d, signed: e.target.checked}))} className="accent-[#1B2A6B]" />
                        : entry.signed ? '✓' : ''}
                    </td>
                    {/* Unit */}
                    <td className="px-3 py-2">
                      {isEditing
                        ? <input className={`${inputCls} w-16`} value={draft.unit ?? ''} onChange={e => setDraft(d => ({...d, unit: e.target.value}))} />
                        : entry.unit ?? '—'}
                    </td>
                    {/* Raw value */}
                    <td className={`px-3 py-2 tabular-nums whitespace-nowrap ${rawVal === undefined ? 'text-slate-400' : 'text-amber-700 dark:text-amber-300 font-semibold'}`}>
                      {rawVal !== undefined ? rawVal : '—'}
                    </td>
                    {/* Scaled value */}
                    <td className={`px-3 py-2 tabular-nums whitespace-nowrap ${rawVal === undefined ? 'text-slate-400' : 'text-emerald-700 dark:text-emerald-300 font-semibold'}`}>
                      {rawVal !== undefined ? `${scaled(rawVal, isEditing ? {...entry, ...draft, scale: Number(draft.scale ?? entry.scale)} as RegisterEntry : entry)} ${(isEditing ? draft.unit : entry.unit) ?? ''}`.trim() : '—'}
                    </td>
                    {/* Active */}
                    <td className="px-3 py-2 text-center">
                      {isEditing
                        ? <input type="checkbox" checked={draft.is_active ?? true} onChange={e => setDraft(d => ({...d, is_active: e.target.checked}))} className="accent-[#1B2A6B]" />
                        : <span className={entry.is_active ? 'text-emerald-600' : 'text-slate-400'}>{entry.is_active ? '✓' : '✗'}</span>}
                    </td>
                    {/* Actions */}
                    <td className="px-3 py-2 whitespace-nowrap">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <button onClick={() => saveEdit(entry.manual_addr)} disabled={saving}
                            className="p-1.5 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={() => setEditRow(null)}
                            className="p-1.5 rounded bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600">
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button onClick={() => startEdit(entry)}
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-[#1B2A6B]">
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {rawData === null && !loading && (
        <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-2">
          No readings yet for <span className="font-mono">{kitId}</span> – raw values will appear after first poll.
        </p>
      )}
    </div>
  );
}
