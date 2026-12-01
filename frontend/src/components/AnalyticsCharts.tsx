import { useState } from 'react';

export interface DualBarItem {
  label: string;
  sublabel?: string;
  primary: number;
  secondary: number;
}

interface DualBarChartProps {
  items: DualBarItem[];
  primaryLabel: string;
  secondaryLabel: string;
  primaryColor?: string;
  secondaryColor?: string;
  emptyText?: string;
}

export function DualBarChart({
  items,
  primaryLabel,
  secondaryLabel,
  primaryColor = '#1D4ED8',
  secondaryColor = '#059669',
  emptyText = 'Sem dados no período selecionado.',
}: DualBarChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (items.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-10 text-sm text-slate-500">
        {emptyText}
      </div>
    );
  }

  const maxVal = Math.max(...items.flatMap((i) => [i.primary, i.secondary]), 1);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: primaryColor }} />
            {primaryLabel}
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: secondaryColor }} />
            {secondaryLabel}
          </span>
        </div>
        {hovered !== null && items[hovered] && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 tabular-nums">
            {items[hovered].label}
            {items[hovered].sublabel ? ` (${items[hovered].sublabel})` : ''}:{' '}
            <span style={{ color: primaryColor }}>{items[hovered].primary}</span> /{' '}
            <span style={{ color: secondaryColor }}>{items[hovered].secondary}</span>
          </div>
        )}
      </div>

      <div className="overflow-x-auto pb-1">
        <div
          className="flex items-end gap-2 pt-4"
          style={{ minWidth: items.length > 12 ? `${items.length * 42}px` : undefined, height: '188px' }}
        >
          {items.map((item, idx) => {
            const pHeight = Math.max(item.primary > 0 ? 4 : 0, Math.round((item.primary / maxVal) * 130));
            const sHeight = Math.max(item.secondary > 0 ? 4 : 0, Math.round((item.secondary / maxVal) * 130));
            const isActive = hovered === idx;
            return (
              <div
                key={`${item.label}-${idx}`}
                onMouseEnter={() => setHovered(idx)}
                onMouseLeave={() => setHovered(null)}
                className={`flex flex-1 flex-col items-center justify-end gap-1.5 rounded-lg px-1 py-1 transition ${
                  isActive ? 'bg-slate-50' : ''
                }`}
              >
                <div className="flex items-end gap-1 h-[136px]">
                  <div
                    title={`${item.label} — ${primaryLabel}: ${item.primary}`}
                    className="w-3 sm:w-3.5 rounded-t-sm transition-all duration-300"
                    style={{ height: `${pHeight}px`, backgroundColor: primaryColor, opacity: isActive ? 1 : 0.88 }}
                  />
                  <div
                    title={`${item.label} — ${secondaryLabel}: ${item.secondary}`}
                    className="w-3 sm:w-3.5 rounded-t-sm transition-all duration-300"
                    style={{ height: `${sHeight}px`, backgroundColor: secondaryColor, opacity: isActive ? 1 : 0.88 }}
                  />
                </div>
                <span className="text-[10px] font-semibold text-slate-500 tabular-nums whitespace-nowrap">
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface HeatmapCell {
  dia_semana: number; // 0=Dom .. 6=Sab
  hora: number; // 0..23
  total: number;
  tme_medio_min: number;
}

const DIAS_LABEL = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function PeakHeatmap({ cells }: { cells: HeatmapCell[] }) {
  const [selected, setSelected] = useState<HeatmapCell | null>(null);

  if (cells.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-10 text-sm text-slate-500">
        Sem atendimentos suficientes no período para montar o mapa de calor.
      </div>
    );
  }

  const lookup = new Map<string, HeatmapCell>();
  let minHour = 8;
  let maxHour = 18;
  let maxTotal = 1;
  for (const c of cells) {
    lookup.set(`${c.dia_semana}-${c.hora}`, c);
    if (c.hora < minHour) minHour = c.hora;
    if (c.hora > maxHour) maxHour = c.hora;
    if (c.total > maxTotal) maxTotal = c.total;
  }

  const hours: number[] = [];
  for (let h = minHour; h <= maxHour; h++) {
    hours.push(h);
  }
  const daysOrder = [1, 2, 3, 4, 5, 6, 0];

  function cellBg(total: number): string {
    if (total <= 0) return 'bg-slate-100/70 text-slate-300';
    const ratio = total / maxTotal;
    if (ratio >= 0.8) return 'bg-blue-800 text-white font-bold';
    if (ratio >= 0.55) return 'bg-blue-600 text-white font-bold';
    if (ratio >= 0.3) return 'bg-blue-300 text-blue-950 font-semibold';
    return 'bg-blue-100 text-blue-900 font-semibold';
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span>Menor demanda</span>
          <span className="h-3 w-3 rounded-xs bg-slate-100 border border-slate-200" />
          <span className="h-3 w-3 rounded-xs bg-blue-100" />
          <span className="h-3 w-3 rounded-xs bg-blue-300" />
          <span className="h-3 w-3 rounded-xs bg-blue-600" />
          <span className="h-3 w-3 rounded-xs bg-blue-800" />
          <span>Pico</span>
        </div>
        {selected && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-900 tabular-nums">
            {DIAS_LABEL[selected.dia_semana]} às {String(selected.hora).padStart(2, '0')}h: {selected.total} senha(s) • TME {selected.tme_medio_min.toFixed(1)} min
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1 text-center text-xs">
          <thead>
            <tr>
              <th className="w-12 py-1 text-left text-[11px] font-semibold text-slate-400">Dia</th>
              {hours.map((h) => (
                <th key={h} className="py-1 text-[11px] font-semibold text-slate-500 tabular-nums">
                  {String(h).padStart(2, '0')}h
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {daysOrder.map((dow) => (
              <tr key={dow}>
                <td className="py-1 text-left text-xs font-bold text-slate-600">{DIAS_LABEL[dow]}</td>
                {hours.map((h) => {
                  const cell = lookup.get(`${dow}-${h}`);
                  const val = cell?.total ?? 0;
                  return (
                    <td key={h} className="p-0">
                      <button
                        type="button"
                        onMouseEnter={() => cell && setSelected(cell)}
                        onFocus={() => cell && setSelected(cell)}
                        title={
                          cell
                            ? `${DIAS_LABEL[dow]} ${String(h).padStart(2, '0')}h — ${cell.total} senha(s), TME ${cell.tme_medio_min.toFixed(1)}m`
                            : `${DIAS_LABEL[dow]} ${String(h).padStart(2, '0')}h — Sem registros`
                        }
                        className={`h-8 w-full min-w-[34px] rounded-md text-[11px] tabular-nums transition ${cellBg(val)}`}
                      >
                        {val > 0 ? val : '·'}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
