"use client";

export interface ChartPoint {
  bucket: string;
  value: number;
}

const PALETTE = [
  "#2563eb", "#16a34a", "#d97706", "#dc2626", "#7c3aed",
  "#0891b2", "#db2777", "#65a30d", "#475569", "#ea580c",
];

function labelOf(bucket: string): string {
  // ISO date/datetime → short date; else as-is
  const d = new Date(bucket);
  if (!Number.isNaN(d.getTime()) && /\d{4}-\d{2}-\d{2}/.test(bucket)) {
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  return bucket;
}

export function EmptyChart() {
  return (
    <div className="flex h-full min-h-[120px] items-center justify-center text-sm text-slate-400">
      No data
    </div>
  );
}

export function BarChart({ data }: { data: ChartPoint[] }) {
  if (data.length === 0) return <EmptyChart />;
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex h-full min-h-[140px] items-end gap-2 px-1 pt-2">
      {data.map((d, i) => (
        <div key={i} className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <span className="text-[10px] font-medium text-slate-500">{d.value}</span>
          <div
            className="w-full rounded-t"
            style={{
              height: `${(d.value / max) * 100}%`,
              minHeight: 2,
              background: PALETTE[i % PALETTE.length],
            }}
          />
          <span className="w-full truncate text-center text-[10px] text-slate-400">
            {labelOf(d.bucket)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function LineChart({ data }: { data: ChartPoint[] }) {
  if (data.length === 0) return <EmptyChart />;
  const W = 300;
  const H = 140;
  const pad = 24;
  const max = Math.max(...data.map((d) => d.value), 1);
  const n = data.length;
  const x = (i: number) => (n === 1 ? W / 2 : pad + (i * (W - 2 * pad)) / (n - 1));
  const y = (v: number) => H - pad - (v / max) * (H - 2 * pad);
  const pts = data.map((d, i) => `${x(i)},${y(d.value)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full min-h-[140px] w-full" role="img">
      <polyline fill="none" stroke="#2563eb" strokeWidth="2" points={pts} />
      {data.map((d, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(d.value)} r="3" fill="#2563eb" />
          <text x={x(i)} y={H - 6} textAnchor="middle" className="fill-slate-400" fontSize="9">
            {labelOf(d.bucket)}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function PieChart({ data }: { data: ChartPoint[] }) {
  if (data.length === 0) return <EmptyChart />;
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const R = 60;
  const C = 70;
  let angle = -Math.PI / 2;

  const slices = data.map((d, i) => {
    const frac = d.value / total;
    const start = angle;
    const end = angle + frac * 2 * Math.PI;
    angle = end;
    const large = end - start > Math.PI ? 1 : 0;
    const x1 = C + R * Math.cos(start);
    const y1 = C + R * Math.sin(start);
    const x2 = C + R * Math.cos(end);
    const y2 = C + R * Math.sin(end);
    const path =
      frac >= 0.999
        ? `M ${C - R} ${C} A ${R} ${R} 0 1 1 ${C + R} ${C} A ${R} ${R} 0 1 1 ${C - R} ${C}`
        : `M ${C} ${C} L ${x1} ${y1} A ${R} ${R} 0 ${large} 1 ${x2} ${y2} Z`;
    return { path, color: PALETTE[i % PALETTE.length], label: d.bucket, value: d.value };
  });

  return (
    <div className="flex h-full min-h-[140px] items-center gap-3">
      <svg viewBox="0 0 140 140" className="h-32 w-32 shrink-0" role="img">
        {slices.map((s, i) => (
          <path key={i} d={s.path} fill={s.color} />
        ))}
      </svg>
      <ul className="min-w-0 flex-1 space-y-1 text-xs">
        {slices.map((s, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate text-slate-600">{s.label}</span>
            <span className="font-medium text-slate-700">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function toChartData(raw: unknown): ChartPoint[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => ({
      bucket: String(r.bucket ?? ""),
      value: Number(r.value ?? 0),
    }));
}
